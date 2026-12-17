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
    monkeypatch.setattr(security, "buscar_dispositivo_por_mac", lambda m: {"id_dispositivo": "x", "mac_address": m, "id_usuario": "u"})
    r = cliente.post("/esp32/heartbeat", headers={"X-Device-Mac": "A4:CF:12:3B:9E:01", "X-Device-Token": "errado"})
    assert r.status_code == 401


def test_esp32_nao_cadastrado_e_recusado(monkeypatch):
    monkeypatch.setattr(security, "buscar_dispositivo_por_mac", lambda m: None)
    token = gerar_token_dispositivo("A4:CF:12:3B:9E:01", "segredo-de-teste")
    r = cliente.post("/esp32/heartbeat", headers={"X-Device-Mac": "A4:CF:12:3B:9E:01", "X-Device-Token": token})
    assert r.status_code == 401


def test_cors_aceita_localhost_e_127_em_qualquer_porta():
    for origem in ("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174"):
        r = cliente.options("/auth/register", headers={"Origin": origem, "Access-Control-Request-Method": "POST"})
        assert r.headers.get("access-control-allow-origin") == origem


def test_erro_inesperado_volta_como_json_com_cors(monkeypatch):
    from app.routes import auth as rotas_auth

    def explode(*a, **k):
        raise RuntimeError("banco fora do ar")

    monkeypatch.setattr(rotas_auth, "realizar_login", explode)
    r = cliente.post("/auth/login", json={"email": "a@b.com", "senha": "x"}, headers={"Origin": "http://localhost:5173"})
    assert r.status_code == 500
    assert "banco fora do ar" in r.json()["detail"]
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_dispensadores_disponiveis_exigem_login():
    assert cliente.get("/dispositivos/disponiveis").status_code in (401, 403)
    assert cliente.post("/dispositivos/00000000-0000-0000-0000-000000000000/entrar").status_code in (401, 403)


def test_esp32_cadastrado_entra_com_mac_em_qualquer_formato(monkeypatch):
    from app.services import dispositivo_service
    vistos = []
    monkeypatch.setattr(security, "buscar_dispositivo_por_mac",
                        lambda m: vistos.append(m) or {"id_dispositivo": "x", "mac_address": m, "id_usuario": "u"})
    monkeypatch.setattr(dispositivo_service, "registrar_contato", lambda disp: None)
    token = gerar_token_dispositivo("A4:CF:12:3B:9E:01", "segredo-de-teste")
    r = cliente.post("/esp32/heartbeat", headers={"X-Device-Mac": "a4cf123b9e01", "X-Device-Token": token})
    assert r.status_code == 200
    assert vistos == ["A4:CF:12:3B:9E:01"]


def test_anuncio_http_sem_token(monkeypatch):
    from app.services import dispositivo_service
    monkeypatch.setattr(dispositivo_service, "registrar_anuncio",
                        lambda mac, ip: {"mac_address": mac, "cadastrado": False})
    r = cliente.post("/esp32/anuncio", json={"mac": "a4-cf-12-3b-9e-01", "ip": "192.168.0.15"})
    assert r.status_code == 200
    assert r.json() == {"mac_address": "A4:CF:12:3B:9E:01", "cadastrado": False}


def test_anuncio_com_mac_invalido_e_recusado():
    assert cliente.post("/esp32/anuncio", json={"mac": "CS-0001"}).status_code == 422


def test_dispensadores_detectados_exigem_login():
    assert cliente.get("/dispositivos/detectados").status_code in (401, 403)
