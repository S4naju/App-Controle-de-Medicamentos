from datetime import datetime, timezone

from fastapi import HTTPException

from app.core.security import Sessao
from app.regras import data_limite_armazenamento


def abastecer(sessao: Sessao, id_medicamento: str, id_compartimento: str, quantidade: int) -> dict:
    """Reabastece um compartimento (mesma logica de sp_reabastecer_compartimento, mas sob RLS).

    O lote anterior do compartimento e o lote anterior do medicamento sao desativados, e o novo
    lote ja nasce com data_limite_armazenamento = agora + 7 dias.
    """
    med = sessao.db.table("medicamento").select("id_usuario").eq("id_medicamento", id_medicamento).execute().data
    if not med:
        raise HTTPException(status_code=404, detail="Medicamento nao encontrado.")
    comp = sessao.db.table("compartimento").select("id_usuario, ativo").eq("id_compartimento", id_compartimento).execute().data
    if not comp or not comp[0]["ativo"]:
        raise HTTPException(status_code=404, detail="Compartimento nao encontrado ou inativo.")
    if comp[0]["id_usuario"] != med[0]["id_usuario"]:
        raise HTTPException(status_code=400, detail="O compartimento e o medicamento pertencem a cadastros de donos diferentes.")

    (
        sessao.db.table("abastecimento").update({"ativo": False})
        .eq("ativo", True)
        .or_(f"id_compartimento.eq.{id_compartimento},id_medicamento.eq.{id_medicamento}")
        .execute()
    )
    agora = datetime.now(timezone.utc)
    return sessao.db.table("abastecimento").insert({
        "id_usuario": med[0]["id_usuario"],
        "id_medicamento": id_medicamento,
        "id_compartimento": id_compartimento,
        "quantidade_inicial": quantidade,
        "quantidade_atual": quantidade,
        "data_abastecimento": agora.isoformat(),
        "data_limite_armazenamento": data_limite_armazenamento(agora).isoformat(),
        "ativo": True,
    }).execute().data[0]
