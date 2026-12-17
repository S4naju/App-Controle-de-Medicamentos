"""Vitrine publica dos pacientes de exemplo."""
from fastapi.testclient import TestClient

from app.main import app
from app.routes import demo

cliente = TestClient(app)


def test_demo_lista_pacientes_sem_login(monkeypatch):
    monkeypatch.setattr(demo, "buscar_pacientes_demo", lambda: [{
        "id_paciente": "20000000-0000-4000-8000-000000000001",
        "nome": "Maria Oliveira",
        "data_nascimento": "1949-03-07",
        "responsavel": "Mariana Oliveira",
        "mac_address": "24:6F:28:00:00:01",
        "medicamentos": [
            {"nome": "Losartana potassica", "dosagem": "50 mg", "data_limite_armazenamento": "2000-01-01T00:00:00+00:00"},
            {"nome": "Vitamina D", "dosagem": None, "data_limite_armazenamento": None},
        ],
    }])
    r = cliente.get("/demo/pacientes")
    assert r.status_code == 200
    meds = r.json()[0]["medicamentos"]
    assert meds[0]["situacao"] == "VENCIDO"
    assert meds[1]["situacao"] == "OK"


def test_demo_so_le_pacientes_de_exemplo():
    assert demo.PREFIXO_DEMO == "20000000-0000-4000-8000-%"
    assert "LIKE %s" in demo.CONSULTA_PACIENTES
