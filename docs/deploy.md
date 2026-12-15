# Publicar o Care Sync (Render + Vercel)

Leva uns 15 minutos. Faça na ordem: primeiro a API, depois o front.

## 1. API no Render

1. Entre em https://render.com com a conta do GitHub.
2. **New → Blueprint** e escolha o repositório `App-Controle-de-Medicamentos`. O Render lê o `render.yaml`.
3. Preencha as variáveis pedidas:
   - `SUPABASE_URL` e `SUPABASE_KEY` (chave **anon**): Supabase → Project Settings → API.
   - `DATABASE_URL`: Supabase → botão **Connect** → **Session pooler** (troque `[YOUR-PASSWORD]` pela senha do banco).
   - `CORS_ORIGINS`: deixe `http://localhost:5173` por enquanto; no passo 3 você acrescenta a URL da Vercel.
   - `DEVICE_TOKEN_SECRET` é gerado sozinho. **Não troque depois**: isso muda o token de todos os ESP32.
4. Aguarde o deploy e abra `https://SEU-SERVICO.onrender.com/health`. Deve aparecer `"status": "online"`.

O plano gratuito "dorme" após 15 min sem uso e leva cerca de 1 min para acordar.
**Antes da apresentação, abra o `/health` uma vez.**

## 2. Front na Vercel

1. Entre em https://vercel.com com a conta do GitHub → **Add New → Project** → escolha o repositório.
2. Framework: **Vite** (detectado sozinho). Pasta raiz: a raiz do repositório.
3. Em **Environment Variables**, crie `VITE_API_URL` com a URL do Render (sem `/` no final).
4. **Deploy**. Anote a URL (ex.: `https://care-sync.vercel.app`).

## 3. Liberar o front na API

No Render → serviço `care-sync-api` → **Environment**, edite `CORS_ORIGINS`:

```
http://localhost:5173,https://care-sync.vercel.app
```

Salve (o Render reinicia sozinho).

## 4. Supabase

- Authentication → Providers → Email → **Confirm email** desligado (já feito).
- **Banco que já existia antes da troca para MAC:** abra o SQL Editor e rode uma vez
  `database/Migracao_MAC.sql`. Ele renomeia `numero_serie` para `mac_address`, cria `ultimo_ip` e a
  tabela `dispositivo_detectado`. Banco criado do zero com `Criacao_Tabelas.sql` não precisa.

## 5. ESP32

Passe para a pessoa do firmware a URL do Render e o arquivo `docs/contrato-esp32.md`.
O número de série e o token aparecem no app, na tela **Dispensador**.

## Instalar no celular (PWA)

Abra a URL da Vercel no celular → menu do navegador → **Adicionar à tela inicial**.
