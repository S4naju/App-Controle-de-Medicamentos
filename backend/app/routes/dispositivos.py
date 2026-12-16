"""Dispensador: cadastro, status e acesso compartilhado (RF05 / HU03)."""
from datetime import datetime, timezone

import uuid

import bcrypt
from fastapi import APIRouter, Depends, HTTPException

from app.config import obter_configuracoes
from app.core.security import Sessao, obter_sessao
from app.database import conexao_confiavel
from app.regras import esta_online, gerar_token_dispositivo
from app.schemas.cuidado import AlarmeTeste, DispositivoCriar, SenhaVinculo, SimularQueda, VincularDispositivo
from app.schemas.esp32 import EventoDispositivo, TelemetriaEntrada
from app.services import dispositivo_service, hardware_service
from app.services.eventos_service import processar_lote
from app.services.repositorio_postgres import RepositorioPostgres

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


def _criar_paciente(sessao: Sessao, dados: DispositivoCriar) -> str:
    linha = {"id_usuario": sessao.id_usuario, "nome": dados.nome_paciente.strip()}
    if dados.data_nascimento_paciente:
        linha["data_nascimento"] = dados.data_nascimento_paciente.isoformat()
    return sessao.db.table("paciente").insert(linha).execute().data[0]["id_paciente"]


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
    mac = dados.mac_address
    if dados.id_paciente and not (
        sessao.db.table("paciente").select("id_paciente").eq("id_paciente", dados.id_paciente).execute().data
    ):
        raise HTTPException(status_code=404, detail="Paciente nao encontrado.")
    with conexao_confiavel() as conn:
        if conn.execute("SELECT 1 FROM public.dispositivo WHERE mac_address = %s", (mac,)).fetchone():
            raise HTTPException(status_code=409, detail="Este MAC ja esta cadastrado. Use 'Vincular dispensador'.")
        visto = conn.execute(
            "SELECT ultimo_ip FROM public.dispositivo_detectado WHERE mac_address = %s", (mac,)
        ).fetchone()

    # So agora, com o MAC validado, cria o paciente novo (DEF-01 / DT-07).
    id_paciente = dados.id_paciente or _criar_paciente(sessao, dados)
    disp = sessao.db.table("dispositivo").insert({
        "id_usuario": sessao.id_usuario,
        "mac_address": mac,
        "ultimo_ip": visto["ultimo_ip"] if visto else None,
    }).execute().data[0]
    sessao.db.table("compartimento").insert([
        {"id_usuario": sessao.id_usuario, "id_dispositivo": disp["id_dispositivo"], "numero_compartimento": n}
        for n in range(1, dados.quantidade_compartimentos + 1)
    ]).execute()
    sessao.db.table("vinculo_dispositivo").insert({
        "id_usuario": sessao.id_usuario, "id_paciente": id_paciente, "id_dispositivo": disp["id_dispositivo"],
    }).execute()

    with conexao_confiavel() as conn:
        conn.execute(
            "INSERT INTO public.credencial_dispositivo (id_dispositivo, senha_vinculo_hash) VALUES (%s, %s)",
            (disp["id_dispositivo"], _hash(dados.senha_vinculo)),
        )

    resultado = listar(sessao)
    criado = next(d for d in resultado if d["id_dispositivo"] == disp["id_dispositivo"])
    criado["token_dispositivo"] = gerar_token_dispositivo(mac, obter_configuracoes().device_token_secret)
    return criado


@router.get("/{id_dispositivo}/token")
def token(id_dispositivo: str, sessao: Sessao = Depends(obter_sessao)):
    disp = _exigir_proprietario(sessao, id_dispositivo)
    return {
        "mac_address": disp["mac_address"],
        "token_dispositivo": gerar_token_dispositivo(disp["mac_address"], obter_configuracoes().device_token_secret),
    }


@router.post("/vincular")
def vincular(dados: VincularDispositivo, sessao: Sessao = Depends(obter_sessao)):
    """RF05: outro cuidador se vincula a um dispensador existente com o MAC + senha."""
    with conexao_confiavel() as conn:
        linha = conn.execute(
            """SELECT d.id_dispositivo, d.id_usuario, c.senha_vinculo_hash
               FROM public.dispositivo d
               LEFT JOIN public.credencial_dispositivo c ON c.id_dispositivo = d.id_dispositivo
               WHERE d.mac_address = %s""",
            (dados.mac_address,),
        ).fetchone()
        senha_ok = bool(linha and linha["senha_vinculo_hash"]) and bcrypt.checkpw(
            dados.senha_vinculo.encode(), linha["senha_vinculo_hash"].encode()
        )
        if not senha_ok:
            raise HTTPException(status_code=401, detail="MAC ou senha de vinculo invalidos.")
        if str(linha["id_usuario"]) == sessao.id_usuario:
            raise HTTPException(status_code=400, detail="Voce ja e o proprietario deste dispensador.")
        conn.execute(
            """INSERT INTO public.acesso_dispositivo (id_usuario, id_dispositivo, ativo, data_vinculo)
               VALUES (%s, %s, true, now())
               ON CONFLICT (id_usuario, id_dispositivo) DO UPDATE SET ativo = true, data_vinculo = now()""",
            (sessao.id_usuario, linha["id_dispositivo"]),
        )
    return {"mensagem": "Dispensador vinculado com sucesso!", "id_dispositivo": str(linha["id_dispositivo"])}


