"""Care Sync - APD4: sincroniza a base relacional (PostgreSQL/Supabase) com o MongoDB.

Le as tabelas da APD1 e monta os documentos das colecoes `prontuarios` e `dispensacoes`
(Abordagem 1: mapeamento de tabelas relacionadas 1:N e N:N para documentos aninhados).
Cada documento usa como _id o mesmo UUID da linha de origem, entao rodar de novo
atualiza em vez de duplicar (upsert).

Uso:
    pip install -r database/nosql/requirements.txt
    export DATABASE_URL="postgresql://..."        # mesma variavel do backend (Supabase)
    export MONGODB_URI="mongodb+srv://..."        # Atlas, ou mongodb://127.0.0.1:27017
    python database/nosql/sincronizar_postgres_mongo.py

Nenhuma credencial fica no codigo: as duas URIs vem de variaveis de ambiente.
Rode antes o 01_criacao_colecoes.js para criar as colecoes com validacao e indices.
"""
from __future__ import annotations

import os
import sys
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone

import psycopg
from psycopg.rows import dict_row
from pymongo import MongoClient, ReplaceOne

NOME_BANCO = os.getenv("MONGODB_DB", "caresync")
PRAZO_ARMAZENAMENTO = timedelta(days=7)  # regra do projeto


def _data(valor):
    """BSON nao tem tipo so-data: converte date -> datetime UTC a meia-noite."""
    if isinstance(valor, datetime) or valor is None:
        return valor
    if isinstance(valor, date):
        return datetime.combine(valor, time.min, tzinfo=timezone.utc)
    return valor


def _txt(valor):
    return None if valor is None else str(valor)


def ler_relacional(conexao) -> dict[str, list[dict]]:
    consultas = {
        "pacientes": """
            SELECT p.id_paciente, p.nome, p.data_nascimento, p.data_cadastro,
                   u.id_usuario, u.nome AS nome_usuario
              FROM public.paciente p JOIN public.usuario u USING (id_usuario)""",
        "vinculos": """
            SELECT v.id_paciente, v.data_inicio, d.id_dispositivo, d.mac_address,
                   d.status_conexao, d.ultimo_contato
              FROM public.vinculo_dispositivo v JOIN public.dispositivo d USING (id_dispositivo)
             WHERE v.ativo""",
        "medicamentos": "SELECT * FROM public.medicamento ORDER BY data_cadastro",
        "tratamentos": "SELECT * FROM public.tratamento ORDER BY data_inicio",
        "abastecimentos": """
            SELECT a.*, c.numero_compartimento
              FROM public.abastecimento a JOIN public.compartimento c USING (id_compartimento)
             WHERE a.ativo""",
        "dispensacoes": """
            SELECT d.*, t.id_medicamento, a.id_compartimento, c.numero_compartimento
              FROM public.dispensacao d
              JOIN public.tratamento t USING (id_tratamento)
              LEFT JOIN public.abastecimento a ON a.id_abastecimento = d.id_abastecimento
              LEFT JOIN public.compartimento c ON c.id_compartimento = a.id_compartimento""",
        "alertas": """
            SELECT al.*, ab.id_medicamento AS id_medicamento_abastecimento
              FROM public.alerta al
              LEFT JOIN public.abastecimento ab ON ab.id_abastecimento = al.id_abastecimento""",
        "visualizacoes": "SELECT * FROM public.alerta_visualizacao",
    }
    with conexao.cursor(row_factory=dict_row) as cur:
        dados = {}
        for nome, sql in consultas.items():
            cur.execute(sql)
            dados[nome] = cur.fetchall()
        return dados


