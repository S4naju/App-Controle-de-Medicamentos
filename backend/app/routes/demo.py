"""Vitrine publica dos dados de exemplo (database/Insercao_Dados.sql).

So leitura e so os pacientes de demonstracao (ids 20000000-0000-4000-8000-...), para que
o site mostre os exemplos sem login. Dados reais de usuarios nunca passam por aqui.
"""
from datetime import datetime, timezone

from fastapi import APIRouter

from app.database import conexao_confiavel
from app.regras import situacao_armazenamento

router = APIRouter(prefix="/demo", tags=["Demonstracao"])

PREFIXO_DEMO = "20000000-0000-4000-8000-%"

CONSULTA_PACIENTES = """
SELECT p.id_paciente::text, p.nome, p.data_nascimento, u.nome AS responsavel,
       d.numero_serie,
       COALESCE((
         SELECT json_agg(json_build_object(
                  'id_medicamento', m.id_medicamento,
                  'nome', m.nome,
                  'dosagem', m.dosagem,
                  'instrucoes_armazenamento', m.instrucoes_armazenamento,
                  'intervalo_minutos', t.intervalo_minutos,
                  'quantidade_dose', t.quantidade_dose,
                  'proxima_dose_em', t.proxima_dose_em,
                  'numero_compartimento', c.numero_compartimento,
                  'quantidade_atual', a.quantidade_atual,
                  'data_limite_armazenamento', a.data_limite_armazenamento
                ) ORDER BY m.nome)
         FROM public.medicamento m
         LEFT JOIN public.tratamento t ON t.id_medicamento = m.id_medicamento AND t.ativo
         LEFT JOIN public.abastecimento a ON a.id_medicamento = m.id_medicamento AND a.ativo
         LEFT JOIN public.compartimento c ON c.id_compartimento = a.id_compartimento
         WHERE m.id_paciente = p.id_paciente
       ), '[]'::json) AS medicamentos
FROM public.paciente p
JOIN public.usuario u ON u.id_usuario = p.id_usuario
LEFT JOIN public.vinculo_dispositivo v ON v.id_paciente = p.id_paciente AND v.ativo
LEFT JOIN public.dispositivo d ON d.id_dispositivo = v.id_dispositivo
WHERE p.id_paciente::text LIKE %s
ORDER BY p.nome
"""


def buscar_pacientes_demo() -> list[dict]:
    with conexao_confiavel() as conn:
        return conn.execute(CONSULTA_PACIENTES, (PREFIXO_DEMO,)).fetchall()


def _montar(paciente: dict, agora: datetime) -> dict:
    for med in paciente["medicamentos"]:
        limite = med.get("data_limite_armazenamento")
        med.update(situacao_armazenamento(datetime.fromisoformat(limite) if limite else None, agora))
    return paciente


@router.get("/pacientes")
def listar_pacientes_demo():
    """Pacientes de exemplo do banco com os medicamentos ligados a cada um (sem login)."""
    agora = datetime.now(timezone.utc)
    return [_montar(p, agora) for p in buscar_pacientes_demo()]
