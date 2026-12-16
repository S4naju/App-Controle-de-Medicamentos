# Care Sync – Banco de Dados NoSQL (APD4)

Solução NoSQL **orientada a documentos** com **MongoDB 8**, complementar e integrada à base
relacional da APD1 (PostgreSQL no Supabase). Documentação técnica completa:
[`docs/APD4-banco-nosql.md`](../../docs/APD4-banco-nosql.md).

![Modelo de documentos](modelo_documentos.png)

## Coleções

| Coleção | Abordagem | O que guarda |
|---|---|---|
| `prontuarios` | 1 – mapeamento do relacional | 1 documento por paciente com responsável, dispensador vinculado e a lista de medicamentos, cada um com seus tratamentos e o abastecimento atual do compartimento |
| `dispensacoes` | 1 – mapeamento do relacional | 1 documento por dose, com cópia resumida do paciente e do medicamento e os alertas (com as visualizações) aninhados |
| `telemetria_ambiente` | 2 – dado novo | Série temporal com temperatura, umidade e índice UV enviados pelo ESP32 a cada 60 s; as leituras expiram sozinhas após 90 dias |

## Arquivos

| Arquivo | Função |
|---|---|
| `01_criacao_colecoes.js` | Cria as 3 coleções com validação `$jsonSchema`, índices e a coleção de série temporal (idempotente) |
| `02_insercao_dados.js` | Carga de demonstração (6 pacientes, 32 dispensações, 288 leituras) usando os mesmos UUIDs da APD1 |
| `03_operacoes_crud.js` | Operações CRUD contextualizadas (C1–C5, R1–R8, U1–U5, D1–D4) |
| `sincronizar_postgres_mongo.py` | Lê as tabelas do PostgreSQL/Supabase e grava `prontuarios` e `dispensacoes` (upsert idempotente) |
| `executar_tudo.sh` | Roda 01 → 02 → 03 e grava a saída em `evidencias/` |
| `evidencias/` | Saídas reais das execuções e exemplos de documentos |
| `modelo_documentos.png` | Diagrama da estrutura dos documentos |

## Como executar

Pré‑requisitos: [`mongosh`](https://www.mongodb.com/try/download/shell) e um MongoDB 7+
(MongoDB Atlas gratuito M0 ou local). Para a sincronização: Python 3.11+.

### 1. Criar o banco no MongoDB Atlas (gratuito)

1. Em <https://cloud.mongodb.com> crie um cluster **M0 (Free)**.
2. Em **Database Access** crie um usuário com papel *readWrite* no banco `caresync`.
   Para o professor, crie outro usuário só com papel *read*.
3. Em **Network Access** libere o seu IP (ou `0.0.0.0/0` só durante a apresentação).
4. Em **Connect → Shell** copie a URI `mongodb+srv://...`.

A URI tem senha: **não** coloque no GitHub. Passe na linha de comando ou numa variável de ambiente.

### 2. Rodar os scripts

```bash
# na raiz do repositório
mongosh "$MONGODB_URI" --file database/nosql/01_criacao_colecoes.js
mongosh "$MONGODB_URI" --file database/nosql/02_insercao_dados.js
mongosh "$MONGODB_URI" --file database/nosql/03_operacoes_crud.js

# ou tudo de uma vez, salvando as evidências:
./database/nosql/executar_tudo.sh "$MONGODB_URI"
```

O nome do banco é `caresync`; para usar outro, defina `MONGODB_DB`.
Também dá para colar o conteúdo dos scripts no *mongosh* embutido do MongoDB Compass ou do Atlas.

### 3. (Opcional) Sincronizar a partir do Supabase

```bash
pip install -r database/nosql/requirements.txt
export DATABASE_URL="postgresql://..."    # a mesma do backend/.env
export MONGODB_URI="mongodb+srv://..."
python database/nosql/sincronizar_postgres_mongo.py
```

Use **ou** a carga de demonstração (`02`) **ou** a sincronização: as duas usam os mesmos `_id`,
então a sincronização atualiza os pacientes 1 a 6 e acrescenta os demais.
