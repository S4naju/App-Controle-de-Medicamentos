"""Traduz os erros de validacao do Pydantic (422) para mensagens em portugues (DEF-02 / DT-08).

Sem isto o app mostrava textos tecnicos em ingles, como "value is not a valid email address".
"""
from typing import Any

NOMES_DE_CAMPOS = {
    "email": "E-mail",
    "senha": "Senha",
    "nome": "Nome",
    "nome_paciente": "Nome do paciente",
    "data_nascimento": "Data de nascimento",
    "data_nascimento_paciente": "Data de nascimento",
    "mac_address": "MAC do dispensador",
    "senha_vinculo": "Senha de vínculo",
    "quantidade_compartimentos": "Quantidade de gavetas",
    "quantidade": "Quantidade",
    "quantidade_dose": "Quantidade por dose",
    "intervalo_horas": "Intervalo entre doses",
    "numero_compartimento": "Gaveta",
}


def _campo(erro: dict[str, Any]) -> str:
    partes = [p for p in erro.get("loc", ()) if p not in ("body", "query", "path")]
    if not partes:
        return ""
    nome = str(partes[-1])
    return NOMES_DE_CAMPOS.get(nome, nome.replace("_", " ").capitalize())


def traduzir_erro(erro: dict[str, Any]) -> str:
    tipo = erro.get("type", "")
    ctx = erro.get("ctx") or {}
    campo = _campo(erro)
    msg = str(erro.get("msg", ""))

    if tipo == "value_error" and "email" in msg.lower():
        return "E-mail inválido. Use o formato nome@dominio.com."
    if tipo == "value_error":
        # Mensagens dos nossos validadores ja estao em portugues: tira o prefixo do Pydantic.
        return msg.removeprefix("Value error, ")
    if tipo == "missing":
        return f"{campo}: campo obrigatório." if campo else "Campo obrigatório."
    if tipo == "string_too_short":
        return f"{campo} deve ter pelo menos {ctx.get('min_length')} caracteres."
    if tipo == "string_too_long":
        return f"{campo} deve ter no máximo {ctx.get('max_length')} caracteres."
    if tipo == "greater_than":
        return f"{campo} deve ser maior que {ctx.get('gt')}."
    if tipo == "greater_than_equal":
        return f"{campo} deve ser no mínimo {ctx.get('ge')}."
    if tipo == "less_than":
        return f"{campo} deve ser menor que {ctx.get('lt')}."
    if tipo == "less_than_equal":
        return f"{campo} deve ser no máximo {ctx.get('le')}."
    if tipo.startswith("int_"):
        return f"{campo} deve ser um número inteiro."
    if tipo.startswith(("date_", "datetime_")):
        return f"{campo}: data inválida."
    return f"{campo}: valor inválido." if campo else "Dados inválidos."


def mensagem_de_validacao(erros: list[dict[str, Any]]) -> str:
    mensagens = list(dict.fromkeys(traduzir_erro(e) for e in erros))
    return " ".join(mensagens) or "Dados inválidos."
