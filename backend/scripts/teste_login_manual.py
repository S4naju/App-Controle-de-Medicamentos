"""Teste manual de login no Supabase (rode com: python -m scripts.teste_login_manual)."""
from getpass import getpass

from app.database import cliente_supabase

email = input("E-mail do usuario de teste: ")
senha = getpass("Senha: ")

try:
    cliente = cliente_supabase()
    resposta = cliente.auth.sign_in_with_password({"email": email, "password": senha})
    print("\nLogin realizado com sucesso!")
    db = cliente_supabase(resposta.session.access_token)
    resultado = db.table("dispositivo").select("*").limit(1).execute()
    print("Consulta ao banco realizada com sucesso! Registros encontrados:", len(resultado.data))
except Exception as erro:
    print("\nNao foi possivel concluir o teste.")
    print("Erro:", erro)
