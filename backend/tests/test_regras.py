from datetime import datetime, timedelta, timezone

from app.regras import (
    data_limite_armazenamento,
    esta_online,
    gerar_token_dispositivo,
    situacao_armazenamento,
    token_dispositivo_valido,
)

AGORA = datetime(2026, 12, 12, 12, 0, tzinfo=timezone.utc)


def test_prazo_de_armazenamento_e_de_7_dias():
    assert data_limite_armazenamento(AGORA) == AGORA + timedelta(days=7)


def test_situacao_ok_com_folga():
    r = situacao_armazenamento(AGORA + timedelta(days=3, hours=2), AGORA)
    assert r == {"dias_restantes": 4, "situacao": "OK"}


def test_situacao_atencao_quando_falta_menos_de_um_dia():
    r = situacao_armazenamento(AGORA + timedelta(hours=5), AGORA)
    assert r == {"dias_restantes": 1, "situacao": "ATENCAO"}


def test_situacao_vencido():
    r = situacao_armazenamento(AGORA - timedelta(minutes=1), AGORA)
    assert r == {"dias_restantes": 0, "situacao": "VENCIDO"}


def test_sem_data_limite_nao_alerta():
    assert situacao_armazenamento(None, AGORA)["situacao"] == "OK"


def test_online_offline():
    assert esta_online(AGORA - timedelta(minutes=1), AGORA)
    assert not esta_online(AGORA - timedelta(minutes=10), AGORA)
    assert not esta_online(None, AGORA)


def test_token_do_dispositivo():
    token = gerar_token_dispositivo("CS-0001", "segredo")
    assert token_dispositivo_valido("CS-0001", token, "segredo")
    assert token_dispositivo_valido("CS-0001", token.upper(), "segredo")
    assert not token_dispositivo_valido("CS-0002", token, "segredo")
    assert not token_dispositivo_valido("CS-0001", token, "outro-segredo")
    assert not token_dispositivo_valido("CS-0001", "", "segredo")
