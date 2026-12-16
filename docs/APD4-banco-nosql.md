# Documentação técnica – Banco de Dados NoSQL (APD4, antiga APD6)

> Texto da **seção 5 – Solução de Banco de Dados NoSQL** da *Documentação Técnica do Projeto
> Integrador* (`docs/Documentação de BDII.docx .pdf`), já no formato do template.
> Artefatos: [`database/nosql/`](../database/nosql/).

**Identificação – SGBD NoSQL e ambiente:** MongoDB 8 (modelo orientado a documentos), hospedado no
MongoDB Atlas (cluster gratuito M0); scripts em `mongosh` e sincronização em Python (`pymongo`).

**Controle de versões:** 1.1 · 16/12/2026 · APD4 · Equipe Care Sync · Inclusão da seção 5 (banco NoSQL
em MongoDB: coleções, scripts de criação, carga, CRUD, sincronização com o PostgreSQL e evidências).

---

## 5. Solução de Banco de Dados NoSQL

### 5.1 Módulo escolhido e justificativa do modelo NoSQL

Foram escolhidos dois conjuntos de dados do Care Sync, um para cada abordagem proposta:

**Abordagem 1 – Prontuário de medicação e histórico de dispensações (mapeamento do relacional).**
Na base relacional, para mostrar a tela de um paciente o aplicativo precisa juntar oito tabelas
(`paciente`, `usuario`, `vinculo_dispositivo`, `dispositivo`, `medicamento`, `tratamento`,
`abastecimento` e `compartimento`); o histórico de doses junta mais três (`dispensacao`, `alerta`,
`alerta_visualizacao`). Esses dados são sempre lidos juntos e pertencem a um único paciente, o que
combina com o modelo orientado a documentos: o relacionamento 1:N paciente → medicamentos → tratamentos
vira listas aninhadas num só documento (`prontuarios`), e o relacionamento 1:N dispensação → alertas
e o N:N alerta ↔ usuário (visualizações) viram listas dentro de cada dispensação (`dispensacoes`).
Uma única leitura devolve tudo, sem JOIN.

**Abordagem 2 – Telemetria do ambiente de armazenamento (dado complementar).**
O ESP32 envia temperatura, umidade e índice UV a cada 60 s (tópico MQTT `caresync/MAC/telemetria`),
mas o backend guardava só a última leitura em memória: não havia tabela para o histórico. Como o
projeto exige que os medicamentos fiquem fora da embalagem em condições adequadas de conservação,
esse histórico é importante. São muitas gravações pequenas, só de inserção e com prazo de validade,
o caso típico de uma **coleção de série temporal** do MongoDB, que compacta as leituras e apaga
sozinha as que passam de 90 dias (TTL).

**Benefícios:** leitura do prontuário e do histórico em uma única consulta; esquema flexível (um
paciente pode ter qualquer número de medicamentos e tratamentos); série temporal nativa com expiração
automática; e a validação `$jsonSchema` mantém as regras do relacional (UUID, MAC, enums de status,
quantidades não negativas, retirada confirmada exige data).

**Relação com a base relacional:** o PostgreSQL/Supabase continua sendo a base principal e
transacional. O MongoDB é uma base de leitura complementar: cada documento usa como `_id` o mesmo UUID
da linha de origem (`prontuarios._id = paciente.id_paciente`, `dispensacoes._id =
dispensacao.id_dispensacao`) e o script `sincronizar_postgres_mongo.py` copia os dados do PostgreSQL
para o MongoDB com *upsert* (rodar de novo atualiza, não duplica).

### 5.2 Tecnologia, ambiente e estrutura dos dados

| Item | Descrição |
|---|---|
| SGBD NoSQL / modelo / versão | MongoDB 8 (testado na 8.3.18) · modelo orientado a documentos (BSON) · coleção de série temporal para a telemetria |
| Ambiente e ferramentas | MongoDB Atlas (cluster gratuito M0) ou MongoDB local; `mongosh` 2.x para os scripts `.js`; MongoDB Compass para visualização; Python 3.11+ com `pymongo` e `psycopg` para a sincronização com o Supabase |
| Coleções / documentos / chaves | Banco `caresync`. **`prontuarios`**: `_id` = id_paciente; subdocumentos `responsavel`, `dispositivo`; arrays `medicamentos[]` → `tratamentos[]` + `abastecimento`, e `alertas[]`. **`dispensacoes`**: `_id` = id_dispensacao; referências estendidas `paciente` e `medicamento`; array `alertas[]` → `visualizacoes[]`. **`telemetria_ambiente`** (time series): `timeField` `medido_em`, `metaField` `dispositivo {mac_address, id_dispositivo}`, medidas `temperatura`, `umidade`, `uv_index`, expiração de 90 dias. Índices: responsável, MAC único, limite de armazenamento, nome do medicamento, histórico por paciente, chave de evento única, prazo pendente e MAC + data na telemetria |
| Relação / integração com a base relacional | Mesmos UUIDs das tabelas da APD1; carga a partir do PostgreSQL por `sincronizar_postgres_mongo.py` (lê 8 consultas, monta os documentos e grava com `ReplaceOne(upsert=True)`); a telemetria liga‑se à tabela `dispositivo` por `id_dispositivo` e `mac_address` |