@router.get("/detectados")
def detectados(sessao: Sessao = Depends(obter_sessao)):
    """ESP32 ligados que se anunciaram nos ultimos minutos e ainda nao foram cadastrados.

    A tela de cadastro mostra esta lista para o cuidador so escolher o aparelho, sem digitar o MAC.
    """
    return dispositivo_service.listar_detectados()


SQL_DISPONIVEIS = """
SELECT d.id_dispositivo, d.mac_address, d.ultimo_ip, d.ultimo_contato, u.nome AS responsavel,
       p.nome AS nome_paciente,
       (SELECT count(*) FROM public.compartimento c WHERE c.id_dispositivo = d.id_dispositivo) AS gavetas
FROM public.dispositivo d
JOIN public.usuario u ON u.id_usuario = d.id_usuario
LEFT JOIN LATERAL (
    SELECT pa.nome FROM public.vinculo_dispositivo v
    JOIN public.paciente pa ON pa.id_paciente = v.id_paciente
    WHERE v.id_dispositivo = d.id_dispositivo AND v.ativo
    ORDER BY v.data_inicio DESC LIMIT 1
) p ON true
WHERE d.id_usuario <> %(eu)s
  AND NOT EXISTS (
      SELECT 1 FROM public.acesso_dispositivo a
      WHERE a.id_dispositivo = d.id_dispositivo AND a.id_usuario = %(eu)s AND a.ativo
  )
ORDER BY p.nome NULLS LAST, d.mac_address
"""


@router.get("/disponiveis")
def disponiveis(sessao: Sessao = Depends(obter_sessao)):
    """Dispensadores cadastrados que o usuario ainda nao acessa, para entrar com um clique."""
    with conexao_confiavel() as conn:
        linhas = conn.execute(SQL_DISPONIVEIS, {"eu": sessao.id_usuario}).fetchall()
    agora = datetime.now(timezone.utc)
    return [{**linha, "online": esta_online(linha["ultimo_contato"], agora)} for linha in linhas]


@router.post("/{id_dispositivo}/entrar")
def entrar(id_dispositivo: str, sessao: Sessao = Depends(obter_sessao)):
    """Da acesso ao dispensador escolhido na lista de disponiveis (sem MAC nem senha)."""
    try:
        uuid.UUID(id_dispositivo)
    except ValueError:
        raise HTTPException(status_code=404, detail="Dispensador nao encontrado.")
    with conexao_confiavel() as conn:
        linha = conn.execute(
            "SELECT id_dispositivo, id_usuario FROM public.dispositivo WHERE id_dispositivo = %s",
            (id_dispositivo,),
        ).fetchone()
        if not linha:
            raise HTTPException(status_code=404, detail="Dispensador nao encontrado.")
        if str(linha["id_usuario"]) != sessao.id_usuario:
            conn.execute(
                """INSERT INTO public.acesso_dispositivo (id_usuario, id_dispositivo, ativo, data_vinculo)
                   VALUES (%s, %s, true, now())
                   ON CONFLICT (id_usuario, id_dispositivo) DO UPDATE SET ativo = true, data_vinculo = now()""",
                (sessao.id_usuario, id_dispositivo),
            )
    return {"mensagem": "Acesso liberado.", "id_dispositivo": str(linha["id_dispositivo"])}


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


# ---------------------------------------------------------------------------
# Hardware ao vivo: sensores da camara, alarme e modo demonstracao
# ---------------------------------------------------------------------------

