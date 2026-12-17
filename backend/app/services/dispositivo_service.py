"""Regras do dispensador (ESP32) usadas pelos dois canais: HTTP (routes/esp32.py) e MQTT (mqtt_bridge.py).

Assim o comportamento e o mesmo nao importa por onde a mensagem chega.
"""
from datetime import datetime, timezone

from app.config import obter_configuracoes
from app.database import conexao_confiavel
from app.schemas.esp32 import EventoDispositivo, ResultadoEvento, TelemetriaEntrada
from app.services import hardware_service
from app.services.alertas_service import varrer_alertas
from app.services.eventos_service import processar_lote
from app.services.repositorio_postgres import RepositorioPostgres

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


def registrar_contato(id_dispositivo: str) -> None:
    with conexao_confiavel(obter_configuracoes().device_db_role) as conn:
        _registrar_contato(conn, id_dispositivo)


def consultar_doses(id_dispositivo: str, janela_minutos: int = 60) -> dict:
    """Doses a liberar. `liberar_agora=true` quando o horario ja chegou (RF02/RF04)."""
    with conexao_confiavel() as conn:
        varrer_alertas(conn)
    with conexao_confiavel(obter_configuracoes().device_db_role) as conn:
        _registrar_contato(conn, id_dispositivo)
        pendentes = conn.execute(SQL_DOSES, {"disp": id_dispositivo, "janela": janela_minutos}).fetchall()
        aguardando = conn.execute(SQL_AGUARDANDO, {"disp": id_dispositivo}).fetchall()
    agora = datetime.now(timezone.utc)
    return {
        "agora": agora,
        "doses": [{**d, "liberar_agora": d["data_hora_programada"] <= agora} for d in pendentes],
        "aguardando_retirada": aguardando,
        # Comandos do app (ex.: TESTAR_ALARME). Cada um e entregue uma unica vez.
        "comandos": hardware_service.retirar_comandos(id_dispositivo),
    }


def receber_eventos(id_dispositivo: str, eventos: list[EventoDispositivo]) -> list[ResultadoEvento]:
    """LIBERACAO, RETIRADA, FALHA_DISPENSACAO e FALHA_SENSOR. Idempotente por chave_evento (HU05)."""
    with conexao_confiavel(obter_configuracoes().device_db_role) as conn:
        _registrar_contato(conn, id_dispositivo)
        return processar_lote(RepositorioPostgres(conn), id_dispositivo, eventos)


def receber_telemetria(id_dispositivo: str, dados: TelemetriaEntrada) -> dict:
    """Leituras dos sensores da camara: indice UV, umidade e temperatura."""
    registrar_contato(id_dispositivo)
    leitura = hardware_service.Leitura(**dados.model_dump(), origem="ESP32")
    return hardware_service.registrar_telemetria(id_dispositivo, leitura)


# ---------------------------------------------------------------------------
# Anuncio: o ESP32 avisa "estou ligado, meu MAC e tal" assim que conecta.
# Serve para o app mostrar os aparelhos novos na hora do cadastro e para guardar
# o ultimo IP visto (so informativo; quem identifica o aparelho e o MAC).
# ---------------------------------------------------------------------------

SQL_ANUNCIO = """
INSERT INTO public.dispositivo_detectado (mac_address, ultimo_ip, visto_em)
VALUES (%(mac)s, %(ip)s, now())
ON CONFLICT (mac_address) DO UPDATE SET ultimo_ip = EXCLUDED.ultimo_ip, visto_em = now()
"""

SQL_DETECTADOS = """
SELECT dd.mac_address, dd.ultimo_ip, dd.visto_em
FROM public.dispositivo_detectado dd
WHERE dd.visto_em >= now() - make_interval(mins => %(minutos)s)
  AND NOT EXISTS (SELECT 1 FROM public.dispositivo d WHERE d.mac_address = dd.mac_address)
ORDER BY dd.visto_em DESC
"""

# Aparelho nao cadastrado aparece na lista por este tempo depois do ultimo anuncio.
MINUTOS_DETECTADO = 10


def registrar_anuncio(mac_address: str, ip: str | None) -> dict:
    """Guarda o anuncio. Se o MAC ja estiver cadastrado, atualiza o ultimo IP e o contato."""
    with conexao_confiavel() as conn:
        conn.execute("DELETE FROM public.dispositivo_detectado WHERE visto_em < now() - interval '1 day'")
        conn.execute(SQL_ANUNCIO, {"mac": mac_address, "ip": ip})
        linha = conn.execute(
            """UPDATE public.dispositivo
               SET ultimo_ip = %(ip)s, status_conexao = 'ONLINE', ultimo_contato = now()
               WHERE mac_address = %(mac)s
               RETURNING id_dispositivo""",
            {"mac": mac_address, "ip": ip},
        ).fetchone()
    return {"mac_address": mac_address, "cadastrado": linha is not None}


def listar_detectados(minutos: int = MINUTOS_DETECTADO) -> list[dict]:
    """Aparelhos que se anunciaram nos ultimos minutos e ainda nao foram cadastrados."""
    with conexao_confiavel() as conn:
        return conn.execute(SQL_DETECTADOS, {"minutos": minutos}).fetchall()
