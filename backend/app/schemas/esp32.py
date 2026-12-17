from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.regras import normalizar_mac

TipoEvento = Literal["LIBERACAO", "RETIRADA", "FALHA_DISPENSACAO", "FALHA_SENSOR"]


class EventoDispositivo(BaseModel):
    chave_evento: str = Field(min_length=1, max_length=120, description="Identificador unico gerado pelo ESP32 (idempotencia)")
    tipo: TipoEvento
    id_dispensacao: str | None = None
    ocorrido_em: datetime | None = None
    detalhe: str | None = Field(default=None, max_length=500)


class LoteEventos(BaseModel):
    eventos: list[EventoDispositivo] = Field(min_length=1, max_length=100)


class ResultadoEvento(BaseModel):
    chave_evento: str
    resultado: Literal["PROCESSADO", "DUPLICADO", "REJEITADO"]
    status_dispensacao: str | None = None
    motivo: str | None = None


class TelemetriaEntrada(BaseModel):
    uv_index: float | None = Field(default=None, ge=0, le=20)
    umidade: float | None = Field(default=None, ge=0, le=100, description="Umidade relativa em %")
    temperatura: float | None = Field(default=None, ge=-20, le=80, description="Graus Celsius")


class AnuncioDispositivo(BaseModel):
    """Mensagem que o ESP32 manda ao ligar, antes mesmo de estar cadastrado."""
    mac: str = Field(min_length=12, max_length=17)
    ip: str | None = Field(default=None, max_length=45, description="IP local do ESP32 (so informativo)")

    @field_validator("mac")
    @classmethod
    def _mac_valido(cls, valor: str) -> str:
        return normalizar_mac(valor)
