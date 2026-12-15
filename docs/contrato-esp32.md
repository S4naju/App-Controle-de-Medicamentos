# Contrato entre o dispensador (ESP32) e a API Care Sync

Este documento é para quem programa o firmware. A API é HTTP/JSON sobre HTTPS.

- **URL base**: a URL publicada no Render, por exemplo `https://care-sync-api.onrender.com`.
- **Documentação interativa**: `GET /docs` (Swagger), seção **ESP32**.
- Todas as datas são ISO 8601 em UTC (ex.: `2026-12-14T11:00:00Z`).

## Identificação: o MAC do ESP32

O dispensador é reconhecido pelo **MAC address do ESP32** (`WiFi.macAddress()`), que vem de fábrica
e não muda. O IP não serve como identificação porque o roteador pode trocá-lo (DHCP) e, visto da
internet, todos os aparelhos da mesma casa têm o mesmo IP público. O IP é enviado só como
informação, no anúncio.

A API aceita o MAC em qualquer formato comum (`A4:CF:12:3B:9E:01`, `a4-cf-12-3b-9e-01`,
`a4cf123b9e01`) e guarda sempre como `AA:BB:CC:DD:EE:FF`.

## 0. Anúncio ao ligar (sem token)

`POST /esp32/anuncio`

```json
{ "mac": "A4:CF:12:3B:9E:01", "ip": "192.168.0.15" }
```

O ESP32 manda isso ao conectar no Wi-Fi. Se o aparelho ainda não estiver cadastrado, ele aparece
na tela de cadastro do app (lista "ESP32 ligados perto de você") durante 10 minutos. Se já estiver
cadastrado, o app atualiza o "último IP".

Resposta: `{ "mac_address": "A4:CF:12:3B:9E:01", "cadastrado": false }`

## Autenticação (todas as outras rotas)

Toda requisição do ESP32 envia dois cabeçalhos:

| Cabeçalho        | Valor                                                                 |
|------------------|-----------------------------------------------------------------------|
| `X-Device-Mac`   | MAC do ESP32 (ex.: `A4:CF:12:3B:9E:01`)                               |
| `X-Device-Token` | Token mostrado no app ao cadastrar o dispensador (64 caracteres hex)  |

O proprietário pode ver o token de novo no app (ou em `GET /dispositivos/{id}/token`).
Resposta `401` = MAC ou token inválidos.

## 1. Consultar doses (a cada ~30 s)

`GET /esp32/doses?janela_minutos=60`

Também serve de heartbeat: marca o dispensador como ONLINE. Sem contato por 5 minutos, o app mostra OFFLINE e gera alerta.

```json
{
  "agora": "2026-12-14T11:00:05Z",
  "doses": [
    {
      "id_dispensacao": "6f1c...",
      "data_hora_programada": "2026-12-14T11:00:00Z",
      "quantidade_dose": 1,
      "numero_compartimento": 2,
      "nome_medicamento": "Losartana",
      "dosagem": "50 mg",
      "liberar_agora": true
    }
  ],
  "aguardando_retirada": [
    { "id_dispensacao": "a2b9...", "status": "LIBERADA", "prazo_retirada": "2026-12-14T08:30:00Z", "numero_compartimento": 1 }
  ],
  "comandos": [
    { "id_comando": "9c0e...", "tipo": "TESTAR_ALARME", "numero_compartimento": 2, "motivo": "Teste pelo app" }
  ]
}
```

- `liberar_agora: true`: tocar buzzer/LED (RF02) e destravar o `numero_compartimento` (RF04).
- Doses com `liberar_agora: false` vencem dentro da janela; o ESP32 pode guardá-las para funcionar se a conexão cair.
- `comandos`: pedidos feitos no app. `TESTAR_ALARME` = tocar o buzzer e piscar o LED por alguns segundos (se vier `numero_compartimento`, piscar o LED daquela gaveta). Cada comando chega uma única vez.

## 2. Enviar eventos

`POST /esp32/eventos`

```json
{
  "eventos": [
    { "chave_evento": "A4CF123B9E01-000123", "tipo": "LIBERACAO", "id_dispensacao": "6f1c...", "ocorrido_em": "2026-12-14T11:00:06Z" },
    { "chave_evento": "A4CF123B9E01-000124", "tipo": "RETIRADA",  "id_dispensacao": "6f1c...", "ocorrido_em": "2026-12-14T11:03:40Z" }
  ]
}
```

| `tipo`              | Quando enviar                                              | O que o servidor faz                                                     |
|---------------------|------------------------------------------------------------|--------------------------------------------------------------------------|
| `LIBERACAO`         | Compartimento destravado                                   | `sp_registrar_dispensacao`: baixa o estoque, status `LIBERADA`. Sem estoque: `FALHA` + alerta (RN02) |
| `RETIRADA`          | Sensor de presença IR viu o paciente pegar o remédio (RF03) | `sp_confirmar_retirada_sensor`: `RETIRADA` ou `RETIRADA_COM_ATRASO`, e agenda a próxima dose |
| `FALHA_DISPENSACAO` | O servo não conseguiu destravar                            | Status `FALHA` + alerta ao cuidador                                      |
| `FALHA_SENSOR`      | Sensor de retirada com defeito, ex.: IR sempre bloqueado (`id_dispensacao` opcional) | Alerta ao cuidador                                                   |

Campo opcional `detalhe` (texto até 500 caracteres) vai junto no alerta.

**Resposta**: um resultado por evento, na ordem cronológica de `ocorrido_em`:

```json
[
  { "chave_evento": "A4CF123B9E01-000123", "resultado": "PROCESSADO", "status_dispensacao": "LIBERADA", "motivo": null },
  { "chave_evento": "A4CF123B9E01-000124", "resultado": "PROCESSADO", "status_dispensacao": "RETIRADA", "motivo": null }
]
```

- `PROCESSADO` ou `DUPLICADO`: o ESP32 pode apagar o evento da memória.
- `REJEITADO`: o servidor não aceitou (ex.: dose não está programada). Ver `motivo`. Não reenviar.
- Erro de rede ou `5xx`: manter o evento e reenviar depois (HU05).

### Regras para a `chave_evento`

- Única por evento e **estável**: o reenvio do mesmo evento usa a mesma chave. Sugestão: `MAC-contador` (ex.: `A4CF123B9E01-000123`), com contador gravado na memória não volátil (RNF03).
- Reenviar um evento já processado não duplica nada (RNF12).

## 3. Sensores da câmara (UV, umidade, temperatura)

`POST /esp32/telemetria` a cada ~1 minuto (envie só os sensores que existirem; o protótipo 4.0 não tem nenhum e não envia):

```json
{ "uv_index": 0.0, "umidade": 41.5, "temperatura": 23.8 }
```

O app mostra os valores na tela do dispositivo e destaca em amarelo UV ≥ 1, umidade ≥ 60% ou temperatura ≥ 30 °C.
As leituras ficam na memória do servidor (não vão para o banco).

## 4. Heartbeat (opcional)

`POST /esp32/heartbeat` → `{ "ok": true, "agora": "..." }`. Útil para acertar o relógio do ESP32. O `GET /esp32/doses` já faz o mesmo papel.

## Limitações conhecidas

- O servidor registra a liberação e a retirada com a hora em que **recebe** o evento (as procedures usam `now()`). Eventos enviados com atraso ficam com o horário do envio; o `ocorrido_em` serve só para a ordenação.
- Além do HTTP, as mesmas operações funcionam por MQTT (RNF01/RNF16). Tópicos e passo a passo em `docs/integracao-mqtt-esp32.md`.
