import psycopg
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from postgrest.exceptions import APIError

from app.config import obter_configuracoes
from app.routes import abastecimentos, alertas, auth, dispositivos, esp32, health, historico, medicamentos, pacientes

app = FastAPI(title="Care Sync API", description="Backend do sistema Care Sync", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=obter_configuracoes().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for modulo in (health, auth, pacientes, medicamentos, abastecimentos, dispositivos, historico, alertas, esp32):
    app.include_router(modulo.router)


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
