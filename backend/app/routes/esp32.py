"""Contrato HTTP com o dispensador (ESP32). Ver docs/contrato-esp32.md.

Identificacao: MAC do ESP32. Autenticacao: cabecalhos X-Device-Mac e X-Device-Token.
O anuncio (POST /esp32/anuncio) e a unica rota sem token: o aparelho ainda pode nao estar cadastrado.
As mesmas operacoes tambem chegam por MQTT (app/mqtt_bridge.py, docs/integracao-mqtt-esp32.md).
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query

from app.core.security import DispositivoAutenticado, obter_dispositivo
from app.schemas.esp32 import AnuncioDispositivo, LoteEventos, ResultadoEvento, TelemetriaEntrada
from app.services import dispositivo_service

router = APIRouter(prefix="/esp32", tags=["ESP32"])


@router.post("/anuncio")
def anuncio(dados: AnuncioDispositivo):
    """O ESP32 chama ao ligar: informa o MAC e o IP local. Nao precisa de token."""
    return dispositivo_service.registrar_anuncio(dados.mac, dados.ip)


@router.post("/heartbeat")
def heartbeat(disp: DispositivoAutenticado = Depends(obter_dispositivo)):
    dispositivo_service.registrar_contato(disp.id_dispositivo)
    return {"ok": True, "agora": datetime.now(timezone.utc)}


@router.get("/doses")
def doses(
    janela_minutos: int = Query(default=60, ge=0, le=24 * 60, description="Tambem devolve doses que vencem nesta janela"),
    disp: DispositivoAutenticado = Depends(obter_dispositivo),
):
    """Doses a liberar. `liberar_agora=true` quando o horario ja chegou (RF02/RF04)."""
    return dispositivo_service.consultar_doses(disp.id_dispositivo, janela_minutos)


@router.post("/telemetria")
def telemetria(dados: TelemetriaEntrada, disp: DispositivoAutenticado = Depends(obter_dispositivo)):
    """Leituras dos sensores da camara: indice UV, umidade e temperatura."""
    return dispositivo_service.receber_telemetria(disp.id_dispositivo, dados)


@router.post("/eventos", response_model=list[ResultadoEvento])
def eventos(lote: LoteEventos, disp: DispositivoAutenticado = Depends(obter_dispositivo)):
    """Recebe LIBERACAO, RETIRADA, FALHA_DISPENSACAO e FALHA_SENSOR. Idempotente por chave_evento (HU05)."""
    return dispositivo_service.receber_eventos(disp.id_dispositivo, lote.eventos)