def montar_documentos(dados: dict[str, list[dict]]) -> tuple[list[dict], list[dict], list[str]]:
    avisos: list[str] = []
    agora = datetime.now(timezone.utc)

    vinculo_por_paciente = {v["id_paciente"]: v for v in dados["vinculos"]}
    tratamentos_por_med = defaultdict(list)
    for t in dados["tratamentos"]:
        tratamentos_por_med[t["id_medicamento"]].append(t)
    abastecimento_por_med: dict = {}
    for a in sorted(dados["abastecimentos"], key=lambda a: a["data_abastecimento"]):
        abastecimento_por_med[a["id_medicamento"]] = a  # fica o mais recente
    meds_por_paciente = defaultdict(list)
    med_por_id = {}
    for m in dados["medicamentos"]:
        meds_por_paciente[m["id_paciente"]].append(m)
        med_por_id[m["id_medicamento"]] = m
    paciente_por_id = {p["id_paciente"]: p for p in dados["pacientes"]}

    visualizacoes = defaultdict(list)
    for v in dados["visualizacoes"]:
        visualizacoes[v["id_alerta"]].append({"id_usuario": str(v["id_usuario"]), "visualizado_em": v["visualizado_em"]})
    alertas_por_disp = defaultdict(list)
    alertas_por_paciente = defaultdict(list)
    for al in dados["alertas"]:
        doc = {"id_alerta": str(al["id_alerta"]), "tipo": al["tipo"], "mensagem": al["mensagem"], "data_hora": al["data_hora"]}
        if al["id_dispensacao"]:
            doc["visualizacoes"] = visualizacoes.get(al["id_alerta"], [])
            alertas_por_disp[al["id_dispensacao"]].append(doc)
        elif al["id_medicamento_abastecimento"] in med_por_id:
            alertas_por_paciente[med_por_id[al["id_medicamento_abastecimento"]]["id_paciente"]].append(doc)
        else:
            avisos.append(f"alerta {al['id_alerta']} sem dispensacao/abastecimento: nao migrado")

    prontuarios = []
    for p in dados["pacientes"]:
        vinc = vinculo_por_paciente.get(p["id_paciente"])
        medicamentos = []
        for m in meds_por_paciente[p["id_paciente"]]:
            ab = abastecimento_por_med.get(m["id_medicamento"])
            abastecimento = None
            if ab:
                limite = ab["data_limite_armazenamento"] or ab["data_abastecimento"] + PRAZO_ARMAZENAMENTO
                abastecimento = {
                    "id_abastecimento": str(ab["id_abastecimento"]),
                    "numero_compartimento": ab["numero_compartimento"],
                    "quantidade_inicial": ab["quantidade_inicial"],
                    "quantidade_atual": ab["quantidade_atual"],
                    "data_abastecimento": ab["data_abastecimento"],
                    "data_limite_armazenamento": limite,
                }
            medicamentos.append({
                "id_medicamento": str(m["id_medicamento"]),
                "nome": m["nome"],
                "dosagem": m["dosagem"],
                "instrucoes_armazenamento": m["instrucoes_armazenamento"],
                "data_cadastro": m["data_cadastro"],
                "tratamentos": [{
                    "id_tratamento": str(t["id_tratamento"]),
                    "intervalo_minutos": t["intervalo_minutos"],
                    "quantidade_dose": t["quantidade_dose"],
                    "tolerancia_retirada_minutos": t["tolerancia_retirada_minutos"],
                    "data_inicio": t["data_inicio"],
                    "data_fim": t["data_fim"],
                    "proxima_dose_em": t["proxima_dose_em"],
                    "estado_contagem": t["estado_contagem"],
                    "ativo": t["ativo"],
                } for t in tratamentos_por_med[m["id_medicamento"]]],
                "abastecimento": abastecimento,
            })
        prontuarios.append({
            "_id": str(p["id_paciente"]),
            "nome": p["nome"],
            "data_nascimento": _data(p["data_nascimento"]),
            "data_cadastro": p["data_cadastro"],
            "atualizado_em": agora,
            "responsavel": {"id_usuario": str(p["id_usuario"]), "nome": p["nome_usuario"]},
            "dispositivo": None if not vinc else {
                "id_dispositivo": str(vinc["id_dispositivo"]),
                "mac_address": vinc["mac_address"],
                "status_conexao": vinc["status_conexao"],
                "ultimo_contato": vinc["ultimo_contato"],
                "vinculado_em": vinc["data_inicio"],
            },
            "alertas": alertas_por_paciente.get(p["id_paciente"], []),
            "medicamentos": medicamentos,
        })

    dispensacoes = []
    for d in dados["dispensacoes"]:
        med = med_por_id[d["id_medicamento"]]
        pac = paciente_por_id[med["id_paciente"]]
        dispensacoes.append({
            "_id": str(d["id_dispensacao"]),
            "id_usuario": str(d["id_usuario"]),
            "id_tratamento": str(d["id_tratamento"]),
            "chave_evento_dispositivo": d["chave_evento_dispositivo"],
            "paciente": {"id_paciente": str(pac["id_paciente"]), "nome": pac["nome"]},
            "medicamento": {
                "id_medicamento": str(med["id_medicamento"]),
                "nome": med["nome"],
                "dosagem": med["dosagem"],
                "numero_compartimento": d["numero_compartimento"],
            },
            "data_hora_programada": d["data_hora_programada"],
            "data_hora_liberacao": d["data_hora_liberacao"],
            "prazo_retirada": d["prazo_retirada"],
            "data_hora_retirada": d["data_hora_retirada"],
            "status": d["status"],
            "quantidade_liberada": d["quantidade_liberada"],
            "retirada_confirmada_sensor": d["retirada_confirmada_sensor"],
            "alertas": alertas_por_disp.get(d["id_dispensacao"], []),
        })
    return prontuarios, dispensacoes, avisos


def gravar(db, colecao: str, documentos: list[dict]) -> str:
    if not documentos:
        return f"{colecao}: nada para gravar"
    r = db[colecao].bulk_write([ReplaceOne({"_id": d["_id"]}, d, upsert=True) for d in documentos], ordered=False)
    return f"{colecao}: {r.upserted_count} inseridos, {r.modified_count} atualizados, {r.matched_count - r.modified_count} sem mudanca"


def main() -> int:
    url_pg, url_mongo = os.getenv("DATABASE_URL"), os.getenv("MONGODB_URI")
    if not url_pg or not url_mongo:
        print("Defina DATABASE_URL (PostgreSQL) e MONGODB_URI (MongoDB).", file=sys.stderr)
        return 1
    with psycopg.connect(url_pg) as conexao:
        dados = ler_relacional(conexao)
    print("Lido do PostgreSQL: " + ", ".join(f"{k}={len(v)}" for k, v in dados.items()))
    prontuarios, dispensacoes, avisos = montar_documentos(dados)
    with MongoClient(url_mongo, tz_aware=True) as cliente:
        db = cliente[NOME_BANCO]
        print(gravar(db, "prontuarios", prontuarios))
        print(gravar(db, "dispensacoes", dispensacoes))
    for aviso in avisos:
        print("AVISO:", aviso)
    return 0


if __name__ == "__main__":
    sys.exit(main())
