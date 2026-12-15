from fastapi import APIRouter, Depends

from app.core.security import Sessao, obter_sessao
from app.schemas.cuidado import AbastecimentoCriar
from app.services.abastecimento_service import abastecer

router = APIRouter(prefix="/abastecimentos", tags=["Abastecimento"])


@router.post("", status_code=201)
def reabastecer(dados: AbastecimentoCriar, sessao: Sessao = Depends(obter_sessao)):
    return abastecer(sessao, dados.id_medicamento, dados.id_compartimento, dados.quantidade)
