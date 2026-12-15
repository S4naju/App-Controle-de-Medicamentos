"""Contrato HTTP com o dispensador (ESP32). Ver docs/contrato-esp32.md.

Autenticacao: cabecalhos X-Device-Serial e X-Device-Token.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query

from app.config import obter_configuracoes
from app.core.security import DispositivoAutenticado, obter_dispositivo
from app.database import conexao_confiavel
from app.schemas.esp32 import LoteEventos, ResultadoEvento, TelemetriaEntrada
from app.services import hardware_service
from app.services.alertas_service import varrer_alertas
from app.services.eventos_service import processar_lote
from app.services.repositorio_postgres import RepositorioPostgres

router = APIRouter(prefix="/esp32", tags=["ESP32"])

SQL_DOSES = """
SELECT d.id_dispensacao, d.data_hora_programada, t.quantidade_dose,
       c.numero_compartimento, m.nome AS nome_medicamento, m.dosagem
FROM public.dispensacao d
JOIN public.tratamento t ON t.id_tratamento = d.id_tratamento AND t.ativo
JOIN public.medicamento m ON m.id_medicamento = t.id_medicamento
JOIN public.abastecimento a ON a.id_medicamento = m.id_medicamento AND a.ativo
JOIN public.compartimento c ON c.id_compartimento = a.id_compartimento AND c.ativo
WHERE c.id_dispositivo = %(disp)s
  AND d.status = 'PROGRAMADA'
  AND d.data_hora_programada <= now() + make_interval(mins => %(janela)s)
ORDER BY d.data_hora_programada
"""

SQL_AGUARDANDO = """
SELECT d.id_dispensacao, d.status, d.prazo_retirada, c.numero_compartimento
FROM public.dispensacao d
JOIN public.abastecimento a ON a.id_abastecimento = d.id_abastecimento
JOIN public.compartimento c ON c.id_compartimento = a.id_compartimento
WHERE c.id_dispositivo = %(disp)s AND d.status IN ('LIBERADA', 'ATRASADA')
ORDER BY d.data_hora_liberacao
"""


def _registrar_contato(conn, id_dispositivo: str) -> None:
    conn.execute(
        "UPDATE public.dispositivo SET status_conexao = 'ONLINE', ultimo_contato = now() WHERE id_dispositivo = %s",
        (id_dispositivo,),
    )


@router.post("/heartbeat")
def heartbeat(disp: DispositivoAutenticado = Depends(obter_dispositivo)):
    with conexao_confiavel(obter_configuracoes().device_db_role) as conn:
        _registrar_contato(conn, disp.id_dispositivo)
    return {"ok": True, "agora": datetime.now(timezone.utc)}


@router.get("/doses")
def doses(
    janela_minutos: int = Query(default=60, ge=0, le=24 * 60, description="Tambem devolve doses que vencem nesta janela"),
    disp: DispositivoAutenticado = Depends(obter_dispositivo),
):
    """Doses a liberar. `liberar_agora=true` quando o horario ja chegou (RF02/RF04)."""
    with conexao_confiavel() as conn:
        varrer_alertas(conn)
    with conexao_confiavel(obter_configuracoes().device_db_role) as conn:
        _registrar_contato(conn, disp.id_dispositivo)
        pendentes = conn.execute(SQL_DOSES, {"disp": disp.id_dispositivo, "janela": janela_minutos}).fetchall()
        aguardando = conn.execute(SQL_AGUARDANDO, {"disp": disp.id_dispositivo}).fetchall()
    agora = datetime.now(timezone.utc)
    return {
        "agora": agora,
        "doses": [{**d, "liberar_agora": d["data_hora_programada"] <= agora} for d in pendentes],
        "aguardando_retirada": aguardando,
        # Comandos do app (ex.: TESTAR_ALARME). Cada um e entregue uma unica vez.
        "comandos": hardware_service.retirar_comandos(disp.id_dispositivo),
    }


@router.post("/telemetria")
def telemetria(dados: TelemetriaEntrada, disp: DispositivoAutenticado = Depends(obter_dispositivo)):
    """Leituras dos sensores da camara: indice UV, umidade e temperatura."""
    with conexao_confiavel(obter_configuracoes().device_db_role) as conn:
        _registrar_contato(conn, disp.id_dispositivo)
    leitura = hardware_service.Leitura(**dados.model_dump(), origem="ESP32")
    return hardware_service.registrar_telemetria(disp.id_dispositivo, leitura)


@router.post("/eventos", response_model=list[ResultadoEvento])
def eventos(lote: LoteEventos, disp: DispositivoAutenticado = Depends(obter_dispositivo)):
    """Recebe LIBERACAO, RETIRADA, FALHA_DISPENSACAO e FALHA_SENSOR. Idempotente por chave_evento (HU05)."""
    with conexao_confiavel(obter_configuracoes().device_db_role) as conn:
        _registrar_contato(conn, disp.id_dispositivo)
        return processar_lote(RepositorioPostgres(conn), disp.id_dispositivo, lote.eventos)
