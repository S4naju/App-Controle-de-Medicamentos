"""Implementacao do RepositorioEventos usando as procedures do banco (Regras_Negocio.sql)."""
import psycopg

from app.services.eventos_service import ErroRegra

# Liga uma dispensacao ao dispositivo: o medicamento dela esta abastecido em um compartimento dele.
SQL_DISPENSACAO_DO_DISPOSITIVO = """
SELECT d.id_dispensacao, d.status, d.chave_evento_dispositivo, d.id_usuario,
       d.id_abastecimento, m.nome AS nome_medicamento
FROM public.dispensacao d
JOIN public.tratamento t ON t.id_tratamento = d.id_tratamento
JOIN public.medicamento m ON m.id_medicamento = t.id_medicamento
WHERE d.id_dispensacao = %(id)s
  AND EXISTS (
    SELECT 1 FROM public.abastecimento a
    JOIN public.compartimento c ON c.id_compartimento = a.id_compartimento
    WHERE a.id_medicamento = t.id_medicamento
      AND c.id_dispositivo = %(disp)s
      AND (a.ativo OR a.id_abastecimento = d.id_abastecimento)
  )
"""


class RepositorioPostgres:
    def __init__(self, conn: psycopg.Connection):
        self.conn = conn

    def executar_isolado(self, funcao) -> None:
        try:
            with self.conn.transaction():
                funcao()
        except (psycopg.errors.RaiseException, psycopg.errors.IntegrityError, psycopg.errors.CheckViolation) as erro:
            raise ErroRegra(getattr(erro.diag, "message_primary", None) or str(erro)) from erro

    def buscar_dispensacao(self, id_dispensacao: str, id_dispositivo: str) -> dict | None:
        try:
            with self.conn.transaction():
                return self.conn.execute(SQL_DISPENSACAO_DO_DISPOSITIVO, {"id": id_dispensacao, "disp": id_dispositivo}).fetchone()
        except psycopg.errors.InvalidTextRepresentation:
            return None  # id que nao e uuid

    def registrar_liberacao(self, id_dispensacao: str, chave_evento: str) -> None:
        self.conn.execute("CALL public.sp_registrar_dispensacao(%s, %s)", (id_dispensacao, chave_evento))

    def confirmar_retirada(self, id_dispensacao: str) -> None:
        self.conn.execute("CALL public.sp_confirmar_retirada_sensor(%s)", (id_dispensacao,))

    def registrar_falha_dispensacao(self, dispensacao: dict, chave_evento: str, detalhe: str | None) -> None:
        self.conn.execute(
            """UPDATE public.dispensacao
               SET status = 'FALHA', chave_evento_dispositivo = %s, quantidade_liberada = 0
               WHERE id_dispensacao = %s""",
            (chave_evento, dispensacao["id_dispensacao"]),
        )
        self.conn.execute(
            """INSERT INTO public.alerta (id_usuario, id_dispensacao, id_abastecimento, tipo, mensagem)
               VALUES (%s, %s, %s, 'FALHA_DISPENSACAO', %s)""",
            (
                dispensacao["id_usuario"], dispensacao["id_dispensacao"], dispensacao["id_abastecimento"],
                f"O dispensador nao conseguiu liberar {dispensacao['nome_medicamento']}."
                + (f" Detalhe: {detalhe}" if detalhe else ""),
            ),
        )

    def registrar_falha_sensor(self, id_dispositivo: str, dispensacao: dict | None, detalhe: str | None) -> None:
        dono = self.conn.execute(
            "SELECT id_usuario FROM public.dispositivo WHERE id_dispositivo = %s", (id_dispositivo,)
        ).fetchone()
        self.conn.execute(
            """INSERT INTO public.alerta (id_usuario, id_dispensacao, id_abastecimento, tipo, mensagem)
               VALUES (%s, %s, %s, 'FALHA_SENSOR', %s)""",
            (
                dispensacao["id_usuario"] if dispensacao else dono["id_usuario"],
                dispensacao["id_dispensacao"] if dispensacao else None,
                dispensacao["id_abastecimento"] if dispensacao else None,
                "Falha no sensor de retirada (presenca IR) do dispensador." + (f" Detalhe: {detalhe}" if detalhe else ""),
            ),
        )
