"""Ponte MQTT sem broker: so a traducao mensagem -> regras -> resposta."""
import json

import pytest

from app import mqtt_bridge
from app.regras import gerar_token_dispositivo
from app.services import hardware_service

MAC = "A4:CF:12:3B:9E:01"
TOPICO = "A4CF123B9E01"  # forma do MAC usada nos topicos
TOKEN = gerar_token_dispositivo(MAC, "segredo-de-teste")


@pytest.fixture
def ponte(monkeypatch):
    monkeypatch.setattr(mqtt_bridge, "buscar_dispositivo_por_mac",
                        lambda m: {"id_dispositivo": "disp-1", "mac_address": m, "id_usuario": "u"} if m == MAC else None)
    p = mqtt_bridge.PonteMQTT("localhost", 1883, None, None, False, "teste")
    p.publicados = []
    p.publicar = lambda topico, sufixo, conteudo: p.publicados.append((topico, sufixo, json.loads(json.dumps(mqtt_bridge.jsonable_encoder(conteudo)))))
    hardware_service.limpar_tudo()
    return p


def _msg(topico, dados):
    class Msg:
        topic = topico
        payload = json.dumps(dados).encode()
    return Msg()


def test_pedir_doses_responde_no_topico_doses(ponte, monkeypatch):
    chamadas = []
    monkeypatch.setattr(mqtt_bridge.dispositivo_service, "consultar_doses",
                        lambda disp, janela: chamadas.append((disp, janela)) or {"doses": [], "comandos": []})
    ponte._ao_receber(None, None, _msg(f"caresync/{TOPICO}/doses/pedir", {"token": TOKEN, "janela_minutos": 30}))
    assert chamadas == [("disp-1", 30)]
    assert ponte.publicados == [(TOPICO, "doses", {"doses": [], "comandos": []})]


def test_token_errado_responde_erro(ponte):
    ponte._ao_receber(None, None, _msg(f"caresync/{TOPICO}/doses/pedir", {"token": "errado"}))
    assert ponte.publicados[0][1] == "erro"
    assert "token" in ponte.publicados[0][2]["detail"]


def test_mac_nao_cadastrado_responde_erro(ponte):
    outra = "A4CF123B9E99"
    token = gerar_token_dispositivo(outra, "segredo-de-teste")
    ponte._ao_receber(None, None, _msg(f"caresync/{outra}/eventos", {"token": token, "eventos": []}))
    assert ponte.publicados == [(outra, "erro", {"topico": f"caresync/{outra}/eventos", "detail": "Dispositivo nao cadastrado."})]


def test_eventos_vao_para_o_mesmo_processamento_do_http(ponte, monkeypatch):
    from app.schemas.esp32 import ResultadoEvento
    monkeypatch.setattr(mqtt_bridge.dispositivo_service, "receber_eventos",
                        lambda disp, evs: [ResultadoEvento(chave_evento=e.chave_evento, resultado="PROCESSADO") for e in evs])
    evento = {"chave_evento": "A4CF123B9E01-000001", "tipo": "LIBERACAO", "id_dispensacao": "d1"}
    ponte._ao_receber(None, None, _msg(f"caresync/{TOPICO}/eventos", {"token": TOKEN, "eventos": [evento]}))
    topico, sufixo, corpo = ponte.publicados[0]
    assert (topico, sufixo) == (TOPICO, "eventos/resultado")
    assert corpo[0]["resultado"] == "PROCESSADO"


def test_evento_invalido_responde_erro(ponte):
    ponte._ao_receber(None, None, _msg(f"caresync/{TOPICO}/eventos", {"token": TOKEN, "eventos": [{"tipo": "XYZ"}]}))
    assert ponte.publicados[0][1] == "erro"


def test_comando_do_app_e_empurrado_na_hora(ponte, monkeypatch):
    monkeypatch.setattr(mqtt_bridge.dispositivo_service, "receber_telemetria", lambda disp, dados: {})
    monkeypatch.setattr(ponte.cliente, "is_connected", lambda: True)
    # O ESP32 precisa ter falado uma vez para a ponte saber o MAC dele.
    ponte._ao_receber(None, None, _msg(f"caresync/{TOPICO}/telemetria", {"token": TOKEN, "umidade": 40}))
    hardware_service.enfileirar_alarme("disp-1", 2, "teste", "Ana")  # sem ponte registrada: fica na fila
    ponte.empurrar_comandos("disp-1")
    topico, sufixo, corpo = ponte.publicados[-1]
    assert (topico, sufixo) == (TOPICO, "comandos")
    assert corpo["comandos"][0]["tipo"] == "TESTAR_ALARME"
    assert hardware_service.retirar_comandos("disp-1") == []  # entregue uma unica vez


def test_mac_minusculo_no_topico_tambem_autentica(ponte, monkeypatch):
    monkeypatch.setattr(mqtt_bridge.dispositivo_service, "consultar_doses", lambda disp, janela: {"doses": []})
    ponte._ao_receber(None, None, _msg(f"caresync/{TOPICO.lower()}/doses/pedir", {"token": TOKEN}))
    assert ponte.publicados[0][1] == "doses"


def test_topico_sem_mac_valido_responde_erro(ponte):
    ponte._ao_receber(None, None, _msg("caresync/CS-0001/doses/pedir", {"token": TOKEN}))
    assert ponte.publicados[0][1] == "erro"
    assert "MAC" in ponte.publicados[0][2]["detail"]


def test_anuncio_nao_precisa_de_token(ponte, monkeypatch):
    anuncios = []
    monkeypatch.setattr(mqtt_bridge.dispositivo_service, "registrar_anuncio",
                        lambda mac, ip: anuncios.append((mac, ip)) or {"mac_address": mac, "cadastrado": False})
    ponte._ao_receber(None, None, _msg(f"caresync/{TOPICO}/anuncio", {"ip": "192.168.0.15"}))
    assert anuncios == [(MAC, "192.168.0.15")]
    assert ponte.publicados == [(TOPICO, "anuncio/resultado", {"mac_address": MAC, "cadastrado": False})]
