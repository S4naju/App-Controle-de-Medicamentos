"""Geracao de alertas sob demanda (decisao do projeto: sem job agendado no banco).

Roda quando o app consulta alertas/painel e quando o ESP32 consulta as doses.
Cada passo e idempotente: rodar varias vezes nao duplica alertas.
"""
import psycopg

from app.regras import LIMITE_OFFLINE

# RF07: dose liberada e nao retirada dentro da tolerancia -> ATRASADA + alerta critico.
SQL_ATRASOS = """
WITH atrasadas AS (
  UPDATE public.dispensacao SET status = 'ATRASADA'
  WHERE status = 'LIBERADA' AND prazo_retirada < now()
  RETURNING id_dispensacao, id_usuario, id_abastecimento, id_tratamento
)
INSERT INTO public.alerta (id_usuario, id_dispensacao, id_abastecimento, tipo, mensagem)
SELECT a.id_usuario, a.id_dispensacao, a.id_abastecimento, 'ATRASO_RETIRADA',
       'Dose de ' || m.nome || ' liberada e nao retirada em ' || t.tolerancia_retirada_minutos || ' minutos.'
FROM atrasadas a
JOIN public.tratamento t ON t.id_tratamento = a.id_tratamento
JOIN public.medicamento m ON m.id_medicamento = t.id_medicamento
"""

# Prazo de armazenamento (7 dias): um aviso quando falta 1 dia e outro quando vence.
SQL_PRAZO_AVISO = """
INSERT INTO public.alerta (id_usuario, id_abastecimento, tipo, mensagem)
SELECT a.id_usuario, a.id_abastecimento, 'PRAZO_ARMAZENAMENTO',
       'Aviso: ' || m.nome || ' vence o prazo de armazenamento fora do blister em menos de 1 dia.'
FROM public.abastecimento a
JOIN public.medicamento m ON m.id_medicamento = a.id_medicamento
WHERE a.ativo AND a.data_limite_armazenamento IS NOT NULL
  AND a.data_limite_armazenamento > now()
  AND a.data_limite_armazenamento <= now() + interval '1 day'
  AND NOT EXISTS (SELECT 1 FROM public.alerta al
                  WHERE al.id_abastecimento = a.id_abastecimento AND al.tipo = 'PRAZO_ARMAZENAMENTO')
"""

SQL_PRAZO_VENCIDO = """
INSERT INTO public.alerta (id_usuario, id_abastecimento, tipo, mensagem)
SELECT a.id_usuario, a.id_abastecimento, 'PRAZO_ARMAZENAMENTO',
       'Vencido: ' || m.nome || ' passou do prazo de armazenamento. Troque o conteudo do compartimento.'
FROM public.abastecimento a
JOIN public.medicamento m ON m.id_medicamento = a.id_medicamento
WHERE a.ativo AND a.data_limite_armazenamento IS NOT NULL
  AND a.data_limite_armazenamento <= now()
  AND NOT EXISTS (SELECT 1 FROM public.alerta al
                  WHERE al.id_abastecimento = a.id_abastecimento AND al.tipo = 'PRAZO_ARMAZENAMENTO'
                    AND al.mensagem LIKE 'Vencido:%%')
"""

SQL_OFFLINE = """
WITH caidos AS (
  UPDATE public.dispositivo SET status_conexao = 'OFFLINE'
  WHERE status_conexao = 'ONLINE' AND (ultimo_contato IS NULL OR ultimo_contato < now() - %(limite)s)
  RETURNING id_usuario, numero_serie
)
INSERT INTO public.alerta (id_usuario, tipo, mensagem)
SELECT id_usuario, 'DISPOSITIVO_OFFLINE', 'O dispensador ' || numero_serie || ' esta sem conexao.'
FROM caidos
"""


def varrer_alertas(conn: psycopg.Connection) -> None:
    conn.execute(SQL_ATRASOS)
    conn.execute(SQL_PRAZO_AVISO)
    conn.execute(SQL_PRAZO_VENCIDO)
    conn.execute(SQL_OFFLINE, {"limite": LIMITE_OFFLINE})
