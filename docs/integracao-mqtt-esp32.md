# Care Sync: passo a passo da integração Backend ↔ MQTT ↔ ESP32

Este guia é para quem vai terminar a parte física do projeto. Ele parte do que já existe
(API no Render, banco no Supabase, app na Vercel) e liga o dispensador ao sistema usando MQTT.

Siga na ordem. Cada etapa termina com um teste; só passe para a próxima quando o teste der certo.

---

## 0. Como as peças se conectam

```
 ┌──────────┐   MQTT/TLS (8883)  ┌──────────────┐  MQTT/TLS  ┌──────────────────────┐   SQL   ┌──────────┐
 │  ESP32   │ ─────────────────▶ │    Broker    │ ◀────────▶ │  Backend (FastAPI)   │ ──────▶ │ Supabase │
 │dispensad.│ ◀───────────────── │  EMQX Cloud  │            │  app/mqtt_bridge.py  │         │ Postgres │
 └──────────┘                    └──────────────┘            └──────────────────────┘         └──────────┘
                                                                       ▲  HTTPS
                                                                       │
                                                                 App (Vercel)
```

- O **ESP32** nunca fala direto com o banco. Ele publica e assina tópicos no **broker**.
- A **ponte MQTT** (`backend/app/mqtt_bridge.py`) roda dentro da mesma API do Render. Ela assina os
  tópicos dos dispensadores, chama **as mesmas regras** das rotas HTTP `/esp32/...`
  (`backend/app/services/dispositivo_service.py`) e publica a resposta.
- As rotas HTTP continuam funcionando. Se o MQTT der problema na apresentação, o ESP32 pode
  voltar a usar HTTP (`docs/contrato-esp32.md`) sem mudar nada no servidor.

### O que já está pronto e o que falta

| Parte | Situação |
|---|---|
| Regras de negócio (doses, eventos, idempotência, alertas, estoque) | Pronto e testado |
| Ponte MQTT no backend | Pronta e testada com broker local (vem no patch) |
| Firmware base do ESP32 (`firmware/care_sync_esp32/`) | Escrito e com sintaxe verificada, **ainda não gravado numa placa** |
| Criar o broker e as credenciais | **Falta** (etapa 2) |
| Configurar o Render com o MQTT | **Falta** (etapa 4) |
| Montagem e pinos (protótipo 4.0: 2 gavetas + sensor IR) | No firmware; falta ajustar o sensor IR na placa (etapa 6) |
| Teste ponta a ponta | **Falta** (etapa 7) |

---

## 1. Aplicar o patch no repositório

O arquivo `integracao-mqtt.patch` traz a ponte MQTT, o firmware e este guia. Na raiz do repositório:

```bash
git apply integracao-mqtt.patch
git add -A && git commit -m "Integracao MQTT entre backend e ESP32"
```

Se o `git apply` reclamar, use o `integracao-mqtt.zip`: descompacte na raiz do repositório.
Ele substitui os arquivos inteiros, então só use se ninguém mexeu neles depois do último commit do `main`.

Arquivos que o patch cria ou muda:

| Arquivo | O que é |
|---|---|
| `backend/app/mqtt_bridge.py` | A ponte: assina os tópicos, autentica o ESP32, chama as regras, publica as respostas |
| `backend/app/services/dispositivo_service.py` | Regras do dispensador usadas por HTTP **e** MQTT (saíram de `routes/esp32.py`) |
| `backend/app/routes/esp32.py` | Agora só chama o `dispositivo_service` (mesmo comportamento de antes) |
| `backend/app/services/hardware_service.py` | Avisa a ponte quando o app cria um comando (ex.: testar alarme) para entregar na hora |
| `backend/app/main.py`, `backend/app/config.py` | Ligam a ponte ao iniciar a API, se `MQTT_HOST` estiver preenchido |
| `backend/requirements.txt` | `paho-mqtt>=2.1` |
| `backend/.env.example`, `render.yaml` | Novas variáveis `MQTT_*` |
| `backend/tests/test_mqtt_bridge.py` | Testes da ponte (sem broker) |
| `firmware/care_sync_esp32/` | Sketch do ESP32 (`.ino`), `config.example.h` e certificado do broker |

