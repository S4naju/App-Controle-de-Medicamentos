"""Acesso ao banco.

Dois caminhos, de proposito:
- cliente_supabase(token): chave anon + token do usuario. Tudo que o app faz em nome
  do cuidador passa por aqui, entao as politicas RLS do banco continuam valendo.
- conexao_confiavel(): conexao direta ao Postgres (DATABASE_URL). Usada apenas pelo
  "backend confiavel" previsto em Politicas_Seguranca.sql: rotas do ESP32 (que chamam as
  procedures), senha de vinculo, acessos compartilhados e geracao de alertas.
"""
from contextlib import contextmanager
from typing import Iterator

import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from supabase import Client, create_client

from app.config import obter_configuracoes


def cliente_supabase(token: str | None = None) -> Client:
    cfg = obter_configuracoes()
    cliente = create_client(cfg.supabase_url, cfg.supabase_key)
    if token:
        cliente.postgrest.auth(token)
    return cliente


@contextmanager
def conexao_confiavel(papel: str | None = None) -> Iterator[psycopg.Connection]:
    """Abre uma transacao no Postgres. Faz commit ao sair sem erro, rollback em caso de erro.

    Se `papel` for informado, a transacao roda com SET LOCAL ROLE (ex.: caresync_dispositivo).
    """
    cfg = obter_configuracoes()
    # prepare_threshold=None: compativel com o pooler do Supabase (pgbouncer).
    with psycopg.connect(cfg.database_url, row_factory=dict_row, prepare_threshold=None) as conn:
        if papel:
            conn.execute(sql.SQL("SET LOCAL ROLE {}").format(sql.Identifier(papel)))
        yield conn
