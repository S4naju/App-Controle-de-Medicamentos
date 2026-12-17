import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class Configuracoes:
    supabase_url: str
    supabase_key: str
    database_url: str
    device_token_secret: str
    device_db_role: str | None
    cors_origins: list[str]
    # MQTT (opcional). Sem MQTT_HOST a ponte nao liga e o ESP32 usa so HTTP.
    mqtt_host: str | None = None
    mqtt_port: int = 8883
    mqtt_user: str | None = None
    mqtt_password: str | None = None
    mqtt_tls: bool = True
    mqtt_client_id: str = "caresync-backend"


def _obrigatoria(nome: str) -> str:
    valor = os.getenv(nome)
    if not valor:
        raise RuntimeError(f"Variavel de ambiente {nome} nao configurada (veja .env.example).")
    return valor


@lru_cache
def obter_configuracoes() -> Configuracoes:
    url = _obrigatoria("SUPABASE_URL").rstrip("/").removesuffix("/rest/v1")
    origens = os.getenv("CORS_ORIGINS", "http://localhost:5173")
    return Configuracoes(
        supabase_url=url,
        supabase_key=_obrigatoria("SUPABASE_KEY"),
        database_url=_obrigatoria("DATABASE_URL"),
        device_token_secret=_obrigatoria("DEVICE_TOKEN_SECRET"),
        device_db_role=os.getenv("DEVICE_DB_ROLE") or None,
        cors_origins=[o.strip() for o in origens.split(",") if o.strip()],
        mqtt_host=os.getenv("MQTT_HOST") or None,
        mqtt_port=int(os.getenv("MQTT_PORT", "8883")),
        mqtt_user=os.getenv("MQTT_USER") or None,
        mqtt_password=os.getenv("MQTT_PASSWORD") or None,
        mqtt_tls=os.getenv("MQTT_TLS", "true").strip().lower() not in {"0", "false", "nao", "no"},
        mqtt_client_id=os.getenv("MQTT_CLIENT_ID") or "caresync-backend",
    )
