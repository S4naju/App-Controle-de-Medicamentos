from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client

from app.config import obter_configuracoes
from app.database import cliente_supabase, conexao_confiavel
from app.regras import token_dispositivo_valido

bearer = HTTPBearer()


@dataclass
class Sessao:
    """Usuario logado + cliente Supabase que age em nome dele (RLS ativa)."""
    token: str
    auth_user_id: str
    email: str | None
    id_usuario: str
    nome: str
    db: Client


def obter_sessao(credenciais: HTTPAuthorizationCredentials = Depends(bearer)) -> Sessao:
    token = credenciais.credentials
    try:
        resposta = cliente_supabase().auth.get_user(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Token invalido ou expirado.")
    if not resposta or not resposta.user:
        raise HTTPException(status_code=401, detail="Usuario nao autenticado.")

    db = cliente_supabase(token)
    perfil = (
        db.table("usuario").select("id_usuario, nome")
        .eq("auth_user_id", resposta.user.id).limit(1).execute()
    )
    if not perfil.data:
        raise HTTPException(status_code=403, detail="Cadastro do usuario incompleto. Refaca o cadastro.")

    return Sessao(
        token=token,
        auth_user_id=resposta.user.id,
        email=resposta.user.email,
        id_usuario=perfil.data[0]["id_usuario"],
        nome=perfil.data[0]["nome"],
        db=db,
    )


# Mantido para compatibilidade com o codigo anterior.
obter_usuario_atual = obter_sessao


@dataclass
class DispositivoAutenticado:
    id_dispositivo: str
    numero_serie: str
    id_usuario: str


def buscar_dispositivo_por_serie(numero_serie: str) -> dict | None:
    with conexao_confiavel() as conn:
        return conn.execute(
            "SELECT id_dispositivo, numero_serie, id_usuario FROM public.dispositivo WHERE numero_serie = %s",
            (numero_serie,),
        ).fetchone()


def obter_dispositivo(
    x_device_serial: str = Header(..., description="Numero de serie do dispensador"),
    x_device_token: str = Header(..., description="Token do dispensador (mostrado no app ao cadastrar)"),
) -> DispositivoAutenticado:
    cfg = obter_configuracoes()
    if not token_dispositivo_valido(x_device_serial, x_device_token, cfg.device_token_secret):
        raise HTTPException(status_code=401, detail="Dispositivo nao autenticado.")
    linha = buscar_dispositivo_por_serie(x_device_serial.strip())
    if not linha:
        raise HTTPException(status_code=401, detail="Dispositivo nao cadastrado.")
    return DispositivoAutenticado(
        id_dispositivo=str(linha["id_dispositivo"]),
        numero_serie=linha["numero_serie"],
        id_usuario=str(linha["id_usuario"]),
    )
