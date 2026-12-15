import os

# Valores falsos: os testes nao acessam o Supabase de verdade.
os.environ.setdefault("SUPABASE_URL", "https://exemplo.supabase.co")
os.environ.setdefault("SUPABASE_KEY", "chave-anon-de-teste")
os.environ.setdefault("DATABASE_URL", "postgresql://teste:teste@localhost:5432/teste")
os.environ.setdefault("DEVICE_TOKEN_SECRET", "segredo-de-teste")
