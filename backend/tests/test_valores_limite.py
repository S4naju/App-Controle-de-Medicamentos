"""Testes unitarios de valores-limite das regras de negocio (atividade de testes).

Complementam os testes E2E (tests/e2e) nos pontos exatos das fronteiras, que a interface
nao consegue atingir com precisao de segundos.
"""
from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from app.regras import esta_online, situacao_armazenamento
from app.schemas.auth import CadastroRequest
from app.schemas.cuidado import AbastecimentoCriar, DispositivoCriar, ReceitaCriar

AGORA = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)
UM_SEG = timedelta(seconds=1)


# Prazo de 7 dias: fronteiras em "falta 1 dia" e "falta 0".
@pytest.mark.parametrize(
    "restante, situacao",
    [
        (timedelta(days=1) + UM_SEG, "OK"),
        (timedelta(days=1), "ATENCAO"),
        (UM_SEG, "ATENCAO"),
        (timedelta(0), "VENCIDO"),
        (-UM_SEG, "VENCIDO"),
    ],
)
def test_situacao_armazenamento_nas_fronteiras(restante, situacao):
    assert situacao_armazenamento(AGORA + restante, AGORA)["situacao"] == situacao


# Dispensador offline depois de 5 minutos sem contato.
@pytest.mark.parametrize("sem_contato, online", [(timedelta(minutes=5), True), (timedelta(minutes=5) + UM_SEG, False)])
def test_online_na_fronteira_de_5_minutos(sem_contato, online):
    assert esta_online(AGORA - sem_contato, AGORA) is online


@pytest.mark.parametrize("senha, valida", [("1234567", False), ("12345678", True), ("x" * 72, True), ("x" * 73, False)])
def test_senha_do_cadastro_entre_8_e_72(senha, valida):
    dados = {"nome": "Ana", "email": "ana@caresync.com", "senha": senha}
    if valida:
        CadastroRequest(**dados)
    else:
        with pytest.raises(ValidationError):
            CadastroRequest(**dados)


def _receita(**extra):
    base = {"id_paciente": "p", "nome": "Losartana", "intervalo_minutos": 480, "primeira_dose_em": AGORA}
    return ReceitaCriar(**{**base, **extra})


@pytest.mark.parametrize("qtd, valida", [(0, False), (1, True), (20, True), (21, False)])
def test_comprimidos_por_dose_entre_1_e_20(qtd, valida):
    if valida:
        assert _receita(quantidade_dose=qtd).quantidade_dose == qtd
    else:
        with pytest.raises(ValidationError):
            _receita(quantidade_dose=qtd)


@pytest.mark.parametrize("minutos, valido", [(0, False), (1, True), (10080, True), (10081, False)])
def test_intervalo_entre_1_minuto_e_7_dias(minutos, valido):
    if valido:
        _receita(intervalo_minutos=minutos)
    else:
        with pytest.raises(ValidationError):
            _receita(intervalo_minutos=minutos)


@pytest.mark.parametrize("qtd, valida", [(0, False), (1, True), (1000, True), (1001, False)])
def test_quantidade_abastecida_entre_1_e_1000(qtd, valida):
    if valida:
        AbastecimentoCriar(id_medicamento="m", id_compartimento="c", quantidade=qtd)
    else:
        with pytest.raises(ValidationError):
            AbastecimentoCriar(id_medicamento="m", id_compartimento="c", quantidade=qtd)


@pytest.mark.parametrize("gavetas, valida", [(0, False), (1, True), (32, True), (33, False)])
def test_gavetas_do_dispensador_entre_1_e_32(gavetas, valida):
    dados = {"mac_address": "a4cf123b9e01", "id_paciente": "p", "senha_vinculo": "abc123", "quantidade_compartimentos": gavetas}
    if valida:
        assert DispositivoCriar(**dados).mac_address == "A4:CF:12:3B:9E:01"
    else:
        with pytest.raises(ValidationError):
            DispositivoCriar(**dados)


@pytest.mark.parametrize("senha, valida", [("abc12", False), ("abc123", True)])
def test_senha_de_vinculo_minimo_6(senha, valida):
    dados = {"mac_address": "A4:CF:12:3B:9E:01", "id_paciente": "p", "senha_vinculo": senha}
    if valida:
        DispositivoCriar(**dados)
    else:
        with pytest.raises(ValidationError):
            DispositivoCriar(**dados)