Teste:

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q          # deve passar tudo (34 testes)
```

---

## 2. Broker MQTT (EMQX Cloud Serverless)

O projeto usa o **EMQX Cloud** (plano Serverless, gratuito).

1. No console do EMQX Cloud, abra o deployment e anote o **endereço** em **Overview**
   (algo como `abc123.aka.eu-central-1.emqxsl.com`). A porta MQTT com TLS é **8883**.
2. Em **Access Control → Authentication**, crie usuário e senha. Pode ser um só para o backend e o
   ESP32 no começo; o ideal é um para cada:

   | Usuário | Para quem | Permissão (em **Access Control → Authorization**, se for limitar) |
   |---|---|---|
   | backend | O backend no Render | Publish e Subscribe em `caresync/#` |
   | dispensador | O ESP32 | Publish e Subscribe **só** em `caresync/B8BB115B2960/#` (o MAC desse ESP32, sem os `:`) |

3. O certificado raiz do EMQX Cloud (DigiCert) já está em `firmware/care_sync_esp32/certificado.h`.
   O backend usa os certificados do sistema e não precisa de nada.

> Outro broker serve (Mosquitto, HiveMQ…). Só troque o certificado em `firmware/care_sync_esp32/certificado.h`.

Teste: no programa **MQTTX** (ou no cliente online do console do EMQX), conecte em `mqtts://ENDERECO:8883`
com o usuário do backend e assine `caresync/#`. Deixe aberto; é ótimo para ver tudo o que passa no
broker durante os testes.

---

## 3. Rodar o backend local com MQTT

No `backend/.env` (copie do `.env.example` se ainda não tiver), acrescente:

```
MQTT_HOST=abc123.aka.eu-central-1.emqxsl.com
MQTT_PORT=8883
MQTT_USER=caresync-backend
MQTT_PASSWORD=a-senha-do-backend
MQTT_TLS=true
```

Suba a API:

```bash
cd backend
uvicorn app.main:app --reload
```

No terminal deve aparecer `Ponte MQTT iniciada` e, logo depois, `Conectado ao broker MQTT`.
Sem `MQTT_HOST` aparece `ponte MQTT desligada (so HTTP)`: a API funciona normal, só sem MQTT.

### Simular o ESP32 antes de ter a placa

Pegue o **MAC** e o **token** do dispensador no app (tela **Dispensador**) ou em
`GET /dispositivos/{id}/token`. No programa MQTTX, conectado com a
credencial do dispensador, assine `caresync/B8BB115B2960/#` e publique:

Tópico `caresync/B8BB115B2960/doses/pedir`

```json
{ "token": "SEU-TOKEN-DE-64-CARACTERES", "janela_minutos": 120 }
```

Em até 1 segundo deve chegar a resposta em `caresync/B8BB115B2960/doses`, e o app passa a mostrar o
dispensador como **ONLINE**. Se vier `caresync/B8BB115B2960/erro`, leia o campo `detail`.

---

## 4. Ligar o MQTT no Render

1. Render → serviço `care-sync-api` → **Environment**: preencha `MQTT_HOST`, `MQTT_USER` e
   `MQTT_PASSWORD` (o `render.yaml` já cria os campos; `MQTT_PORT` já vem `8883`). Salve.
2. Em **Logs**, confira `Conectado ao broker MQTT`.

### O Render gratuito "dorme"

O plano free desliga a API depois de 15 minutos **sem requisições HTTP chegando**. Mensagens MQTT
não contam, porque é a API que abre a conexão com o broker. Se ela dormir, ninguém responde o ESP32.

Solução gratuita: em https://cron-job.org crie uma tarefa que abre
`https://SEU-SERVICO.onrender.com/health` **a cada 10 minutos**. Um serviço ligado o mês todo gasta
~744 h, dentro das 750 h grátis por mês do Render (se houver outro serviço free na mesma conta,
as horas são somadas).

