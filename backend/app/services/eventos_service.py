"""Processamento dos eventos enviados pelo ESP32 (HU05 / UC de sincronizacao).

Cada evento e processado isoladamente e de forma idempotente: se o ESP32 reenviar um
evento ja processado (ex.: apos queda de conexao), o servidor responde DUPLICADO e nao
cria outro registro (RNF12 / HU05).
"""
from typing import Protocol

from app.schemas.esp32 import EventoDispositivo, ResultadoEvento

STATUS_RETIRADA = {"RETIRADA", "RETIRADA_COM_ATRASO"}
STATUS_AGUARDANDO_RETIRADA = {"LIBERADA", "ATRASADA"}


class ErroRegra(Exception):
    """Erro de regra de negocio vindo do banco (ex.: RAISE EXCEPTION das procedures)."""


class RepositorioEventos(Protocol):
    def buscar_dispensacao(self, id_dispensacao: str, id_dispositivo: str) -> dict | None:
        """Dispensacao (status, chave_evento_dispositivo, ...) se ela pertencer a este dispositivo."""

    def registrar_liberacao(self, id_dispensacao: str, chave_evento: str) -> None: ...

    def confirmar_retirada(self, id_dispensacao: str) -> None: ...

    def registrar_falha_dispensacao(self, dispensacao: dict, chave_evento: str, detalhe: str | None) -> None: ...

    def registrar_falha_sensor(self, id_dispositivo: str, dispensacao: dict | None, detalhe: str | None) -> None: ...

    def executar_isolado(self, funcao) -> None:
        """Executa `funcao` em uma transacao isolada (savepoint): se falhar, nada fica gravado."""


def processar_evento(repo: RepositorioEventos, id_dispositivo: str, evento: EventoDispositivo) -> ResultadoEvento:
    def resultado(tipo, status=None, motivo=None):
        return ResultadoEvento(chave_evento=evento.chave_evento, resultado=tipo, status_dispensacao=status, motivo=motivo)

    disp = None
    if evento.id_dispensacao:
        disp = repo.buscar_dispensacao(evento.id_dispensacao, id_dispositivo)
        if disp is None:
            return resultado("REJEITADO", motivo="Dispensacao nao encontrada para este dispositivo.")
    elif evento.tipo != "FALHA_SENSOR":
        return resultado("REJEITADO", motivo="id_dispensacao e obrigatorio para este tipo de evento.")

    status = disp["status"] if disp else None

    try:
        if evento.tipo == "LIBERACAO":
            if disp.get("chave_evento_dispositivo") == evento.chave_evento:
                return resultado("DUPLICADO", status)
            if status != "PROGRAMADA":
                return resultado("REJEITADO", status, f"Dose nao esta programada (status atual: {status}).")
            repo.executar_isolado(lambda: repo.registrar_liberacao(evento.id_dispensacao, evento.chave_evento))

        elif evento.tipo == "RETIRADA":
            if status in STATUS_RETIRADA:
                return resultado("DUPLICADO", status)
            if status not in STATUS_AGUARDANDO_RETIRADA:
                return resultado("REJEITADO", status, f"Dose nao esta aguardando retirada (status atual: {status}).")
            repo.executar_isolado(lambda: repo.confirmar_retirada(evento.id_dispensacao))

        elif evento.tipo == "FALHA_DISPENSACAO":
            if disp.get("chave_evento_dispositivo") == evento.chave_evento:
                return resultado("DUPLICADO", status)
            if status != "PROGRAMADA":
                return resultado("REJEITADO", status, f"Dose nao esta programada (status atual: {status}).")
            repo.executar_isolado(lambda: repo.registrar_falha_dispensacao(disp, evento.chave_evento, evento.detalhe))

        elif evento.tipo == "FALHA_SENSOR":
            repo.executar_isolado(lambda: repo.registrar_falha_sensor(id_dispositivo, disp, evento.detalhe))

    except ErroRegra as erro:
        return resultado("REJEITADO", status, str(erro))

    novo = repo.buscar_dispensacao(evento.id_dispensacao, id_dispositivo) if evento.id_dispensacao else None
    return resultado("PROCESSADO", novo["status"] if novo else None)


def processar_lote(repo: RepositorioEventos, id_dispositivo: str, eventos: list[EventoDispositivo]) -> list[ResultadoEvento]:
    # Ordem cronologica (UC: retransmitir em ordem); eventos sem data mantem a ordem de envio.
    ordenados = sorted(
        enumerate(eventos),
        key=lambda par: (par[1].ocorrido_em is None, par[1].ocorrido_em.timestamp() if par[1].ocorrido_em else 0, par[0]),
    )
    return [processar_evento(repo, id_dispositivo, ev) for _, ev in ordenados]
