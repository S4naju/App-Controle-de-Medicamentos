"""Regras de negocio puras (sem banco), faceis de testar."""
import hashlib
import hmac
import math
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


def gerar_token_dispositivo(numero_serie: str, segredo: str) -> str:
    """Token do ESP32 derivado do numero de serie (HMAC-SHA256). Nao precisa ser guardado no banco."""
    return hmac.new(segredo.encode(), numero_serie.strip().encode(), hashlib.sha256).hexdigest()


def token_dispositivo_valido(numero_serie: str, token: str, segredo: str) -> bool:
    esperado = gerar_token_dispositivo(numero_serie, segredo)
    return hmac.compare_digest(esperado, (token or "").strip().lower())