Mesmo se a API reiniciar, nada se perde: o ESP32 guarda os eventos na memória flash e reenvia até
receber a confirmação (etapa 5).

---

## 5. Contrato dos tópicos

`MAC` = MAC do ESP32 só com os 12 dígitos, sem `:` (ex.: `B8BB115B2960`). O firmware lê sozinho com
`WiFi.macAddress()`, então não precisa configurar nada para identificar o aparelho.
Todas as datas em UTC (ISO 8601).
**Toda mensagem do ESP32 leva o campo `"token"`**, menos o `anuncio`; a ponte confere o token com o MAC do tópico.
O conteúdo (JSON) é o mesmo da API HTTP descrita em `docs/contrato-esp32.md`.

### ESP32 → backend

| Tópico | Quando | Conteúdo |
|---|---|---|
| `caresync/MAC/anuncio` | Toda vez que conecta no broker | `{"ip": "192.168.0.15"}` (sem token: o aparelho pode ainda não estar cadastrado) |
| `caresync/MAC/doses/pedir` | A cada 30 s (também serve de heartbeat) | `{"token", "janela_minutos": 120}` |
| `caresync/MAC/eventos` | Ao liberar, detectar retirada ou falha; reenviar a cada 15 s até ter resposta | `{"token", "eventos": [...]}` (máx. 100; o firmware manda 10 por vez) |
| `caresync/MAC/telemetria` | A cada 60 s | `{"token", "uv_index", "umidade", "temperatura"}` (só os que existirem) |
| `caresync/MAC/status` | Ao conectar: `online` (retido). Last will: `offline` (retido) | texto puro |

### Backend → ESP32

| Tópico | Quando | Conteúdo |
|---|---|---|
| `caresync/MAC/anuncio/resultado` | Resposta a `anuncio` | `{"mac_address", "cadastrado": true/false}` |
| `caresync/MAC/doses` | Resposta a `doses/pedir` | `{"agora", "doses": [...], "aguardando_retirada": [...], "comandos": [...]}` |
| `caresync/MAC/eventos/resultado` | Resposta a `eventos` | `[{"chave_evento", "resultado", "status_dispensacao", "motivo"}]` |
| `caresync/MAC/comandos` | Na hora em que alguém aperta "testar alarme" no app | `{"comandos": [{"tipo": "TESTAR_ALARME", "numero_compartimento", ...}]}` |
| `caresync/MAC/erro` | Mensagem recusada (token errado, JSON inválido, MAC não cadastrado) | `{"topico", "detail"}` |

> O ESP32 deve assinar **só** os tópicos de resposta que usa (`doses`, `eventos/resultado`, `comandos`, `erro`), e não `caresync/MAC/#`,
> senão recebe de volta as próprias mensagens.

### Eventos (iguais ao HTTP)

```json
{
  "token": "…",
  "eventos": [
    { "chave_evento": "B8BB115B2960-000123", "tipo": "LIBERACAO", "id_dispensacao": "6f1c…", "ocorrido_em": "2026-12-14T11:00:06Z" },
    { "chave_evento": "B8BB115B2960-000124", "tipo": "RETIRADA",  "id_dispensacao": "6f1c…", "ocorrido_em": "2026-12-14T11:03:40Z" }
  ]
}
```

| `tipo` | Quando |
|---|---|
| `LIBERACAO` | Compartimento abriu |
| `RETIRADA` | Sensor IR viu o paciente pegar o remédio no copo |
| `FALHA_DISPENSACAO` | Compartimento não abriu |
| `FALHA_SENSOR` | Sensor IR bloqueado/com defeito (`id_dispensacao` opcional) |

Regras que o firmware já segue:

- `chave_evento` é única e **estável**: `MAC-contador` (ex.: `B8BB115B2960-000123`), com o contador gravado na flash. Reenviar o
  mesmo evento não duplica nada no servidor.
