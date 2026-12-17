"""Regras de negocio puras (sem banco), faceis de testar."""
import hashlib
import hmac
import math
import re
from datetime import datetime, timedelta

# Limite de referencia do projeto: medicamento fora do blister por no maximo 7 dias.
PRAZO_ARMAZENAMENTO_DIAS = 7
# RF07: alerta critico se a retirada nao ocorrer em ate 30 minutos.
TOLERANCIA_RETIRADA_MINUTOS = 30
# Sem contato ha mais que isso, o dispensador e considerado offline.
LIMITE_OFFLINE = timedelta(minutes=5)


def data_limite_armazenamento(data_abastecimento: datetime) -> datetime:
    return data_abastecimento + timedelta(days=PRAZO_ARMAZENAMENTO_DIAS)


def situacao_armazenamento(data_limite: datetime | None, agora: datetime) -> dict:
    """Retorna dias restantes e a situacao: OK, ATENCAO (vence em ate 1 dia) ou VENCIDO."""
    if data_limite is None:
        return {"dias_restantes": None, "situacao": "OK"}
    restante = data_limite - agora
    if restante <= timedelta(0):
        situacao = "VENCIDO"
    elif restante <= timedelta(days=1):
        situacao = "ATENCAO"
    else:
        situacao = "OK"
    dias = math.ceil(restante.total_seconds() / 86400) if restante > timedelta(0) else 0
    return {"dias_restantes": dias, "situacao": situacao}


def esta_online(ultimo_contato: datetime | None, agora: datetime) -> bool:
    return ultimo_contato is not None and agora - ultimo_contato <= LIMITE_OFFLINE


_HEX_MAC = re.compile(r"^[0-9A-F]{12}$")


def normalizar_mac(valor: str) -> str:
    """Aceita o MAC do ESP32 em qualquer formato comum e devolve AA:BB:CC:DD:EE:FF.

    Exemplos aceitos: "a4:cf:12:3b:9e:01", "A4-CF-12-3B-9E-01", "a4cf123b9e01".
    Levanta ValueError se nao for um MAC valido.
    """
    hexa = re.sub(r"[\s:\-.]", "", (valor or "")).upper()
    if not _HEX_MAC.match(hexa):
        raise ValueError("MAC invalido. Use o formato AA:BB:CC:DD:EE:FF.")
    return ":".join(hexa[i:i + 2] for i in range(0, 12, 2))


def mac_para_topico(mac: str) -> str:
    """Forma do MAC usada nos topicos MQTT: so os 12 digitos, sem separador (ex.: A4CF123B9E01)."""
    return normalizar_mac(mac).replace(":", "")


def gerar_token_dispositivo(mac: str, segredo: str) -> str:
    """Token do ESP32 derivado do MAC (HMAC-SHA256). Nao precisa ser guardado no banco."""
    return hmac.new(segredo.encode(), normalizar_mac(mac).encode(), hashlib.sha256).hexdigest()


def token_dispositivo_valido(mac: str, token: str, segredo: str) -> bool:
    try:
        esperado = gerar_token_dispositivo(mac, segredo)
    except ValueError:
        return False
    return hmac.compare_digest(esperado, (token or "").strip().lower())
