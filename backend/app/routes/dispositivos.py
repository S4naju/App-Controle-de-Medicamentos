"""Dispensador: cadastro, status e acesso compartilhado (RF05 / HU03)."""
from datetime import datetime, timezone

import bcrypt
from fastapi import APIRouter, Depends, HTTPException

from app.config import obter_configuracoes
from app.core.security import Sessao, obter_sessao
from app.database import conexao_confiavel
from app.regras import esta_online, gerar_token_dispositivo
from app.schemas.cuidado import DispositivoCriar, SenhaVinculo, VincularDispositivo

router = APIRouter(prefix="/dispositivos", tags=["Dispensador"])


def _hash(senha: str) -> str:
    return bcrypt.hashpw(senha.encode(), bcrypt.gensalt()).decode()


def _montar(disp: dict, sessao: Sessao, agora: datetime) -> dict:
    contato = datetime.fromisoformat(disp["ultimo_contato"]) if disp.get("ultimo_contato") else None
    vinculos = [v for v in disp.pop("vinculo_dispositivo", []) if v["ativo"]]
    disp["compartimento"] = sorted(disp.get("compartimento", []), key=lambda c: c["numero_compartimento"])
    return {
        **disp,
        "online": esta_online(contato, agora),
        "proprietario": disp["id_usuario"] == sessao.id_usuario,
        "id_paciente": vinculos[0]["id_paciente"] if vinculos else None,
    }


def _dispositivo_acessivel(sessao: Sessao, id_dispositivo: str) -> dict:
    dados = sessao.db.table("dispositivo").select("*").eq("id_dispositivo", id_dispositivo).execute().data
    if not dados:
        raise HTTPException(status_code=404, detail="Dispensador nao encontrado.")
    return dados[0]


def _exigir_proprietario(sessao: Sessao, id_dispositivo: str) -> dict:
    disp = _dispositivo_acessivel(sessao, id_dispositivo)
    if disp["id_usuario"] != sessao.id_usuario:
        raise HTTPException(status_code=403, detail="Somente o proprietario do dispensador pode fazer isso.")
    return disp


@router.get("")
def listar(sessao: Sessao = Depends(obter_sessao)):
    dados = (
        sessao.db.table("dispositivo")
        .select("*, compartimento(*), vinculo_dispositivo(id_paciente, ativo)")
        .order("data_instalacao").execute().data
    )
    agora = datetime.now(timezone.utc)
    return [_montar(d, sessao, agora) for d in dados]


@router.post("", status_code=201)
def cadastrar(dados: DispositivoCriar, sessao: Sessao = Depends(obter_sessao)):
    """Cadastra o dispensador, cria os compartimentos e liga ao paciente.

    A resposta traz o token do ESP32 (grave no firmware). Ele tambem pode ser consultado
    depois pelo proprietario em GET /dispositivos/{id}/token.
    """
    serie = dados.numero_serie.strip()
    if not sessao.db.table("paciente").select("id_paciente").eq("id_paciente", dados.id_paciente).execute().data:
        raise HTTPException(status_code=404, detail="Paciente nao encontrado.")
    with conexao_confiavel() as conn:
        if conn.execute("SELECT 1 FROM public.dispositivo WHERE numero_serie = %s", (serie,)).fetchone():
            raise HTTPException(status_code=409, detail="Este numero de serie ja esta cadastrado. Use 'Vincular dispensador'.")

    disp = sessao.db.table("dispositivo").insert({"id_usuario": sessao.id_usuario, "numero_serie": serie}).execute().data[0]
    sessao.db.table("compartimento").insert([
        {"id_usuario": sessao.id_usuario, "id_dispositivo": disp["id_dispositivo"], "numero_compartimento": n}
        for n in range(1, dados.quantidade_compartimentos + 1)
    ]).execute()
    sessao.db.table("vinculo_dispositivo").insert({
        "id_usuario": sessao.id_usuario, "id_paciente": dados.id_paciente, "id_dispositivo": disp["id_dispositivo"],
    }).execute()

    with conexao_confiavel() as conn:
        conn.execute(
            "INSERT INTO public.credencial_dispositivo (id_dispositivo, senha_vinculo_hash) VALUES (%s, %s)",
            (disp["id_dispositivo"], _hash(dados.senha_vinculo)),
        )

    resultado = listar(sessao)
    criado = next(d for d in resultado if d["id_dispositivo"] == disp["id_dispositivo"])
    criado["token_dispositivo"] = gerar_token_dispositivo(serie, obter_configuracoes().device_token_secret)
    return criado


