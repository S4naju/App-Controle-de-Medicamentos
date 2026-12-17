from fastapi import APIRouter, Depends, Query
from postgrest.exceptions import APIError

from app.core.security import Sessao, obter_sessao
from app.database import conexao_confiavel
from app.services.alertas_service import varrer_alertas

router = APIRouter(prefix="/alertas", tags=["Alertas"])

SELECT_ALERTA = (
    "*, alerta_visualizacao(visualizado_em), "
    "dispensacao(tratamento(medicamento(id_medicamento, nome, id_paciente))), "
    "abastecimento(medicamento(id_medicamento, nome, id_paciente))"
)


def _montar(a: dict) -> dict:
    med = None
    if a.get("dispensacao"):
        med = ((a["dispensacao"].get("tratamento") or {}).get("medicamento"))
    if not med and a.get("abastecimento"):
        med = a["abastecimento"].get("medicamento")
    vistos = a.pop("alerta_visualizacao", [])
    a.pop("dispensacao", None)
    a.pop("abastecimento", None)
    return {
        **a,
        "visualizado": bool(vistos),
        "visualizado_em": vistos[0]["visualizado_em"] if vistos else None,
        "id_paciente": med["id_paciente"] if med else None,
        "id_medicamento": med["id_medicamento"] if med else None,
        "nome_medicamento": med["nome"] if med else None,
    }


@router.get("")
def listar(
    id_paciente: str | None = Query(default=None),
    apenas_nao_vistos: bool = False,
    limite: int = Query(default=100, ge=1, le=500),
    sessao: Sessao = Depends(obter_sessao),
):
    with conexao_confiavel() as conn:
        varrer_alertas(conn)
    dados = (
        sessao.db.table("alerta").select(SELECT_ALERTA)
        .order("data_hora", desc=True).limit(limite).execute().data
    )
    alertas = [_montar(a) for a in dados]
    if id_paciente:
        # Alertas sem paciente (ex.: dispensador offline) aparecem para todos os pacientes.
        alertas = [a for a in alertas if a["id_paciente"] in (None, id_paciente)]
    if apenas_nao_vistos:
        alertas = [a for a in alertas if not a["visualizado"]]
    return alertas


@router.post("/{id_alerta}/visto", status_code=204)
def marcar_visto(id_alerta: str, sessao: Sessao = Depends(obter_sessao)):
    try:
        sessao.db.table("alerta_visualizacao").insert({"id_alerta": id_alerta, "id_usuario": sessao.id_usuario}).execute()
    except APIError as erro:
        if erro.code != "23505":  # ja estava marcado como visto
            raise
