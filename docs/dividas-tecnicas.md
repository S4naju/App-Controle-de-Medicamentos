# Dívidas Técnicas

Esta página lista as dívidas técnicas (DT) identificadas ao longo do projeto Care Sync, intencionais (assumidas pela equipe para cumprir prazos) e não intencionais (percebidas depois, em etapas posteriores). Cada dívida tem uma tarefa no quadro Kanban do projeto, marcada com a etiqueta `divida-tecnica`.

- **Quadro Kanban:** [GitHub Projects](https://github.com/users/S4naju/projects/8/views/1)
- **Todas as tarefas de DT:** [issues com a etiqueta divida-tecnica](https://github.com/S4naju/App-Controle-de-Medicamentos/issues?q=label%3Adivida-tecnica)
- **Pagamento das dívidas no código:** PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63)

## Como classificamos

| Campo | Valores |
|---|---|
| Tipo | Requisitos, Documentação, Design/modelagem (C4), Arquitetura, Código, Banco de dados, Testes, Processo |
| Origem | **Intencional** (a equipe sabia e aceitou para entregar a tempo) ou **Não intencional** (percebida depois) |
| Situação | **Pendente**, **Tratamento em andamento**, **Tratada** (paga) |

## Resumo

| Situação | Quantidade |
|---|---|
| Pendente | 9 |
| Tratada | 5 |
| Tratamento em andamento | 3 |
| **Total** | **17** |

| Tipo | Quantidade |
|---|---|
| Requisitos | 2 |
| Documentação | 2 |
| Design/modelagem | 1 |
| Arquitetura | 2 |
| Código | 5 |
| Testes | 2 |
| Banco de dados | 2 |
| Processo | 1 |

## Lista de dívidas técnicas

| ID | Dívida | Tipo | Origem | Situação | Tarefa (Kanban) |
|---|---|---|---|---|---|
| DT-01 | Atualizar RF03 e HU09: retirada é detectada por sensor IR, não por sensor de peso | Requisitos | Não intencional | Pendente | [#46](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/46) |
| DT-02 | Registrar a troca do backend C#/ASP.NET por Python/FastAPI | Requisitos | Intencional | Tratamento em andamento | [#47](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/47) |
| DT-03 | Atualizar a Wiki (Home, Arquitetura, Release 1) para FastAPI + MQTT/EMQX | Documentação | Não intencional | Tratamento em andamento | [#48](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/48) |
| DT-04 | Corrigir o README: pastas inexistentes e protocolo do ESP32 | Documentação | Não intencional | Tratada (PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63), aguardando merge) | [#49](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/49) |
| DT-05 | Atualizar o diagrama C4 de contêineres e criar o de componentes da API | Design/modelagem (C4) | Não intencional | Pendente | [#50](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/50) |
| DT-06 | Tirar o acesso ao banco das rotas de dispositivos e medicamentos | Arquitetura | Intencional | Pendente | [#51](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/51) |
| DT-07 | Cadastrar o dispensador numa única transação | Arquitetura / Banco de dados | Intencional | Pendente (reduzida) | [#52](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/52) |
| DT-08 | DEF-01: paciente novo fica órfão e se duplica quando o cadastro do dispensador falha | Código (defeito DEF-01) | Não intencional | Tratada (PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63), aguardando merge) | [#53](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/53) |
| DT-09 | DEF-02: validação de e-mail diferente no front e na API, com erro em inglês | Código (defeito DEF-02) | Não intencional | Tratada (PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63), aguardando merge) | [#54](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/54) |
| DT-10 | Remover o front antigo duplicado e arquivos de teste vazios | Código | Não intencional | Tratada (PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63), aguardando merge) | [#55](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/55) |
| DT-11 | Não devolver o texto interno das exceções no erro 500 | Código (segurança) | Intencional | Pendente | [#56](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/56) |
| DT-12 | Confirmar no firmware que a gaveta abriu (chave de fim de curso) | Código (firmware) | Intencional | Pendente | [#57](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/57) |
| DT-13 | Especificar casos de teste e automatizar testes do front (E2E) | Testes | Não intencional | Tratamento em andamento (PR [#45](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/45)) | [#58](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/58) |
| DT-14 | Executar e registrar os testes de hardware e de integração com o broker | Testes | Não intencional | Pendente | [#59](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/59) |
| DT-15 | Versionar as migrações do banco | Banco de dados | Intencional | Pendente | [#60](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/60) |
| DT-16 | Identificar o dispensador pelo MAC, com restrição de formato | Banco de dados | Não intencional | Tratada | [#61](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/61) |
| DT-17 | Atualizar o Kanban e padronizar as mensagens de commit | Processo (gestão e versionamento) | Não intencional | Pendente | [#62](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/62) |

## Detalhamento

### DT-01 — Atualizar RF03 e HU09: retirada é detectada por sensor IR, não por sensor de peso

- **Tipo:** Requisitos · **Origem:** Não intencional · **Situação:** Pendente · **Tarefa:** [#46](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/46)
- **Descrição:** RF03, RNF06 e os critérios de aceitação da HU09 na Wiki exigem um sensor de peso. O protótipo atual do firmware usa um sensor de presença infravermelho (IR) no copo de coleta e 2 gavetas com servo.
- **Evidência:** Wiki `Requisitos-e-Historias` (RF03, RNF06, HU09) × `firmware/care_sync_esp32/care_sync_esp32.ino` (sensor IR no pino 27).
- **Tratamento:** Reescrever RF03, RNF06 e os critérios da HU09 para "sensor de presença (IR) no copo de coleta" e registrar a mudança na página Riscos e Pendências.

### DT-02 — Registrar a troca do backend C#/ASP.NET por Python/FastAPI

- **Tipo:** Requisitos · **Origem:** Intencional · **Situação:** Tratamento em andamento · **Tarefa:** [#47](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/47)
- **Descrição:** O plano e a issue #10 previam a API em C#/ASP.NET Core. A equipe decidiu usar Python + FastAPI mas a decisão não foi registrada no controle de mudanças e a issue #10 continua aberta.
- **Evidência:** Issue #10; `backend/` em FastAPI; tabela "Registro de mudanças" da Wiki ainda com `[DATA]`/`[NOME]`.
- **Tratamento:** Registrar a decisão em Arquitetura e Decisões e em Riscos e Pendências (texto pronto na página Dívidas Técnicas) e fechar a issue #10 como substituída.

### DT-03 — Atualizar a Wiki (Home, Arquitetura, Release 1) para FastAPI + MQTT/EMQX

- **Tipo:** Documentação · **Origem:** Não intencional · **Situação:** Tratamento em andamento · **Tarefa:** [#48](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/48)
- **Descrição:** Home, Arquitetura e Decisões e Release 1 ainda descrevem o backend em C#/ASP.NET e dizem que a comunicação com o ESP32 "deverá ser confirmada". A implementação usa FastAPI e MQTT com TLS no broker EMQX.
- **Evidência:** Wiki `Home.md` linha 17, `Arquitetura-e-Decisoes.md` linhas 7, 14 e 21, `Release-1.md` linha 6.
- **Tratamento:** Trocar o texto pelo trecho corrigido da página Dívidas Técnicas (seção Correções prontas para a Wiki).

### DT-04 — Corrigir o README: pastas inexistentes e protocolo do ESP32

- **Tipo:** Documentação · **Origem:** Não intencional · **Situação:** Tratada (PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63), aguardando merge) · **Tarefa:** [#49](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/49)
- **Descrição:** O README citava as pastas `modelos/` e `tests/`, que não existem, omitia `firmware/` e `public/`, dizia que o ESP32 fala HTTPS/JSON (hoje é MQTT) e tinha itens da lista de pastas misturados na seção "Como rodar".
- **Evidência:** `README.md`, seções Principais tecnologias e Organização geral do repositório.
- **Tratamento:** README corrigido no PR de pagamento de dívidas.

### DT-05 — Atualizar o diagrama C4 de contêineres e criar o de componentes da API

- **Tipo:** Design/modelagem (C4) · **Origem:** Não intencional · **Situação:** Pendente · **Tarefa:** [#50](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/50)
- **Descrição:** O diagrama de contêineres (models/diagrama2.2.jpeg) mostra "HTTPS ou MQTT", sensor de peso e um contêiner "Serviço de Alertas" que não existe separado (os alertas rodam na API). Faltam o broker MQTT (EMQX) e o Supabase Auth. Não há diagrama de componentes (nível 3) da API, e o diagrama de contexto ainda tem a legenda-modelo ("Person name").
- **Evidência:** `models/diagrama2.1.png`, `models/diagrama2.2.jpeg`.
- **Tratamento:** Redesenhar o nível 2 com App PWA, API FastAPI, Broker EMQX, Dispensador ESP32, Supabase (Postgres + Auth); criar o nível 3 da API (rotas, serviços, ponte MQTT, repositório); remover a legenda-modelo.

### DT-06 — Tirar o acesso ao banco das rotas de dispositivos e medicamentos

- **Tipo:** Arquitetura · **Origem:** Intencional · **Situação:** Pendente · **Tarefa:** [#51](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/51)
- **Descrição:** Para entregar rápido, `routes/dispositivos.py` (18 acessos ao banco) e `routes/medicamentos.py` (13) consultam o banco direto, misturando o cliente Supabase e SQL com psycopg, enquanto outras rotas usam `services/`. Isso viola a separação de responsabilidades e dificulta testar as regras.
- **Evidência:** `backend/app/routes/dispositivos.py` (333 linhas), `backend/app/routes/medicamentos.py`.
- **Tratamento:** Mover as consultas para `dispositivo_service.py` e um `medicamento_service.py`, deixando nas rotas só HTTP (entrada, saída e status).

### DT-07 — Cadastrar o dispensador numa única transação

- **Tipo:** Arquitetura / Banco de dados · **Origem:** Intencional · **Situação:** Pendente (reduzida) · **Tarefa:** [#52](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/52)
- **Descrição:** O cadastro grava dispositivo, compartimentos, vínculo com o paciente e credencial em 4 chamadas separadas. Se uma falhar no meio, ficam dados pela metade. O PR de pagamento já evita o caso mais comum (MAC repetido) validando antes de gravar.
- **Evidência:** `backend/app/routes/dispositivos.py`, função `cadastrar`.
- **Tratamento:** Criar uma função SQL `cadastrar_dispositivo(...)` (ou usar uma conexão psycopg com `BEGIN/COMMIT`) e chamar uma vez só.

### DT-08 — DEF-01: paciente novo fica órfão e se duplica quando o cadastro do dispensador falha

- **Tipo:** Código (defeito DEF-01) · **Origem:** Não intencional · **Situação:** Tratada (PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63), aguardando merge) · **Tarefa:** [#53](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/53)
- **Descrição:** Com "+ Novo paciente", o app criava o paciente antes do dispensador. Se o dispensador falhasse (ex.: MAC já cadastrado), o paciente ficava sem dispensador e cada nova tentativa criava outro igual. Encontrado pelos testes E2E (CT16b).
- **Evidência:** `src/app/telas/EscolhaDispensador.jsx`, PR #45 (CT16b).
- **Tratamento:** O paciente novo agora vai no mesmo pedido (`nome_paciente`) e a API só o cria depois de validar o MAC. Teste `test_mac_repetido_nao_cria_paciente_novo`.

### DT-09 — DEF-02: validação de e-mail diferente no front e na API, com erro em inglês

- **Tipo:** Código (defeito DEF-02) · **Origem:** Não intencional · **Situação:** Tratada (PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63), aguardando merge) · **Tarefa:** [#54](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/54)
- **Descrição:** `ana@caresync` passava no campo do navegador, mas a API recusava e o app mostrava "value is not a valid email address". A API não tinha tratador para erros de validação (422). Encontrado pelos testes E2E (CT07b).
- **Evidência:** `backend/app/main.py`, `src/app/telas/Entrada.jsx`, PR #45 (CT07b).
- **Tratamento:** Novo `backend/app/validacao.py` traduz os erros 422 para português; a tela de cadastro valida o e-mail antes de enviar.

### DT-10 — Remover o front antigo duplicado e arquivos de teste vazios

- **Tipo:** Código · **Origem:** Não intencional · **Situação:** Tratada (PR [#63](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/63), aguardando merge) · **Tarefa:** [#55](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/55)
- **Descrição:** Depois da reestruturação do front em `src/app/`, ficou uma cópia antiga: `src/App.jsx` (611 linhas), `src/main.jsx`, `src/index.html`, um segundo `package.json`/`vite.config.js` e os arquivos vazios `src/teste.txt`, `src/testess.html` e `models/teste.txt`. Código morto confunde quem mantém o projeto.
- **Evidência:** Pasta `src/` na branch main.
- **Tratamento:** Arquivos removidos; o build (`npm run build`) continua passando.

### DT-11 — Não devolver o texto interno das exceções no erro 500

- **Tipo:** Código (segurança) · **Origem:** Intencional · **Situação:** Pendente · **Tarefa:** [#56](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/56)
- **Descrição:** Para depurar o deploy, o middleware de erros devolve ao cliente `Erro no servidor: <Tipo>: <mensagem>`, o que pode expor detalhes do banco e da infraestrutura.
- **Evidência:** `backend/app/main.py`, middleware `erros_inesperados`; teste `test_erro_inesperado_volta_como_json_com_cors`.
- **Tratamento:** Mostrar o detalhe só quando uma variável `DEBUG=true` estiver ligada; em produção, mensagem genérica com um código para procurar no log.

### DT-12 — Confirmar no firmware que a gaveta abriu (chave de fim de curso)

- **Tipo:** Código (firmware) · **Origem:** Intencional · **Situação:** Pendente · **Tarefa:** [#57](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/57)
- **Descrição:** O firmware assume que a gaveta sempre abre quando o servo é acionado. Se travar, o sistema registra a liberação mesmo assim.
- **Evidência:** `firmware/care_sync_esp32/care_sync_esp32.ino` linha 197 (`TODO`).
- **Tratamento:** Adicionar chave de fim de curso (ou ler o sensor IR) e publicar evento de falha quando a gaveta não abrir.

### DT-13 — Especificar casos de teste e automatizar testes do front (E2E)

- **Tipo:** Testes · **Origem:** Não intencional · **Situação:** Tratamento em andamento (PR [#45](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/45)) · **Tarefa:** [#58](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/58)
- **Descrição:** Até a Release 3 não havia casos de teste especificados nem teste automatizado do front; só testes unitários do backend.
- **Evidência:** Issues #35 e #31; ausência de `tests/e2e` na main.
- **Tratamento:** PR #45 adiciona plano e casos de teste (classes de equivalência e valores-limite), 43 casos Playwright e 29 testes unitários de valores-limite.

### DT-14 — Executar e registrar os testes de hardware e de integração com o broker

- **Tipo:** Testes · **Origem:** Não intencional · **Situação:** Pendente · **Tarefa:** [#59](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/59)
- **Descrição:** Os testes de detecção, sincronização e dispensação no dispensador real (issues #35 e #38) não têm roteiro nem evidência registrada. A ponte MQTT só tem testes unitários, sem teste com o broker EMQX.
- **Evidência:** Issues #35 e #38 abertas; `backend/tests/test_mqtt_bridge.py`.
- **Tratamento:** Escrever o roteiro (ligar, liberar dose, retirar, cair Wi-Fi e voltar), executar com o protótipo e anexar fotos/logs na Wiki.

### DT-15 — Versionar as migrações do banco

- **Tipo:** Banco de dados · **Origem:** Intencional · **Situação:** Pendente · **Tarefa:** [#60](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/60)
- **Descrição:** Os scripts SQL são aplicados à mão no SQL Editor do Supabase. Mudanças de esquema (ex.: `Migracao_MAC.sql`) dependem de alguém lembrar de rodar, e não há como saber qual versão está no banco.
- **Evidência:** Pasta `database/`, comentário no topo de `Migracao_MAC.sql`.
- **Tratamento:** Adotar a pasta `supabase/migrations` (Supabase CLI) com arquivos numerados, ou uma tabela `versao_esquema`.

### DT-16 — Identificar o dispensador pelo MAC, com restrição de formato

- **Tipo:** Banco de dados · **Origem:** Não intencional · **Situação:** Tratada · **Tarefa:** [#61](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/61)
- **Descrição:** O dispensador era identificado por um número de série digitado (ex.: CS-00001-BR), que o ESP32 não conhece. Isso impedia associar o aparelho real ao cadastro.
- **Evidência:** `database/Migracao_MAC.sql`, `database/Criacao_Tabelas.sql` (CHECK do formato do MAC e UNIQUE).
- **Tratamento:** Coluna renomeada para `mac_address`, com `CHECK` de formato `AA:BB:CC:DD:EE:FF` e `UNIQUE`; tabela `dispositivo_detectado` para o anúncio do ESP32.

### DT-17 — Atualizar o Kanban e padronizar as mensagens de commit

- **Tipo:** Processo (gestão e versionamento) · **Origem:** Não intencional · **Situação:** Pendente · **Tarefa:** [#62](https://github.com/S4naju/App-Controle-de-Medicamentos/issues/62)
- **Descrição:** As 38 issues continuam abertas, inclusive as já concluídas (#8 DDL, #13 README, #14 Wiki), algumas sem release (#26) e sem responsável. Muitos commits têm mensagens genéricas ("atualizando o arquivo"), o que dificulta rastrear mudanças.
- **Evidência:** Aba Issues e quadro Kanban; `git log`.
- **Tratamento:** Revisar o quadro (fechar o que está pronto, marcar release e responsável) e combinar um padrão de commit (ex.: `tipo: o que mudou`).

## Correções prontas para a Wiki (DT-02 e DT-03)

Trechos para substituir nas páginas desatualizadas.

**Home → Solução proposta**, troque a linha do backend por:

> - **Backend:** Python + FastAPI (API REST), com ponte MQTT para o dispensador.
> - **Comunicação com o dispensador:** MQTT com TLS no broker EMQX (tópicos em `docs/integracao-mqtt-esp32.md`).

**Arquitetura e Decisões**, troque o diagrama e a tabela por:

```mermaid
flowchart LR
    A[App PWA - React] <-->|HTTPS/JSON| B[API FastAPI]
    B <-->|SQL / PostgREST| C[(Supabase: PostgreSQL + Auth)]
    B <-->|MQTT + TLS| D[Broker EMQX]
    D <-->|MQTT + TLS| E[Dispensador ESP32]
```

| Camada | Tecnologia |
|---|---|
| Front-end | React + Vite (PWA) |
| Backend | Python + FastAPI |
| Banco e autenticação | PostgreSQL e Auth no Supabase |
| Mensageria | MQTT com TLS (EMQX) |
| Firmware | C++ (Arduino) no ESP32 |

**Riscos e Pendências → Registro de mudanças**, acrescente:

| Data | Mudança | Motivo | Responsável |
|---|---|---|---|
| (data da decisão) | Backend trocado de C#/ASP.NET Core para Python/FastAPI | (preencher o motivo) | Equipe |
| (data da decisão) | Retirada detectada por sensor de presença IR no lugar do sensor de peso | (preencher o motivo) | Equipe de IoT |
| 16/12/2026 | Criada a página Dívidas Técnicas e as tarefas `divida-tecnica` no Kanban | Atividade de gestão de DT | Equipe |

**Release 1**, troque "Configurar o backend em C# / ASP.NET Core." por "Configurar o backend em Python/FastAPI (substituiu C#/ASP.NET, ver DT-02)."