@router.get("/{id_dispositivo}/hardware")
def hardware(id_dispositivo: str, sessao: Sessao = Depends(obter_sessao)):
    """Telemetria (UV, umidade, temperatura), ultimo alarme e doses aguardando retirada."""
    disp = _dispositivo_acessivel(sessao, id_dispositivo)
    leitura = hardware_service.ler_telemetria(id_dispositivo)
    contato = datetime.fromisoformat(disp["ultimo_contato"]) if disp.get("ultimo_contato") else None
    with conexao_confiavel() as conn:
        aguardando = conn.execute(
            """SELECT d.id_dispensacao, d.status, d.prazo_retirada, c.numero_compartimento, m.nome AS nome_medicamento
               FROM public.dispensacao d
               JOIN public.abastecimento a ON a.id_abastecimento = d.id_abastecimento
               JOIN public.compartimento c ON c.id_compartimento = a.id_compartimento
               JOIN public.medicamento m ON m.id_medicamento = a.id_medicamento
               WHERE c.id_dispositivo = %s AND d.status IN ('LIBERADA', 'ATRASADA')
               ORDER BY d.data_hora_liberacao""",
            (id_dispositivo,),
        ).fetchall()
    return {
        "online": esta_online(contato, datetime.now(timezone.utc)),
        "ultimo_contato": disp.get("ultimo_contato"),
        "telemetria": leitura,
        "situacao": hardware_service.avaliar_telemetria(leitura),
        "limites": {
            "uv_index": hardware_service.UV_LIMITE,
            "umidade": hardware_service.UMIDADE_LIMITE,
            "temperatura": hardware_service.TEMPERATURA_LIMITE,
        },
        "ultimo_alarme": hardware_service.ultimo_alarme(id_dispositivo),
        "aguardando_retirada": aguardando,
    }


@router.post("/{id_dispositivo}/alarme", status_code=202)
def testar_alarme(id_dispositivo: str, dados: AlarmeTeste, sessao: Sessao = Depends(obter_sessao)):
    """Envia ao ESP32 o comando de tocar o buzzer e piscar o LED (entregue na proxima consulta dele)."""
    _dispositivo_acessivel(sessao, id_dispositivo)
    return hardware_service.enfileirar_alarme(id_dispositivo, dados.numero_compartimento, dados.motivo, sessao.nome)


@router.post("/{id_dispositivo}/simular/telemetria")
def simular_telemetria(id_dispositivo: str, dados: TelemetriaEntrada, sessao: Sessao = Depends(obter_sessao)):
    """Modo demonstracao: grava uma leitura como se viesse do ESP32."""
    _dispositivo_acessivel(sessao, id_dispositivo)
    leitura = hardware_service.Leitura(**dados.model_dump(), origem="SIMULACAO")
    return hardware_service.registrar_telemetria(id_dispositivo, leitura)


SQL_DOSE_PARA_SIMULAR = """
SELECT d.id_dispensacao, d.status
FROM public.dispensacao d
JOIN public.tratamento t ON t.id_tratamento = d.id_tratamento AND t.ativo
WHERE t.id_medicamento = %s AND d.status IN ('PROGRAMADA', 'LIBERADA', 'ATRASADA')
ORDER BY (d.status = 'PROGRAMADA'), d.data_hora_programada
LIMIT 1
"""


@router.post("/{id_dispositivo}/simular/queda")
def simular_queda(id_dispositivo: str, dados: SimularQueda, sessao: Sessao = Depends(obter_sessao)):
    """Modo demonstracao: faz o mesmo que o ESP32 faria (libera a dose e o sensor confirma a retirada).

    Usa exatamente o mesmo caminho das rotas /esp32 (procedures do banco), entao o historico,
    o estoque e os alertas ficam iguais aos de um evento real.
    """
    _dispositivo_acessivel(sessao, id_dispositivo)
    abast = (
        sessao.db.table("abastecimento").select("id_abastecimento, compartimento!inner(id_dispositivo)")
        .eq("id_medicamento", dados.id_medicamento).eq("ativo", True)
        .eq("compartimento.id_dispositivo", id_dispositivo).execute().data
    )
    if not abast:
        raise HTTPException(status_code=400, detail="Este medicamento nao esta em nenhuma gaveta deste dispensador.")

    with conexao_confiavel(obter_configuracoes().device_db_role) as conn:
        dose = conn.execute(SQL_DOSE_PARA_SIMULAR, (dados.id_medicamento,)).fetchone()
        if not dose:
            raise HTTPException(status_code=400, detail="Nao ha dose programada para este medicamento.")
        id_disp = str(dose["id_dispensacao"])
        eventos = []
        if dose["status"] == "PROGRAMADA":
            eventos.append(EventoDispositivo(chave_evento=f"SIM-{uuid.uuid4()}", tipo="LIBERACAO", id_dispensacao=id_disp))
        eventos.append(EventoDispositivo(chave_evento=f"SIM-{uuid.uuid4()}", tipo="RETIRADA", id_dispensacao=id_disp))
        resultados = processar_lote(RepositorioPostgres(conn), id_dispositivo, eventos)

    rejeitado = next((r for r in resultados if r.resultado == "REJEITADO"), None)
    final = resultados[-1]
    if rejeitado:
        raise HTTPException(status_code=400, detail=rejeitado.motivo or "Simulacao recusada.")
    if final.status_dispensacao == "FALHA" or (len(resultados) > 1 and resultados[0].status_dispensacao == "FALHA"):
        raise HTTPException(status_code=400, detail="Estoque insuficiente na gaveta. Reabasteca antes de simular.")
    return {"id_dispensacao": id_disp, "resultados": [r.model_dump() for r in resultados]}
