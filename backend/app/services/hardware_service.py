"""Estado "ao vivo" do hardware: telemetria (UV, umidade, temperatura) e comandos para o ESP32.

Fica em memoria no backend, sem tabela nova no banco: sao leituras que mudam a cada poucos
segundos e nao fazem parte do historico. Se o servidor reiniciar, a proxima leitura do ESP32
repoe os valores.
"""
import threading
import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone

_trava = threading.Lock()
_telemetria: dict[str, dict] = {}
_comandos: dict[str, list[dict]] = {}
_ultimo_alarme: dict[str, dict] = {}
# Funcoes chamadas quando o app cria um comando. A ponte MQTT se registra aqui para
# entregar o comando na hora, sem esperar a proxima consulta do ESP32.
_ao_enfileirar: list = []

# Limites usados para colorir os cartoes no app.
UV_LIMITE = 1.0          # qualquer UV dentro da camara indica tampa aberta / luz direta
UMIDADE_LIMITE = 60.0    # % de umidade relativa
TEMPERATURA_LIMITE = 30.0  # graus C


def _agora() -> datetime:
    return datetime.now(timezone.utc)


@dataclass
class Leitura:
    uv_index: float | None = None
    umidade: float | None = None
    temperatura: float | None = None
    origem: str = "ESP32"
    recebido_em: datetime = field(default_factory=_agora)


def registrar_telemetria(id_dispositivo: str, leitura: Leitura) -> dict:
    with _trava:
        anterior = _telemetria.get(id_dispositivo, {})
        dados = {k: v for k, v in asdict(leitura).items() if v is not None}
        _telemetria[id_dispositivo] = {**anterior, **dados}
        return dict(_telemetria[id_dispositivo])


def ler_telemetria(id_dispositivo: str) -> dict | None:
    with _trava:
        dados = _telemetria.get(id_dispositivo)
        return dict(dados) if dados else None


def avaliar_telemetria(dados: dict | None) -> dict:
    """Situacao de cada sensor: OK, ALERTA ou SEM_LEITURA."""
    def situacao(chave, limite):
        valor = (dados or {}).get(chave)
        if valor is None:
            return "SEM_LEITURA"
        return "ALERTA" if valor >= limite else "OK"

    return {
        "uv": situacao("uv_index", UV_LIMITE),
        "umidade": situacao("umidade", UMIDADE_LIMITE),
        "temperatura": situacao("temperatura", TEMPERATURA_LIMITE),
    }


def enfileirar_alarme(id_dispositivo: str, numero_compartimento: int | None, motivo: str, solicitado_por: str) -> dict:
    comando = {
        "id_comando": str(uuid.uuid4()),
        "tipo": "TESTAR_ALARME",
        "numero_compartimento": numero_compartimento,
        "motivo": motivo,
        "solicitado_por": solicitado_por,
        "criado_em": _agora(),
        "entregue_em": None,
    }
    with _trava:
        _comandos.setdefault(id_dispositivo, []).append(comando)
        _ultimo_alarme[id_dispositivo] = comando
    for avisar in list(_ao_enfileirar):
        avisar(id_dispositivo)
    return dict(comando)


def ao_enfileirar_comando(funcao) -> None:
    """Registra `funcao(id_dispositivo)`, chamada sempre que um comando novo entra na fila."""
    _ao_enfileirar.append(funcao)


def retirar_comandos(id_dispositivo: str) -> list[dict]:
    """Entrega os comandos pendentes ao ESP32 (cada comando e entregue uma vez)."""
    with _trava:
        pendentes = _comandos.pop(id_dispositivo, [])
        agora = _agora()
        for c in pendentes:
            c["entregue_em"] = agora
        return [dict(c) for c in pendentes]


def ultimo_alarme(id_dispositivo: str) -> dict | None:
    with _trava:
        c = _ultimo_alarme.get(id_dispositivo)
        return dict(c) if c else None


def limpar_tudo() -> None:
    """Usado nos testes."""
    with _trava:
        _telemetria.clear()
        _comandos.clear()
        _ultimo_alarme.clear()