- `PROCESSADO`, `DUPLICADO` ou `REJEITADO` → apagar o evento da fila. Sem resposta → reenviar.
- O ESP32 publica com QoS 0 (limite da biblioteca PubSubClient). A garantia de entrega vem da fila
  com reenvio, não do QoS.

---

## 6. Firmware do ESP32

### 6.1 Preparar a Arduino IDE

1. **Arduino IDE 2** → Preferências → URLs adicionais:
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
2. **Gerenciador de placas** → instale **esp32 (Espressif Systems)**. Placa: **ESP32 Dev Module**.
3. **Gerenciador de bibliotecas** → instale:
   - PubSubClient (Nick O'Leary)
   - ArduinoJson **versão 7** (Benoit Blanchon)
   - ESP32Servo (Kevin Harrington)

### 6.2 Configurar

1. Abra `firmware/care_sync_esp32/care_sync_esp32.ino`.
2. Copie `config.example.h` para `config.h` (mesma pasta) e preencha Wi-Fi, broker e token.
   O `config.h` está no `.gitignore`: **não suba senhas para o GitHub**.
3. Os pinos já estão no `config.example.h` com a montagem do protótipo 4.0:

| Componente | Pino ESP32 | Observação |
|---|---|---|
| Servo gaveta 1 / gaveta 2 | 13 / 14 | Fonte 5 V separada para os servos; GND comum com o ESP32 |
| Sensor de presença IR (copo de coleta) | 27 | `IR_ATIVO` = nível quando vê a mão (padrão `LOW`) |
| Botão 1 / botão 2 | 18 / 19 | `INPUT_PULLUP`, ligados ao GND |
| LED de espera | 25 | Aceso quando não há alerta |
| LED de notificação | 26 | Aceso enquanto há remédio esperando retirada |
| Buzzer | 23 | Tom contínuo de 1 kHz (`tone`) até o sensor ver o paciente |

O protótipo atual tem MAC `B8:BB:11:5B:29:60`, então os tópicos são `caresync/B8BB115B2960/...`.

### 6.3 Gravar e acompanhar

Grave na placa e abra o **Monitor Serial a 115200**. Deve aparecer `MAC deste dispensador: B8:BB:11:5B:29:60`
e `MQTT conectado`. No MQTTX você vê `caresync/B8BB115B2960/status = online`, um
`doses/pedir` a cada 30 s e a resposta.

### 6.4 Ajustar o sensor IR

1. Com o alerta ligado (aperte o botão 1), passe a mão no copo. O alerta deve desligar.
2. Se desligar sozinho, sem a mão, ou nunca desligar, troque `IR_ATIVO` para `HIGH`.
3. Se disparar com facilidade demais, aumente `LEITURAS_PRESENCA` (cada leitura = 50 ms).

### 6.5 O que o firmware faz (para conferir na montagem)

| Função | Requisito | O que faz |
|---|---|---|
| `pedirDoses()` / `tratarDoses()` | RF02, RF04 | Pede a lista a cada 30 s; dose com `liberar_agora` → abre a gaveta por 4 s + LED + buzzer contínuo + evento `LIBERACAO` |
| `liberarDosesSemInternet()` | HU05 | Sem resposta do servidor há 2 min, libera pelo horário guardado da última lista |
| `verificarRetirada()` | RF03 | Sensor IR fica livre e depois vê presença 3 vezes seguidas → desliga o alerta + evento `RETIRADA` |
| `verificarRetirada()` | | Sensor IR com presença o tempo todo por 60 s depois da liberação → evento `FALHA_SENSOR` (uma vez por alerta) |
| Botões 1 e 2 | | Abrem a gaveta 1 / 2 na hora e ligam o alerta, como no protótipo. Abertura manual: **não** gera evento nem baixa estoque |
| `novoEvento()` / `enviarFila()` | RNF03, RNF12 | Fila gravada na flash; reenvio a cada 15 s até o servidor responder |
| `tratarComando()` | | `TESTAR_ALARME` do app → 6 bipes piscando o LED de notificação |

O protótipo não tem sensores de UV, umidade e temperatura, então o firmware não publica `telemetria`
e o app mostra "Sem leitura" nessa parte. Se esses sensores entrarem depois, o tópico continua igual.

Ponto marcado com `TODO` no código:

- `abrirCompartimento()`: se tiver chave de fim de curso, retorne `false` quando a gaveta não abrir
  (isso gera `FALHA_DISPENSACAO`).

---

## 7. Teste ponta a ponta (roteiro da apresentação)

1. Abra `https://SEU-SERVICO.onrender.com/health` (acorda a API).
2. Ligue o ESP32 (pode ser ainda sem token). No app, em **Cadastrar novo dispensador**, o aparelho aparece
   em "ESP32 ligados perto de você" → clique nele, escolha o paciente e cadastre → copie o token para o
   `config.h` → grave de novo.
3. Abasteça a **gaveta 1** com um medicamento e crie um tratamento com horário **daqui a 3 minutos**.
4. Ligue o ESP32. No app o dispensador aparece **ONLINE**.
5. No app, aperte **Testar alarme** → o buzzer toca na hora (via `caresync/B8BB115B2960/comandos`).
6. No horário: o servo abre a gaveta por 4 s, o comprimido cai no copo, o LED de notificação acende e o buzzer toca até alguém pegar. No app a dose fica **LIBERADA** e o estoque baixa 1.
7. Pegue o comprimido do copo (o sensor IR vê a mão). O buzzer para e a dose vira **RETIRADA** no histórico, e a próxima dose é agendada.
8. Teste de queda: desligue o Wi-Fi do roteador, espere uma dose ser liberada, religue. O evento chega
   sozinho e aparece no histórico.
9. Não retire uma dose: depois da tolerância, o app mostra o alerta de **atraso**.

---

## 8. Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Serial: `MQTT falhou, estado -2` | Sem rede ou TLS recusado | Confira Wi-Fi e `MQTT_HOST`. Para isolar, troque `setCACert` por `rede.setInsecure()` só para testar |
| `estado 4` ou `5` | Usuário/senha errados ou sem permissão | Confira a credencial e a permissão `caresync/B8BB115B2960/#` no EMQX (Access Control) |
| Conecta mas nunca chega `doses` | Backend desligado/dormindo ou sem `MQTT_HOST` | Abra `/health`; veja nos logs do Render `Conectado ao broker MQTT` |
| Chega `erro` com `token invalido` | Token não bate com a série | Copie o token de novo no app. **Não troque** o `DEVICE_TOKEN_SECRET` no Render |
| Chega `erro` com `Dispositivo nao cadastrado` | Série do `config.h` diferente da cadastrada | Use exatamente a mesma série |
| Resposta de `doses` some / JSON cortado | Buffer pequeno | O firmware já usa `mqtt.setBufferSize(4096)`; aumente se tiver muitas doses |
| `REJEITADO` com motivo "Dose nao esta programada" | Evento para dose já resolvida | Normal depois de testes repetidos; o evento sai da fila |
| Horário errado no `ocorrido_em` | NTP ainda não sincronizou | O firmware só manda `ocorrido_em` depois do NTP. O servidor usa a hora em que recebe |

---

## 9. Limitações conhecidas e próximos passos

- O servidor grava a liberação e a retirada com a hora em que **recebe** o evento (as procedures usam
  `now()`). O `ocorrido_em` serve só para a ordem.
- O sensor IR confirma que alguém pôs a mão no copo, não que o comprimido saiu. É a mesma limitação do
  protótipo; um sensor de peso daria a confirmação completa.
- O status `offline` do last will só é registrado no log. O app continua marcando OFFLINE depois de
  5 minutos sem contato, como no HTTP.
- O token do ESP32 vai dentro do JSON. Por isso cada dispensador precisa de credencial própria no
  broker, limitada ao seu tópico (etapa 2), e a conexão é sempre TLS (8883).
- O firmware MQTT ainda não foi gravado na placa real (a lógica de hardware veio do protótipo 4.0, que já funciona): espere ajustar o nível do sensor IR (`IR_ATIVO`) e os pulsos do servo.
