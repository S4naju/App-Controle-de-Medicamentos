"""Testes da camada HTTP sem banco: autenticacao do ESP32 e rotas protegidas."""
from fastapi.testclient import TestClient

from app.core import security
from app.main import app
from app.regras import gerar_token_dispositivo

cliente = TestClient(app)


def test_health():
    assert cliente.get("/health").json()["status"] == "online"


def test_rotas_do_app_exigem_login():
    assert cliente.get("/medicamentos").status_code in (401, 403)


def test_esp32_sem_cabecalhos_e_recusado():
    assert cliente.get("/esp32/doses").status_code == 422


def test_esp32_com_token_errado_e_recusado(monkeypatch):
    monkeypatch.setattr(security, "buscar_dispositivo_por_serie", lambda s: {"id_dispositivo": "x", "numero_serie": s, "id_usuario": "u"})
    r = cliente.post("/esp32/heartbeat", headers={"X-Device-Serial": "CS-1", "X-Device-Token": "errado"})
    assert r.status_code == 401


def test_esp32_nao_cadastrado_e_recusado(monkeypatch):
    monkeypatch.setattr(security, "buscar_dispositivo_por_serie", lambda s: None)
    token = gerar_token_dispositivo("CS-1", "segredo-de-teste")
    r = cliente.post("/esp32/heartbeat", headers={"X-Device-Serial": "CS-1", "X-Device-Token": token})
    assert r.status_code == 401
