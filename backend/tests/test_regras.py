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


def test_telemetria_e_alarme_em_memoria():
    from app.services import hardware_service as hw

    hw.limpar_tudo()
    assert hw.avaliar_telemetria(None) == {"uv": "SEM_LEITURA", "umidade": "SEM_LEITURA", "temperatura": "SEM_LEITURA"}
    hw.registrar_telemetria("d1", hw.Leitura(uv_index=0, umidade=70))
    hw.registrar_telemetria("d1", hw.Leitura(temperatura=24))  # leitura parcial mantem as outras
    leitura = hw.ler_telemetria("d1")
    assert (leitura["uv_index"], leitura["umidade"], leitura["temperatura"]) == (0, 70, 24)
    assert hw.avaliar_telemetria(leitura) == {"uv": "OK", "umidade": "ALERTA", "temperatura": "OK"}

    hw.enfileirar_alarme("d1", 2, "teste", "Gui")
    entregues = hw.retirar_comandos("d1")
    assert [c["tipo"] for c in entregues] == ["TESTAR_ALARME"] and entregues[0]["entregue_em"]
    assert hw.retirar_comandos("d1") == []  # cada comando e entregue uma vez
    assert hw.ultimo_alarme("d1")["numero_compartimento"] == 2
