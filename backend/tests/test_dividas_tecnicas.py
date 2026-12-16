"""Testes das dividas tecnicas pagas: DT-07 (DEF-01) e DT-08 (DEF-02)."""
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.schemas.cuidado import DispositivoCriar
from app.validacao import mensagem_de_validacao

cliente = TestClient(app)
MAC = "AA:BB:CC:DD:EE:FF"


# ---------- DT-08 / DEF-02: erros de validacao em portugues ----------

def test_email_sem_dominio_completo_volta_em_portugues():
    r = cliente.post("/auth/register", json={"nome": "Ana Almeida", "email": "ana@caresync", "senha": "Senha@123"})
    assert r.status_code == 422
    assert r.json()["detail"] == "E-mail inválido. Use o formato nome@dominio.com."


def test_campo_obrigatorio_e_tamanho_minimo_em_portugues():
    r = cliente.post("/auth/register", json={"nome": "A", "email": "ana@caresync.com"})
    detalhe = r.json()["detail"]
    assert r.status_code == 422
    assert "Nome deve ter pelo menos 2 caracteres." in detalhe
    assert "Senha: campo obrigatório." in detalhe
    assert "String should" not in detalhe and "Field required" not in detalhe


def test_mensagem_de_validador_proprio_sem_prefixo_do_pydantic():
    erros = [{"type": "value_error", "loc": ("body", "mac_address"), "msg": "Value error, MAC invalido."}]
    assert mensagem_de_validacao(erros) == "MAC invalido."


def test_mensagens_repetidas_aparecem_uma_vez():
    erros = [{"type": "missing", "loc": ("body", "nome"), "msg": "Field required"}] * 2
    assert mensagem_de_validacao(erros) == "Nome: campo obrigatório."


# ---------- DT-07 / DEF-01: paciente novo junto com o dispensador ----------

def test_dispositivo_aceita_paciente_novo_pelo_nome():
    d = DispositivoCriar(mac_address=MAC, nome_paciente="Maria Almeida", senha_vinculo="123456")
    assert d.id_paciente is None and d.nome_paciente == "Maria Almeida"


def test_dispositivo_aceita_paciente_existente():
    d = DispositivoCriar(mac_address=MAC, id_paciente="pac-1", senha_vinculo="123456")
    assert d.id_paciente == "pac-1"


@pytest.mark.parametrize("paciente", [{}, {"id_paciente": "pac-1", "nome_paciente": "Maria Almeida"}])
def test_dispositivo_exige_exatamente_um_paciente(paciente):
    with pytest.raises(ValidationError):
        DispositivoCriar(mac_address=MAC, senha_vinculo="123456", **paciente)


def test_mac_repetido_nao_cria_paciente_novo(monkeypatch):
    """Se o MAC ja existe, a API recusa antes de criar qualquer paciente."""
    from app.core.security import Sessao, obter_sessao
    from app.routes import dispositivos as rotas

    inseridos = []

    class Tabela:
        def __init__(self, nome):
            self.nome = nome

        def insert(self, linha):
            inseridos.append(self.nome)
            return self

        def __getattr__(self, _):
            return lambda *a, **k: self

    class Banco:
        def table(self, nome):
            return Tabela(nome)

    class Conexao:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def execute(self, *a):
            return self

        def fetchone(self):
            return {"existe": 1}  # o MAC ja esta cadastrado

    sessao = Sessao.__new__(Sessao)
    sessao.db, sessao.id_usuario = Banco(), "usr-1"
    app.dependency_overrides[obter_sessao] = lambda: sessao
    monkeypatch.setattr(rotas, "conexao_confiavel", Conexao)
    try:
        r = cliente.post("/dispositivos", json={"mac_address": MAC, "nome_paciente": "Maria", "senha_vinculo": "123456"})
    finally:
        app.dependency_overrides.clear()
    assert r.status_code == 409
    assert inseridos == []
