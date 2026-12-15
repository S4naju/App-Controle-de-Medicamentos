from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    senha: str


class CadastroRequest(BaseModel):
    nome: str = Field(min_length=2, max_length=150)
    email: EmailStr
    senha: str = Field(min_length=8, max_length=72)
    # Opcional: ja cria um paciente. Normalmente ele e criado junto com o dispensador.
    nome_paciente: str | None = Field(default=None, max_length=150)


class RefreshRequest(BaseModel):
    refresh_token: str
