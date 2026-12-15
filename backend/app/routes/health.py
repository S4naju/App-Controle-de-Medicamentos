from fastapi import APIRouter

router = APIRouter(prefix="/health", tags=["Sistema"])


@router.get("")
def verificar_saude():
    return {"status": "online", "mensagem": "Care Sync API esta funcionando!"}
