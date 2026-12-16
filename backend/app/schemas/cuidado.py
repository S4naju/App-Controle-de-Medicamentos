from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator, model_validator

from app.regras import normalizar_mac


class PacienteCriar(BaseModel):
    nome: str = Field(min_length=2, max_length=150)
    data_nascimento: date | None = None


class PacienteAtualizar(BaseModel):
    nome: str | None = Field(default=None, min_length=2, max_length=150)
    data_nascimento: date | None = None


class AbastecimentoCriar(BaseModel):
    id_medicamento: str
    id_compartimento: str
    quantidade: int = Field(gt=0, le=1000)


class ReceitaCriar(BaseModel):
    """RF01: remedio + dosagem + horario. Cria medicamento, tratamento e a primeira dose."""
    id_paciente: str
    nome: str = Field(min_length=1, max_length=180)
    dosagem: str | None = Field(default=None, max_length=100)
    instrucoes_armazenamento: str | None = None
    intervalo_minutos: int = Field(gt=0, le=60 * 24 * 7, description="Ex.: 480 = de 8 em 8 horas")
    quantidade_dose: int = Field(default=1, gt=0, le=20)
    primeira_dose_em: datetime
    data_fim: datetime | None = None
    # Opcional: ja abastecer um compartimento junto com o cadastro.
    id_compartimento: str | None = None
    quantidade_abastecida: int | None = Field(default=None, gt=0, le=1000)


class ReceitaAtualizar(BaseModel):
    nome: str | None = Field(default=None, min_length=1, max_length=180)
    dosagem: str | None = Field(default=None, max_length=100)
    instrucoes_armazenamento: str | None = None
    intervalo_minutos: int | None = Field(default=None, gt=0, le=60 * 24 * 7)
    quantidade_dose: int | None = Field(default=None, gt=0, le=20)


class DispositivoCriar(BaseModel):
    mac_address: str = Field(min_length=12, max_length=17, description="MAC do ESP32 (AA:BB:CC:DD:EE:FF)")
    # Informe um paciente existente (id_paciente) OU os dados de um paciente novo (nome_paciente).
    # O paciente novo so e criado depois que o MAC passa nas verificacoes, para nao sobrar
    # paciente sem dispensador quando o cadastro falha (DEF-01 / DT-07).
    id_paciente: str | None = None
    nome_paciente: str | None = Field(default=None, min_length=2, max_length=150)
    data_nascimento_paciente: date | None = None
    senha_vinculo: str = Field(min_length=6, max_length=72, description="Senha para outros cuidadores se vincularem (RF05)")
    quantidade_compartimentos: int = Field(default=2, ge=1, le=32)

    @field_validator("mac_address")
    @classmethod
    def _mac_valido(cls, valor: str) -> str:
        return normalizar_mac(valor)

    @model_validator(mode="after")
    def _um_paciente(self) -> "DispositivoCriar":
        if bool(self.id_paciente) == bool(self.nome_paciente):
            raise ValueError("Informe um paciente existente ou o nome de um paciente novo.")
        return self


class VincularDispositivo(BaseModel):
    mac_address: str
    senha_vinculo: str

    @field_validator("mac_address")
    @classmethod
    def _mac_valido(cls, valor: str) -> str:
        return normalizar_mac(valor)


class SenhaVinculo(BaseModel):
    senha_vinculo: str = Field(min_length=6, max_length=72)


class AlarmeTeste(BaseModel):
    numero_compartimento: int | None = Field(default=None, ge=1, le=32)
    motivo: str = Field(default="Teste pelo app", max_length=200)


class SimularQueda(BaseModel):
    id_medicamento: str
