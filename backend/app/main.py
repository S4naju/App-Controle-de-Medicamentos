import logging
from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from postgrest.exceptions import APIError

from app import mqtt_bridge
from app.config import obter_configuracoes
from app.routes import abastecimentos, alertas, auth, demo, dispositivos, esp32, health, historico, medicamentos, pacientes
from app.validacao import mensagem_de_validacao

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("caresync")


@asynccontextmanager
async def ciclo_de_vida(_: FastAPI):
    # Liga a ponte MQTT junto com a API (so se MQTT_HOST estiver configurado).
    mqtt_bridge.iniciar()
    yield
    mqtt_bridge.parar()


app = FastAPI(title="Care Sync API", description="Backend do sistema Care Sync", version="1.0.0", lifespan=ciclo_de_vida)


# Registrado antes do CORS para ficar "dentro" dele: assim um erro inesperado volta como JSON
# com os cabecalhos de CORS, e o front mostra a mensagem real em vez de "nao foi possivel
# falar com o servidor".
@app.middleware("http")
async def erros_inesperados(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as erro:
        logger.exception("Erro inesperado em %s %s", request.method, request.url.path)
        return JSONResponse(status_code=500, content={"detail": f"Erro no servidor: {type(erro).__name__}: {erro}"})


app.add_middleware(
    CORSMiddleware,
    allow_origins=obter_configuracoes().cors_origins,
    # Em desenvolvimento, aceita o front em localhost ou 127.0.0.1 em qualquer porta.
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for modulo in (health, auth, demo, pacientes, medicamentos, abastecimentos, dispositivos, historico, alertas, esp32):
    app.include_router(modulo.router)


@app.exception_handler(RequestValidationError)
def erro_validacao(_: Request, erro: RequestValidationError):
    # 422 com mensagem em portugues (DEF-02). "erros" mantem o detalhe tecnico para depuracao.
    erros = erro.errors()
    return JSONResponse(
        status_code=422,
        content={"detail": mensagem_de_validacao(erros), "erros": [{"campo": list(e.get("loc", ())), "tipo": e.get("type")} for e in erros]},
    )


@app.exception_handler(APIError)
def erro_postgrest(_: Request, erro: APIError):
    # Erros de RLS/permissao viram 403; restricoes e regras do banco viram 400.
    status = 403 if erro.code in {"42501", "PGRST301"} else 400
    return JSONResponse(status_code=status, content={"detail": erro.message or "Erro ao acessar o banco.", "codigo": erro.code})


@app.exception_handler(psycopg.errors.RaiseException)
def erro_regra_banco(_: Request, erro: psycopg.errors.RaiseException):
    return JSONResponse(status_code=400, content={"detail": erro.diag.message_primary or str(erro)})


@app.exception_handler(psycopg.errors.IntegrityError)
def erro_integridade(_: Request, erro: psycopg.errors.IntegrityError):
    return JSONResponse(status_code=409, content={"detail": erro.diag.message_primary or str(erro)})


@app.get("/")
def inicio():
    return {"mensagem": "Care Sync API esta funcionando!", "docs": "/docs"}
