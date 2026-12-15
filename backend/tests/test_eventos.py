"""Regras do processamento de eventos do ESP32 com um repositorio em memoria."""
from datetime import datetime, timezone

from app.schemas.esp32 import EventoDispositivo
from app.services.eventos_service import ErroRegra, processar_evento, processar_lote

DISP = "disp-1"


class RepoFalso:
    def __init__(self, dispensacoes: dict, estoque: int = 10):
        self.d = dispensacoes
        self.estoque = estoque
        self.alertas = []

    def executar_isolado(self, funcao):
        copia = {k: dict(v) for k, v in self.d.items()}
        try:
            funcao()
        except ErroRegra:
            self.d = copia
            raise

    def buscar_dispensacao(self, id_dispensacao, id_dispositivo):
        item = self.d.get(id_dispensacao)
        return dict(item) if item and item["disp"] == id_dispositivo else None

    def registrar_liberacao(self, id_dispensacao, chave):
        if any(v.get("chave_evento_dispositivo") == chave for v in self.d.values()):
            raise ErroRegra("chave duplicada")
        item = self.d[id_dispensacao]
        if self.estoque <= 0:
            item.update(status="FALHA", chave_evento_dispositivo=chave)
            return
        self.estoque -= 1
        item.update(status="LIBERADA", chave_evento_dispositivo=chave)

    def confirmar_retirada(self, id_dispensacao):
        self.d[id_dispensacao]["status"] = "RETIRADA"

    def registrar_falha_dispensacao(self, disp, chave, detalhe):
        self.d[disp["id_dispensacao"]].update(status="FALHA", chave_evento_dispositivo=chave)
        self.alertas.append("FALHA_DISPENSACAO")

    def registrar_falha_sensor(self, id_dispositivo, disp, detalhe):
        self.alertas.append("FALHA_SENSOR")


def novo_repo(status="PROGRAMADA", **kw):
    return RepoFalso({"d1": {"id_dispensacao": "d1", "disp": DISP, "status": status, "chave_evento_dispositivo": None}}, **kw)


def ev(tipo, chave="k1", id_disp="d1", **kw):
    return EventoDispositivo(chave_evento=chave, tipo=tipo, id_dispensacao=id_disp, **kw)


def test_liberacao_processada():
    repo = novo_repo()
    r = processar_evento(repo, DISP, ev("LIBERACAO"))
    assert (r.resultado, r.status_dispensacao) == ("PROCESSADO", "LIBERADA")
    assert repo.estoque == 9


def test_liberacao_reenviada_nao_duplica():
    repo = novo_repo()
    processar_evento(repo, DISP, ev("LIBERACAO"))
    r = processar_evento(repo, DISP, ev("LIBERACAO"))
    assert r.resultado == "DUPLICADO"
    assert repo.estoque == 9


def test_segunda_liberacao_com_outra_chave_e_rejeitada_rn01():
    repo = novo_repo()
    processar_evento(repo, DISP, ev("LIBERACAO", chave="k1"))
    r = processar_evento(repo, DISP, ev("LIBERACAO", chave="k2"))
    assert r.resultado == "REJEITADO"
    assert repo.estoque == 9


def test_liberacao_sem_estoque_vira_falha_rn02():
    repo = novo_repo(estoque=0)
    r = processar_evento(repo, DISP, ev("LIBERACAO"))
    assert (r.resultado, r.status_dispensacao) == ("PROCESSADO", "FALHA")


def test_retirada_so_depois_da_liberacao():
    repo = novo_repo()
    assert processar_evento(repo, DISP, ev("RETIRADA", chave="r1")).resultado == "REJEITADO"
    processar_evento(repo, DISP, ev("LIBERACAO"))
    assert processar_evento(repo, DISP, ev("RETIRADA", chave="r1")).status_dispensacao == "RETIRADA"
    assert processar_evento(repo, DISP, ev("RETIRADA", chave="r1")).resultado == "DUPLICADO"


def test_retirada_de_dose_atrasada_e_aceita():
    repo = novo_repo(status="ATRASADA")
    assert processar_evento(repo, DISP, ev("RETIRADA")).resultado == "PROCESSADO"


def test_dispensacao_de_outro_dispositivo_e_rejeitada():
    repo = novo_repo()
    r = processar_evento(repo, "outro", ev("LIBERACAO"))
    assert r.resultado == "REJEITADO"
    assert repo.estoque == 10


def test_evento_sem_dispensacao_so_para_falha_de_sensor():
    repo = novo_repo()
    assert processar_evento(repo, DISP, ev("LIBERACAO", id_disp=None)).resultado == "REJEITADO"
    assert processar_evento(repo, DISP, ev("FALHA_SENSOR", id_disp=None)).resultado == "PROCESSADO"
    assert repo.alertas == ["FALHA_SENSOR"]


def test_falha_de_dispensacao_gera_alerta_uma_vez():
    repo = novo_repo()
    assert processar_evento(repo, DISP, ev("FALHA_DISPENSACAO", chave="f1")).status_dispensacao == "FALHA"
    assert processar_evento(repo, DISP, ev("FALHA_DISPENSACAO", chave="f1")).resultado == "DUPLICADO"
    assert repo.alertas == ["FALHA_DISPENSACAO"]


def test_lote_com_varias_doses():
    repo = RepoFalso({
        "d1": {"id_dispensacao": "d1", "disp": DISP, "status": "PROGRAMADA", "chave_evento_dispositivo": None},
        "d2": {"id_dispensacao": "d2", "disp": DISP, "status": "PROGRAMADA", "chave_evento_dispositivo": None},
    })
    resultados = processar_lote(repo, DISP, [
        ev("LIBERACAO", chave="k1", id_disp="d1"),
        ev("LIBERACAO", chave="k1-novo", id_disp="d2"),
    ])
    assert [r.resultado for r in resultados] == ["PROCESSADO", "PROCESSADO"]


def test_lote_offline_e_processado_em_ordem_cronologica():
    repo = novo_repo()
    t1 = datetime(2026, 12, 12, 8, 0, tzinfo=timezone.utc)
    t2 = datetime(2026, 12, 12, 8, 5, tzinfo=timezone.utc)
    # Chegam fora de ordem: a retirada (t2) antes da liberacao (t1).
    resultados = processar_lote(repo, DISP, [
        ev("RETIRADA", chave="r1", ocorrido_em=t2),
        ev("LIBERACAO", chave="l1", ocorrido_em=t1),
    ])
    assert [(r.chave_evento, r.resultado) for r in resultados] == [("l1", "PROCESSADO"), ("r1", "PROCESSADO")]
