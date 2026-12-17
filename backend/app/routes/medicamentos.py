"""Receitas (RF01): medicamento + tratamento (intervalo, dose) + compartimento."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.security import Sessao, obter_sessao
from app.database import conexao_confiavel
from app.regras import TOLERANCIA_RETIRADA_MINUTOS, situacao_armazenamento
from app.schemas.cuidado import ReceitaAtualizar, ReceitaCriar
from app.services.abastecimento_service import abastecer

router = APIRouter(prefix="/medicamentos", tags=["Medicamentos"])

SELECT_RECEITA = (
    "*, tratamento(*), "
    "abastecimento(*, compartimento(numero_compartimento, id_dispositivo))"
)


def _data(valor: str | None) -> datetime | None:
    return datetime.fromisoformat(valor) if valor else None


def _montar(med: dict, agora: datetime) -> dict | None:
    tratamento = next((t for t in med.pop("tratamento", []) if t["ativo"]), None)
    if tratamento is None:
        return None  # receita excluida: fica so no historico
    abast = next((a for a in med.pop("abastecimento", []) if a["ativo"]), None)
    if abast:
        comp = abast.pop("compartimento", None) or {}
        abast["numero_compartimento"] = comp.get("numero_compartimento")
        abast["id_dispositivo"] = comp.get("id_dispositivo")
        abast.update(situacao_armazenamento(_data(abast["data_limite_armazenamento"]), agora))
    return {**med, "tratamento": tratamento, "abastecimento": abast}


@router.get("")
def listar(id_paciente: str | None = Query(default=None), sessao: Sessao = Depends(obter_sessao)):
    consulta = sessao.db.table("medicamento").select(SELECT_RECEITA).order("nome")
    if id_paciente:
        consulta = consulta.eq("id_paciente", id_paciente)
    agora = datetime.now(timezone.utc)
    return [r for r in (_montar(m, agora) for m in consulta.execute().data) if r]


@router.get("/{id_medicamento}")
def obter(id_medicamento: str, sessao: Sessao = Depends(obter_sessao)):
    dados = sessao.db.table("medicamento").select(SELECT_RECEITA).eq("id_medicamento", id_medicamento).execute().data
    receita = _montar(dados[0], datetime.now(timezone.utc)) if dados else None
    if not receita:
        raise HTTPException(status_code=404, detail="Medicamento nao encontrado.")
    return receita


def _criar_proxima_gaveta(id_dispositivo: str, dono: str) -> str:
    """Cria a gaveta seguinte (maior numero + 1) do dispensador e devolve o id dela."""
    with conexao_confiavel() as conn:
        conn.execute("SELECT 1 FROM public.dispositivo WHERE id_dispositivo = %s FOR UPDATE", (id_dispositivo,))
        nova = conn.execute(
            """INSERT INTO public.compartimento (id_usuario, id_dispositivo, numero_compartimento, ativo)
               SELECT %s, %s, COALESCE(MAX(numero_compartimento), 0) + 1, true
                 FROM public.compartimento WHERE id_dispositivo = %s
               RETURNING id_compartimento""",
            (dono, id_dispositivo, id_dispositivo),
        ).fetchone()
    return str(nova["id_compartimento"])


@router.post("", status_code=201)
def criar(dados: ReceitaCriar, sessao: Sessao = Depends(obter_sessao)):
    paciente = sessao.db.table("paciente").select("id_usuario").eq("id_paciente", dados.id_paciente).execute().data
    if not paciente:
        raise HTTPException(status_code=404, detail="Paciente nao encontrado.")
    dono = paciente[0]["id_usuario"]
    if dados.id_compartimento and dados.nova_gaveta_dispositivo:
        raise HTTPException(status_code=400, detail="Escolha uma gaveta existente ou uma nova, nao as duas.")
    quer_gaveta = bool(dados.id_compartimento or dados.nova_gaveta_dispositivo)
    if quer_gaveta != (dados.quantidade_abastecida is not None):
        raise HTTPException(status_code=400, detail="Informe compartimento e quantidade juntos.")
    if dados.nova_gaveta_dispositivo:
        # Sob RLS: so enxerga o dispensador quem tem acesso a ele.
        disp = (
            sessao.db.table("dispositivo").select("id_dispositivo, id_usuario")
            .eq("id_dispositivo", dados.nova_gaveta_dispositivo).execute().data
        )
        if not disp:
            raise HTTPException(status_code=404, detail="Dispensador nao encontrado.")
        if disp[0]["id_usuario"] != dono:
            raise HTTPException(status_code=400, detail="O dispensador e o paciente pertencem a cadastros de donos diferentes.")

    med = sessao.db.table("medicamento").insert({
        "id_usuario": dono,
        "id_paciente": dados.id_paciente,
        "nome": dados.nome.strip(),
        "dosagem": dados.dosagem,
        "instrucoes_armazenamento": dados.instrucoes_armazenamento,
    }).execute().data[0]

    primeira = dados.primeira_dose_em
    if primeira.tzinfo is None:
        raise HTTPException(status_code=400, detail="primeira_dose_em precisa do fuso horario (ex.: 2026-12-14T08:00:00-03:00).")
    trat = sessao.db.table("tratamento").insert({
        "id_usuario": dono,
        "id_medicamento": med["id_medicamento"],
        "intervalo_minutos": dados.intervalo_minutos,
        "quantidade_dose": dados.quantidade_dose,
        "tolerancia_retirada_minutos": TOLERANCIA_RETIRADA_MINUTOS,
        "data_inicio": primeira.isoformat(),
        "data_fim": dados.data_fim.isoformat() if dados.data_fim else None,
        "proxima_dose_em": primeira.isoformat(),
    }).execute().data[0]

    # O app so le o historico de dispensacao (RLS); o primeiro agendamento e criado pelo backend.
    with conexao_confiavel() as conn:
        conn.execute(
            """INSERT INTO public.dispensacao (id_usuario, id_tratamento, data_hora_programada, status)
               VALUES (%s, %s, %s, 'PROGRAMADA')""",
            (dono, trat["id_tratamento"], primeira),
        )

    id_compartimento = dados.id_compartimento
    if dados.nova_gaveta_dispositivo:
        id_compartimento = _criar_proxima_gaveta(dados.nova_gaveta_dispositivo, dono)
    if id_compartimento:
        abastecer(sessao, med["id_medicamento"], id_compartimento, dados.quantidade_abastecida)

    return obter(med["id_medicamento"], sessao)


@router.patch("/{id_medicamento}")
def atualizar(id_medicamento: str, dados: ReceitaAtualizar, sessao: Sessao = Depends(obter_sessao)):
    mudancas = dados.model_dump(exclude_unset=True)
    campos_med = {k: v for k, v in mudancas.items() if k in {"nome", "dosagem", "instrucoes_armazenamento"}}
    campos_trat = {k: v for k, v in mudancas.items() if k in {"intervalo_minutos", "quantidade_dose"}}
    if campos_med:
        sessao.db.table("medicamento").update(campos_med).eq("id_medicamento", id_medicamento).execute()
    if campos_trat:
        sessao.db.table("tratamento").update(campos_trat).eq("id_medicamento", id_medicamento).eq("ativo", True).execute()
    return obter(id_medicamento, sessao)


@router.delete("/{id_medicamento}", status_code=204)
def excluir(id_medicamento: str, sessao: Sessao = Depends(obter_sessao)):
    """Exclusao logica: encerra o tratamento e cancela as doses futuras. O historico e preservado (RN03)."""
    trats = (
        sessao.db.table("tratamento").select("id_tratamento, data_inicio")
        .eq("id_medicamento", id_medicamento).eq("ativo", True).execute().data
    )
    if not trats:
        raise HTTPException(status_code=404, detail="Medicamento nao encontrado.")
    agora = datetime.now(timezone.utc)
    for t in trats:
        fim = max(agora, datetime.fromisoformat(t["data_inicio"]))
        sessao.db.table("tratamento").update({
            "ativo": False, "estado_contagem": "FINALIZADO", "data_fim": fim.isoformat(),
        }).eq("id_tratamento", t["id_tratamento"]).execute()
    sessao.db.table("abastecimento").update({"ativo": False}).eq("id_medicamento", id_medicamento).eq("ativo", True).execute()

    with conexao_confiavel() as conn:
        conn.execute(
            "UPDATE public.dispensacao SET status = 'CANCELADA' WHERE status = 'PROGRAMADA' AND id_tratamento = ANY(%s::uuid[])",
            ([t["id_tratamento"] for t in trats],),
        )
