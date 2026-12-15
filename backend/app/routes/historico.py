"""Historico de dispensacoes (HU04 / RN03). Somente leitura, sob RLS."""
from fastapi import APIRouter, Depends, Query

from app.core.security import Sessao, obter_sessao

router = APIRouter(prefix="/historico", tags=["Historico"])


@router.get("")
def listar(
    id_paciente: str | None = Query(default=None),
    limite: int = Query(default=100, ge=1, le=500),
    sessao: Sessao = Depends(obter_sessao),
):
    consulta = (
        sessao.db.table("dispensacao")
        .select("*, tratamento!inner(id_medicamento, quantidade_dose, medicamento!inner(nome, dosagem, id_paciente))")
        .order("data_hora_programada", desc=True)
        .limit(limite)
    )
    if id_paciente:
        consulta = consulta.eq("tratamento.medicamento.id_paciente", id_paciente)
    registros = []
    for d in consulta.execute().data:
        trat = d.pop("tratamento")
        med = trat["medicamento"]
        registros.append({
            **d,
            "id_medicamento": trat["id_medicamento"],
            "nome_medicamento": med["nome"],
            "dosagem": med["dosagem"],
            "id_paciente": med["id_paciente"],
        })
    return registros
