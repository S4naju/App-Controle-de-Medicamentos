from fastapi import APIRouter, Depends, HTTPException

from app.core.security import Sessao, obter_sessao
from app.schemas.auth import CadastroRequest, LoginRequest, RefreshRequest
from app.services.auth_service import realizar_cadastro, realizar_login, renovar_sessao

router = APIRouter(prefix="/auth", tags=["Autenticacao"])


@router.post("/login")
def login(dados: LoginRequest):
    try:
        return realizar_login(email=dados.email, senha=dados.senha)
    except ValueError as erro:
        raise HTTPException(status_code=401, detail=str(erro))


@router.post("/refresh")
def refresh(dados: RefreshRequest):
    try:
        return renovar_sessao(dados.refresh_token)
    except ValueError as erro:
        raise HTTPException(status_code=401, detail=str(erro))


@router.post("/register", status_code=201)
def cadastrar(dados: CadastroRequest):
    try:
        return realizar_cadastro(dados.nome, dados.email, dados.senha, dados.nome_paciente)
    except ValueError as erro:
        raise HTTPException(status_code=400, detail=str(erro))


@router.get("/me")
def meu_usuario(sessao: Sessao = Depends(obter_sessao)):
    return {"id_usuario": sessao.id_usuario, "nome": sessao.nome, "email": sessao.email, "auth_user_id": sessao.auth_user_id}
