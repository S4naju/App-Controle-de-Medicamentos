"""Ponte MQTT entre o broker e o backend (RNF01/RNF16).

O ESP32 fala MQTT com o broker; esta ponte assina os topicos dos dispensadores, chama as
mesmas regras da API HTTP (services/dispositivo_service.py) e publica as respostas.
So liga se MQTT_HOST estiver configurado. Contrato completo: docs/integracao-mqtt-esp32.md.

Topicos (MAC = MAC do ESP32 so com os 12 digitos, ex.: A4CF123B9E01):
  ESP32 -> backend  caresync/MAC/anuncio         {"ip"?}  (sem token; o aparelho pode nao estar cadastrado)
                    caresync/MAC/doses/pedir     {"token", "janela_minutos"?}
                    caresync/MAC/eventos         {"token", "eventos": [...]}
                    caresync/MAC/telemetria      {"token", "uv_index"?, "umidade"?, "temperatura"?}
                    caresync/MAC/status          "online" | "offline" (retido; "offline" = last will)
  backend -> ESP32  caresync/MAC/anuncio/resultado  {"mac_address", "cadastrado"}
                    caresync/MAC/doses           igual ao GET /esp32/doses
                    caresync/MAC/eventos/resultado  igual a resposta do POST /esp32/eventos
                    caresync/MAC/comandos        {"comandos": [...]}
                    caresync/MAC/erro            {"topico", "detail"}
"""
import json
import logging
import threading

import paho.mqtt.client as mqtt
from fastapi.encoders import jsonable_encoder
from pydantic import ValidationError

from app.config import obter_configuracoes
from app.core.security import buscar_dispositivo_por_mac
from app.regras import mac_para_topico, normalizar_mac, token_dispositivo_valido
from app.schemas.esp32 import LoteEventos, TelemetriaEntrada
from app.services import dispositivo_service, hardware_service

logger = logging.getLogger("caresync.mqtt")

PREFIXO = "caresync"
QOS = 1


class ErroMensagem(Exception):
    """Mensagem recusada; o motivo volta ao ESP32 no topico .../erro."""


