from fastapi import APIRouter, Depends, HTTPException

from app.core.security import Sessao, obter_sessao
from app.schemas.cuidado import PacienteAtualizar, PacienteCriar

router = APIRouter(prefix="/pacientes", tags=["Pacientes"])


@router.get("")
def listar(sessao: Sessao = Depends(obter_sessao)):
    # RLS devolve os pacientes do usuario e os dos dispensadores compartilhados com ele.
    return sessao.db.table("paciente").select("*").order("data_cadastro").execute().data


@router.post("", status_code=201)
def criar(dados: PacienteCriar, sessao: Sessao = Depends(obter_sessao)):
    linha = {"id_usuario": sessao.id_usuario, **dados.model_dump(mode="json", exclude_none=True)}
    return sessao.db.table("paciente").insert(linha).execute().data[0]


@router.patch("/{id_paciente}")
def atualizar(id_paciente: str, dados: PacienteAtualizar, sessao: Sessao = Depends(obter_sessao)):
    mudancas = dados.model_dump(mode="json", exclude_unset=True)
    if not mudancas:
        raise HTTPException(status_code=400, detail="Nada para atualizar.")
    resp = sessao.db.table("paciente").update(mudancas).eq("id_paciente", id_paciente).execute()
    if not resp.data:
        raise HTTPException(status_code=404, detail="Paciente nao encontrado.")
    return resp.data[0]
