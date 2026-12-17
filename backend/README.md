# Care Sync API (FastAPI)

## Rodar localmente

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   Linux/Mac: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env      # preencha com os dados do Supabase
uvicorn app.main:app --reload
```

Abra http://localhost:8000/docs para testar as rotas. Para rotas protegidas, faça `POST /auth/login`,
copie o `access_token` e clique em **Authorize**.

## Testes

```bash
cd backend
pytest
```

## Variáveis de ambiente

Veja `.env.example`. Resumo:

| Variável              | Para quê                                                                  |
|-----------------------|---------------------------------------------------------------------------|
| `SUPABASE_URL`        | URL do projeto                                                            |
| `SUPABASE_KEY`        | Chave **anon**. Rotas do app usam ela + token do usuário (RLS valendo)    |
| `DATABASE_URL`        | String de conexão do Postgres (Session pooler). Só para o backend confiável |
| `DEVICE_TOKEN_SECRET` | Gera o token de cada ESP32                                                |
| `DEVICE_DB_ROLE`      | Papel usado nas rotas do ESP32 (`caresync_dispositivo`)                   |
| `CORS_ORIGINS`        | URLs do front liberadas                                                   |

## Organização

- `app/routes/`: rotas (auth, pacientes, medicamentos, abastecimentos, dispositivos, historico, alertas, esp32)
- `app/services/`: regras que tocam o banco (eventos do ESP32, alertas, abastecimento)
- `app/regras.py`: regras puras (prazo de 7 dias, tolerância de 30 min, token do dispositivo)
- `tests/`: testes automáticos (pytest)

## Como o backend fala com o banco

- **Em nome do usuário** (chave anon + token): pacientes, medicamentos, tratamentos, abastecimento, dispensadores,
  histórico, alertas. As políticas RLS de `database/Politicas_Seguranca.sql` decidem o que cada um vê.
- **Backend confiável** (`DATABASE_URL`): o que as políticas reservam ao backend. Criar o perfil no cadastro,
  agendar a primeira dose, validar a senha de vínculo e liberar acesso compartilhado (RF05), gerar alertas
  de atraso, prazo de 7 dias e dispensador offline, e as rotas do ESP32, que chamam
  `sp_registrar_dispensacao` e `sp_confirmar_retirada_sensor` com o papel `caresync_dispositivo`.

## Rotas principais

| Método e rota                              | O que faz                                                  |
|--------------------------------------------|------------------------------------------------------------|
| `POST /auth/register`, `/auth/login`, `/auth/refresh`, `GET /auth/me` | Conta e sessão. O cadastro já cria o primeiro paciente |
| `GET/POST /pacientes`, `PATCH /pacientes/{id}` | Pacientes                                              |
| `GET/POST /medicamentos`, `GET/PATCH/DELETE /medicamentos/{id}` | Receitas (RF01): remédio + intervalo + dose + compartimento. Excluir encerra o tratamento e mantém o histórico |
| `POST /abastecimentos`                     | Reabastece compartimento (prazo de 7 dias a partir de agora) |
| `GET/POST /dispositivos`                   | Dispensadores. O cadastro devolve o token do ESP32          |
| `POST /dispositivos/vincular`              | Vincula outro cuidador com série + senha (RF05)            |
| `GET /dispositivos/{id}/acessos`, `DELETE /dispositivos/{id}/acessos/{id_usuario}` | Lista e revoga acessos  |
| `GET /historico`                           | Histórico de dispensações                                  |
| `GET /alertas`, `POST /alertas/{id}/visto` | Alertas (atraso de 30 min, prazo de 7 dias, estoque, falhas, offline) |
| `/esp32/...`                               | Contrato com o dispensador: `docs/contrato-esp32.md`        |