![Estrutura dos documentos](../database/nosql/modelo_documentos.png)

```mermaid
flowchart LR
  subgraph pg["PostgreSQL / Supabase"]
    paciente --- medicamento --- tratamento
    medicamento --- abastecimento --- compartimento
    paciente --- vinculo_dispositivo --- dispositivo
    tratamento --- dispensacao --- alerta --- alerta_visualizacao
  end
  subgraph mongo["MongoDB"]
    prontuarios
    dispensacoes
    telemetria_ambiente
  end
  paciente & medicamento & tratamento & abastecimento & dispositivo -- sincronizar_postgres_mongo.py --> prontuarios
  dispensacao & alerta & alerta_visualizacao -- sincronizar_postgres_mongo.py --> dispensacoes
  ESP32 -- MQTT caresync/MAC/telemetria --> telemetria_ambiente
```

### 5.3 Operações de armazenamento, CRUD e consultas

Script das operações: [`database/nosql/03_operacoes_crud.js`](../database/nosql/03_operacoes_crud.js)
(criação: [`01_criacao_colecoes.js`](../database/nosql/01_criacao_colecoes.js); carga:
[`02_insercao_dados.js`](../database/nosql/02_insercao_dados.js); sincronização:
[`sincronizar_postgres_mongo.py`](../database/nosql/sincronizar_postgres_mongo.py)).

| ID / operação | Finalidade e dados envolvidos | Script/código no GitHub | Resultado esperado |
|---|---|---|---|
| C1 – `insertOne` | Cadastrar paciente com dispensador e primeiro medicamento (`prontuarios`) | `03_operacoes_crud.js` (C1) | Documento inserido com `_id` = UUID do paciente |
| C2 – `updateOne` + `$push` | Adicionar novo medicamento, tratamento e abastecimento ao prontuário | `03_operacoes_crud.js` (C2) | `modifiedCount: 1`; prontuário com 2 medicamentos |
| C3 – `insertOne` | Registrar a liberação de uma dose pelo ESP32 (`dispensacoes`, status LIBERADA) | `03_operacoes_crud.js` (C3) | Dispensação inserida |
| C4 – `insertMany` | Gravar leituras de temperatura/umidade/UV recebidas via MQTT (`telemetria_ambiente`) | `03_operacoes_crud.js` (C4) | 3 leituras inseridas |
| C5 – validação | Tentar inserir prontuário com MAC e status inválidos | `03_operacoes_crud.js` (C5) | Rejeitado com erro 121 *Document failed validation* |
| R1 – `findOne` + projeção | Consultar o prontuário de um paciente | `03_operacoes_crud.js` (R1) | Nome, responsável, MAC e medicamentos do paciente |
| R2 – `aggregate` | Regra dos 7 dias: medicamentos vencidos ou que vencem em 24 h | `03_operacoes_crud.js` (R2) | Lista com paciente, medicamento, compartimento e horas restantes |
| R3 – `find` + `$regex` | Buscar pacientes que usam um medicamento pelo nome | `03_operacoes_crud.js` (R3) | Pacientes que usam “Losartana” |
| R4 – `find` + `sort/limit` | Histórico das 5 últimas doses de um paciente, sem JOIN | `03_operacoes_crud.js` (R4) | 5 dispensações em ordem decrescente |
| R5 – `aggregate` | Taxa de adesão por paciente (retiradas ÷ programadas) | `03_operacoes_crud.js` (R5) | Percentual de adesão, atrasos e falhas por paciente |
| R6 – `aggregate` | Alertas ainda não visualizados pelo responsável | `03_operacoes_crud.js` (R6) | Lista de alertas pendentes |
| R7 – `aggregate` na série temporal | Condições de conservação nas últimas 24 h por dispensador | `03_operacoes_crud.js` (R7) | Média/máximo por MAC; alerta de umidade > 70 % |
| R8 – `aggregate` | Compartimentos com estoque baixo (≤ 10 unidades) | `03_operacoes_crud.js` (R8) | Lista de medicamentos a repor |
| U1 – `updateOne` + `$set`/`$inc` com `arrayFilters` | Sensor confirmou a retirada: status RETIRADA, baixa de estoque e próxima dose | `03_operacoes_crud.js` (U1) | Status RETIRADA; estoque 14 → 13 |
| U2 – `updateOne` em array aninhado | Pausar um tratamento | `03_operacoes_crud.js` (U2) | `estado_contagem: PAUSADO`, `ativo: false` |
| U3 – `updateOne` com operador posicional `$` | Reabastecer compartimento vencido e renovar o prazo de 7 dias | `03_operacoes_crud.js` (U3) | Novo abastecimento com limite = hoje + 7 dias |
| U4 – `updateOne` + `$addToSet` | Marcar alerta como visualizado | `03_operacoes_crud.js` (U4) | Visualização adicionada ao alerta |
| U5 – `updateOne` | Dispensador voltou a se comunicar (ONLINE) | `03_operacoes_crud.js` (U5) | `status_conexao: ONLINE` |
| D1 – `updateOne` + `$pull` | Remover medicamento suspenso do prontuário | `03_operacoes_crud.js` (D1) | Medicamento removido do array |
| D2 – `deleteMany` | Excluir dispensações com FALHA já auditadas de um paciente | `03_operacoes_crud.js` (D2) | `deletedCount: 1` |
| D3 – `deleteOne` + `deleteMany` | Desligar paciente: apagar prontuário e histórico (cascata pela aplicação) | `03_operacoes_crud.js` (D3) | Prontuário e dispensações apagados |
| D4 – `deleteMany` + TTL | Apagar telemetria de dispensador descadastrado; demais leituras expiram em 90 dias | `03_operacoes_crud.js` (D4) | `deletedCount: 3` |
| S1 – sincronização | Copiar as tabelas da APD1 do PostgreSQL para o MongoDB | `sincronizar_postgres_mongo.py` | 20 prontuários e 20 dispensações; 2ª execução não duplica |