@router.get("/{id_dispositivo}/token")
def token(id_dispositivo: str, sessao: Sessao = Depends(obter_sessao)):
    disp = _exigir_proprietario(sessao, id_dispositivo)
    return {
        "numero_serie": disp["numero_serie"],
        "token_dispositivo": gerar_token_dispositivo(disp["numero_serie"], obter_configuracoes().device_token_secret),
    }


@router.post("/vincular")
def vincular(dados: VincularDispositivo, sessao: Sessao = Depends(obter_sessao)):
    """RF05: outro cuidador se vincula a um dispensador existente com numero de serie + senha."""
    with conexao_confiavel() as conn:
        linha = conn.execute(
            """SELECT d.id_dispositivo, d.id_usuario, c.senha_vinculo_hash
               FROM public.dispositivo d
               LEFT JOIN public.credencial_dispositivo c ON c.id_dispositivo = d.id_dispositivo
               WHERE d.numero_serie = %s""",
            (dados.numero_serie.strip(),),
        ).fetchone()
        senha_ok = bool(linha and linha["senha_vinculo_hash"]) and bcrypt.checkpw(
            dados.senha_vinculo.encode(), linha["senha_vinculo_hash"].encode()
        )
        if not senha_ok:
            raise HTTPException(status_code=401, detail="Numero de serie ou senha de vinculo invalidos.")
        if str(linha["id_usuario"]) == sessao.id_usuario:
            raise HTTPException(status_code=400, detail="Voce ja e o proprietario deste dispensador.")
        conn.execute(
            """INSERT INTO public.acesso_dispositivo (id_usuario, id_dispositivo, ativo, data_vinculo)
               VALUES (%s, %s, true, now())
               ON CONFLICT (id_usuario, id_dispositivo) DO UPDATE SET ativo = true, data_vinculo = now()""",
            (sessao.id_usuario, linha["id_dispositivo"]),
        )
    return {"mensagem": "Dispensador vinculado com sucesso!", "id_dispositivo": str(linha["id_dispositivo"])}


@router.get("/{id_dispositivo}/acessos")
def listar_acessos(id_dispositivo: str, sessao: Sessao = Depends(obter_sessao)):
    _dispositivo_acessivel(sessao, id_dispositivo)
    with conexao_confiavel() as conn:
        return conn.execute(
            """SELECT a.id_usuario, u.nome, a.ativo, a.data_vinculo
               FROM public.acesso_dispositivo a JOIN public.usuario u ON u.id_usuario = a.id_usuario
               WHERE a.id_dispositivo = %s ORDER BY a.data_vinculo""",
            (id_dispositivo,),
        ).fetchall()


@router.delete("/{id_dispositivo}/acessos/{id_usuario}", status_code=204)
def revogar_acesso(id_dispositivo: str, id_usuario: str, sessao: Sessao = Depends(obter_sessao)):
    _exigir_proprietario(sessao, id_dispositivo)
    with conexao_confiavel() as conn:
        conn.execute(
            "UPDATE public.acesso_dispositivo SET ativo = false WHERE id_dispositivo = %s AND id_usuario = %s",
            (id_dispositivo, id_usuario),
        )


@router.patch("/{id_dispositivo}/senha")
def trocar_senha(id_dispositivo: str, dados: SenhaVinculo, sessao: Sessao = Depends(obter_sessao)):
    _exigir_proprietario(sessao, id_dispositivo)
    nova = dados.senha_vinculo
    with conexao_confiavel() as conn:
        conn.execute(
            """INSERT INTO public.credencial_dispositivo (id_dispositivo, senha_vinculo_hash) VALUES (%s, %s)
               ON CONFLICT (id_dispositivo) DO UPDATE SET senha_vinculo_hash = EXCLUDED.senha_vinculo_hash, atualizada_em = now()""",
            (id_dispositivo, _hash(nova)),
        )
    return {"mensagem": "Senha de vinculo atualizada."}