class PonteMQTT:
    def __init__(self, host: str, porta: int, usuario: str | None, senha: str | None, tls: bool, client_id: str):
        self._topicos: dict[str, str] = {}  # id_dispositivo -> MAC do topico (preenchido quando o ESP32 fala)
        self._trava = threading.Lock()
        # clean_session=False + client_id fixo: se o backend cair ou o Render dormir, o broker guarda
        # as mensagens QoS 1 dos ESP32 e entrega quando a ponte voltar.
        self.cliente = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id, clean_session=False)
        if usuario:
            self.cliente.username_pw_set(usuario, senha)
        if tls:
            self.cliente.tls_set()
        self.cliente.reconnect_delay_set(min_delay=1, max_delay=60)
        self.cliente.on_connect = self._ao_conectar
        self.cliente.on_message = self._ao_receber
        self.cliente.on_disconnect = lambda *a: logger.warning("MQTT desconectado; tentando reconectar")
        self.host, self.porta = host, porta

    # ---------- ciclo de vida ----------
    def iniciar(self) -> None:
        self.cliente.connect_async(self.host, self.porta, keepalive=60)
        self.cliente.loop_start()
        hardware_service.ao_enfileirar_comando(self.empurrar_comandos)
        logger.info("Ponte MQTT iniciada em %s:%s", self.host, self.porta)

    def parar(self) -> None:
        self.cliente.disconnect()
        self.cliente.loop_stop()

    def _ao_conectar(self, cliente, _userdata, _flags, reason_code, _props):
        if reason_code.is_failure:
            logger.error("Broker recusou a conexao: %s", reason_code)
            return
        for sufixo in ("anuncio", "doses/pedir", "eventos", "telemetria", "status"):
            cliente.subscribe(f"{PREFIXO}/+/{sufixo}", qos=QOS)
        logger.info("Conectado ao broker MQTT")

    # ---------- entrada ----------
    def _ao_receber(self, _cliente, _userdata, msg: mqtt.MQTTMessage) -> None:
        partes = msg.topic.split("/")
        if len(partes) < 3 or partes[0] != PREFIXO:
            return
        topico_mac, acao = partes[1], "/".join(partes[2:])
        try:
            self.tratar(topico_mac, acao, msg.payload)
        except ErroMensagem as erro:
            self.publicar(topico_mac, "erro", {"topico": msg.topic, "detail": str(erro)})
        except Exception:  # nunca derrubar a thread do paho
            logger.exception("Erro ao tratar %s", msg.topic)
            self.publicar(topico_mac, "erro", {"topico": msg.topic, "detail": "Erro no servidor."})

    def tratar(self, topico_mac: str, acao: str, payload: bytes) -> None:
        try:
            mac = normalizar_mac(topico_mac)
        except ValueError:
            raise ErroMensagem("O topico deve trazer o MAC do ESP32 (12 digitos, ex.: A4CF123B9E01).")
        if acao == "status":
            logger.info("Dispensador %s: %s", mac, payload.decode(errors="replace"))
            return  # OFFLINE e detectado pelo ultimo_contato (5 min), como no HTTP
        try:
            dados = json.loads(payload or b"{}")
        except json.JSONDecodeError:
            raise ErroMensagem("JSON invalido.")
        if not isinstance(dados, dict):
            raise ErroMensagem("Esperado um objeto JSON.")
        if acao == "anuncio":
            ip = dados.get("ip")
            if ip is not None and (not isinstance(ip, str) or len(ip) > 45):
                raise ErroMensagem("ip invalido.")
            self.publicar(topico_mac, "anuncio/resultado", dispositivo_service.registrar_anuncio(mac, ip))
            return
        id_dispositivo = self._autenticar(topico_mac, mac, dados.pop("token", None))

        try:
            if acao == "doses/pedir":
                janela = int(dados.get("janela_minutos", 60))
                if not 0 <= janela <= 24 * 60:
                    raise ErroMensagem("janela_minutos deve estar entre 0 e 1440.")
                self.publicar(topico_mac, "doses", dispositivo_service.consultar_doses(id_dispositivo, janela))
            elif acao == "eventos":
                lote = LoteEventos.model_validate(dados)
                resultados = dispositivo_service.receber_eventos(id_dispositivo, lote.eventos)
                self.publicar(topico_mac, "eventos/resultado", resultados)
            elif acao == "telemetria":
                dispositivo_service.receber_telemetria(id_dispositivo, TelemetriaEntrada.model_validate(dados))
        except (ValidationError, ValueError, TypeError) as erro:
            raise ErroMensagem(f"Dados invalidos: {erro}")

    def _autenticar(self, topico_mac: str, mac: str, token: str | None) -> str:
        if not token_dispositivo_valido(mac, token or "", obter_configuracoes().device_token_secret):
            raise ErroMensagem("Dispositivo nao autenticado (token invalido).")
        linha = buscar_dispositivo_por_mac(mac)
        if not linha:
            raise ErroMensagem("Dispositivo nao cadastrado.")
        id_dispositivo = str(linha["id_dispositivo"])
        with self._trava:
            self._topicos[id_dispositivo] = mac_para_topico(mac)
        return id_dispositivo

    # ---------- saida ----------
    def publicar(self, topico_mac: str, sufixo: str, conteudo) -> None:
        texto = json.dumps(jsonable_encoder(conteudo), ensure_ascii=False)
        self.cliente.publish(f"{PREFIXO}/{topico_mac}/{sufixo}", texto, qos=QOS)

    def empurrar_comandos(self, id_dispositivo: str) -> None:
        """Entrega na hora um comando criado no app (ex.: TESTAR_ALARME).

        Se o ESP32 ainda nao falou com esta ponte, o comando fica na fila e segue junto
        da proxima resposta de doses.
        """
        with self._trava:
            topico_mac = self._topicos.get(id_dispositivo)
        if not topico_mac or not self.cliente.is_connected():
            return
        comandos = hardware_service.retirar_comandos(id_dispositivo)
        if comandos:
            self.publicar(topico_mac, "comandos", {"comandos": comandos})


_ponte: PonteMQTT | None = None


def iniciar() -> PonteMQTT | None:
    """Liga a ponte se MQTT_HOST estiver configurado. Chamado no startup da API."""
    global _ponte
    cfg = obter_configuracoes()
    if not cfg.mqtt_host:
        logger.info("MQTT_HOST vazio: ponte MQTT desligada (so HTTP).")
        return None
    _ponte = PonteMQTT(cfg.mqtt_host, cfg.mqtt_port, cfg.mqtt_user, cfg.mqtt_password, cfg.mqtt_tls, cfg.mqtt_client_id)
    _ponte.iniciar()
    return _ponte


def parar() -> None:
    global _ponte
    if _ponte:
        _ponte.parar()
        _ponte = None