### 5.4 Testes, resultados e evidências da APD4

Ambiente do teste: MongoDB 8.3.18 local e `mongosh` 2.x em 16/12/2026; a sincronização foi testada
contra um PostgreSQL 16 carregado com `Criacao_Tabelas.sql` e `Insercao_Dados.sql` da APD1. As saídas
completas estão em [`database/nosql/evidencias/`](../database/nosql/evidencias/).

| Teste / operação | Resultado obtido | Evidência / link |
|---|---|---|
| Criação das coleções, validadores e índices | 3 coleções criadas (`telemetria_ambiente` como *timeseries*), 12 índices (incluindo os de `_id` e o automático da série temporal) | `evidencias/01_criacao_colecoes.txt` |
| Carga de dados | 6 prontuários, 32 dispensações e 288 leituras de telemetria inseridos | `evidencias/02_insercao_dados.txt` |
| Inserção (C1–C4) e validação (C5) | Inserções confirmadas; documento inválido rejeitado com código 121 nos campos `mac_address` e `status_conexao` | `evidencias/03_operacoes_crud.txt` |
| Consultas (R1–R8) | Regra dos 7 dias encontrou 1 medicamento vencido e 2 vencendo em 24 h; adesão de 50 % a 100 % por paciente; dispensador `24:6F:28:00:00:04` com 41 leituras de umidade acima de 70 % | `evidencias/03_operacoes_crud.txt` |
| Atualizações (U1–U5) | Todas com `matchedCount: 1` e `modifiedCount: 1`; estoque baixou de 14 para 13 após a retirada | `evidencias/03_operacoes_crud.txt` |
| Exclusões (D1–D4) | Medicamento removido; 1 dispensação com falha, o prontuário de teste e 3 leituras apagados; contagem final 6 / 31 / 288 | `evidencias/03_operacoes_crud.txt` |
| Sincronização PostgreSQL → MongoDB | 1ª execução: 20 + 20 documentos inseridos, todos aprovados pelo validador; 2ª execução: 0 inseridos (idempotente) | `evidencias/04_sincronizacao_postgres.txt` |
| Exemplos de documentos | Um documento de cada coleção em Extended JSON | `evidencias/exemplos_documentos.json` |

---

## 7. Organização dos artefatos (linha da APD4/APD6)

| APD | Pasta/arquivos no GitHub | Instruções de execução / verificação |
|---|---|---|
| APD6 (APD4) | `database/nosql/` (scripts `01`–`03`, `sincronizar_postgres_mongo.py`, `executar_tudo.sh`, `evidencias/`, `modelo_documentos.png`) e `docs/APD4-banco-nosql.md` | `mongosh "<URI>" --file` em `01`, `02` e `03`, nessa ordem, ou `./database/nosql/executar_tudo.sh "<URI>"`. Passo a passo em `database/nosql/README.md`. O professor recebe um usuário só de leitura no Atlas, enviado por canal privado |
