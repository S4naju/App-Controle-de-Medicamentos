// =====================================================================
// Care Sync - APD4 (Banco de Dados NoSQL) - 01: criacao das colecoes
// SGBD: MongoDB 8 (local ou MongoDB Atlas) | Modelo: orientado a documentos
//
// Como executar (mongosh):
//   mongosh "<SUA_URI_DO_ATLAS_OU_LOCAL>" --file database/nosql/01_criacao_colecoes.js
//
// O script e idempotente: apaga e recria as 3 colecoes do banco "caresync".
// Nao coloque usuario/senha neste arquivo; passe a URI na linha de comando.
// =====================================================================

const NOME_BANCO = process.env.MONGODB_DB || 'caresync'; // nome do banco pode vir da variavel MONGODB_DB
db = db.getSiblingDB(NOME_BANCO);

const UUID_REGEX = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
const MAC_REGEX = '^([0-9A-F]{2}:){5}[0-9A-F]{2}$';

for (const nome of ['prontuarios', 'dispensacoes', 'telemetria_ambiente']) {
  if (db.getCollectionNames().includes(nome)) db.getCollection(nome).drop();
}

// ---------------------------------------------------------------------
// 1) prontuarios  (Abordagem 1 - mapeamento da base relacional)
//    1 documento por paciente. Junta as tabelas paciente, usuario,
//    vinculo_dispositivo + dispositivo, medicamento (1:N), tratamento (1:N)
//    e abastecimento + compartimento. _id = id_paciente do PostgreSQL.
// ---------------------------------------------------------------------
db.createCollection('prontuarios', {
  validationLevel: 'strict',
  validationAction: 'error',
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['_id', 'nome', 'responsavel', 'medicamentos', 'data_cadastro'],
      properties: {
        _id: { bsonType: 'string', pattern: UUID_REGEX, description: 'id_paciente (PostgreSQL)' },
        nome: { bsonType: 'string', minLength: 2, maxLength: 150 },
        data_nascimento: { bsonType: ['date', 'null'] },
        data_cadastro: { bsonType: 'date' },
        atualizado_em: { bsonType: 'date' },
        responsavel: {
          bsonType: 'object',
          required: ['id_usuario', 'nome'],
          properties: {
            id_usuario: { bsonType: 'string', pattern: UUID_REGEX },
            nome: { bsonType: 'string' }
          }
        },
        dispositivo: {
          bsonType: ['object', 'null'],
          required: ['id_dispositivo', 'mac_address', 'status_conexao'],
          properties: {
            id_dispositivo: { bsonType: 'string', pattern: UUID_REGEX },
            mac_address: { bsonType: 'string', pattern: MAC_REGEX },
            status_conexao: { enum: ['ONLINE', 'OFFLINE'] },
            ultimo_contato: { bsonType: ['date', 'null'] },
            vinculado_em: { bsonType: 'date' }
          }
        },
        alertas: {
          bsonType: 'array',
          description: 'alertas que nao pertencem a uma dispensacao (ex.: PRAZO_ARMAZENAMENTO, ESTOQUE_BAIXO)',
          items: {
            bsonType: 'object',
            required: ['id_alerta', 'tipo', 'mensagem', 'data_hora'],
            properties: {
              id_alerta: { bsonType: 'string', pattern: UUID_REGEX },
              tipo: { enum: ['ATRASO_RETIRADA', 'ESTOQUE_BAIXO', 'FALHA_DISPENSACAO', 'PRAZO_ARMAZENAMENTO', 'FALHA_SENSOR', 'DISPOSITIVO_OFFLINE'] },
              mensagem: { bsonType: 'string' },
              data_hora: { bsonType: 'date' }
            }
          }
        },
        medicamentos: {
          bsonType: 'array',
          items: {
            bsonType: 'object',
            required: ['id_medicamento', 'nome', 'tratamentos'],
            properties: {
              id_medicamento: { bsonType: 'string', pattern: UUID_REGEX },
              nome: { bsonType: 'string', minLength: 1, maxLength: 180 },
              dosagem: { bsonType: ['string', 'null'] },
              instrucoes_armazenamento: { bsonType: ['string', 'null'] },
              tratamentos: {
                bsonType: 'array',
                items: {
                  bsonType: 'object',
                  required: ['id_tratamento', 'intervalo_minutos', 'quantidade_dose', 'estado_contagem', 'ativo'],
                  properties: {
                    id_tratamento: { bsonType: 'string', pattern: UUID_REGEX },
                    intervalo_minutos: { bsonType: 'int', minimum: 1 },
                    quantidade_dose: { bsonType: 'int', minimum: 1 },
                    tolerancia_retirada_minutos: { bsonType: 'int', minimum: 1 },
                    data_inicio: { bsonType: 'date' },
                    data_fim: { bsonType: ['date', 'null'] },
                    proxima_dose_em: { bsonType: ['date', 'null'] },
                    estado_contagem: {
                      enum: ['AGUARDANDO_INICIO', 'AGUARDANDO_RETIRADA', 'CONTANDO', 'BLOQUEADO', 'PAUSADO', 'FINALIZADO']
                    },
                    ativo: { bsonType: 'bool' }
                  }
                }
              },
              abastecimento: {
                bsonType: ['object', 'null'],
                required: ['id_abastecimento', 'numero_compartimento', 'quantidade_inicial', 'quantidade_atual', 'data_abastecimento', 'data_limite_armazenamento'],
                properties: {
                  id_abastecimento: { bsonType: 'string', pattern: UUID_REGEX },
                  numero_compartimento: { bsonType: 'int', minimum: 1 },
                  quantidade_inicial: { bsonType: 'int', minimum: 0 },
                  quantidade_atual: { bsonType: 'int', minimum: 0 },
                  data_abastecimento: { bsonType: 'date' },
                  data_limite_armazenamento: { bsonType: 'date', description: 'regra do projeto: no maximo 7 dias' }
                }
              }
            }
          }
        }
      }
    }
  }
});
db.prontuarios.createIndex({ 'responsavel.id_usuario': 1 }, { name: 'ix_prontuario_responsavel' });
db.prontuarios.createIndex(
  { 'dispositivo.mac_address': 1 },
  { name: 'ux_prontuario_mac', unique: true, partialFilterExpression: { 'dispositivo.mac_address': { $type: 'string' } } }
);
db.prontuarios.createIndex(
  { 'medicamentos.abastecimento.data_limite_armazenamento': 1 },
  { name: 'ix_prontuario_limite_armazenamento' }
);
db.prontuarios.createIndex({ 'medicamentos.nome': 1 }, { name: 'ix_prontuario_nome_medicamento' });

// ---------------------------------------------------------------------
// 2) dispensacoes  (Abordagem 1 - mapeamento da base relacional)
//    1 documento por dispensacao, com os alertas (1:N) e as visualizacoes
//    de cada alerta (N:N usuario x alerta) aninhados. Guarda uma copia
//    resumida do paciente e do medicamento (padrao "referencia estendida")
//    para o historico nao precisar de JOIN. _id = id_dispensacao.
// ---------------------------------------------------------------------
db.createCollection('dispensacoes', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['_id', 'id_usuario', 'id_tratamento', 'paciente', 'medicamento', 'data_hora_programada', 'status', 'quantidade_liberada', 'retirada_confirmada_sensor', 'alertas'],
      properties: {
        _id: { bsonType: 'string', pattern: UUID_REGEX, description: 'id_dispensacao (PostgreSQL)' },
        id_usuario: { bsonType: 'string', pattern: UUID_REGEX },
        id_tratamento: { bsonType: 'string', pattern: UUID_REGEX },
        chave_evento_dispositivo: { bsonType: ['string', 'null'], maxLength: 120 },
        paciente: {
          bsonType: 'object', required: ['id_paciente', 'nome'],
          properties: { id_paciente: { bsonType: 'string', pattern: UUID_REGEX }, nome: { bsonType: 'string' } }
        },
        medicamento: {
          bsonType: 'object', required: ['id_medicamento', 'nome'],
          properties: {
            id_medicamento: { bsonType: 'string', pattern: UUID_REGEX },
            nome: { bsonType: 'string' },
            dosagem: { bsonType: ['string', 'null'] },
            numero_compartimento: { bsonType: ['int', 'null'] }
          }
        },
        data_hora_programada: { bsonType: 'date' },
        data_hora_liberacao: { bsonType: ['date', 'null'] },
        prazo_retirada: { bsonType: ['date', 'null'] },
        data_hora_retirada: { bsonType: ['date', 'null'] },
        status: { enum: ['PROGRAMADA', 'LIBERADA', 'ATRASADA', 'RETIRADA', 'RETIRADA_COM_ATRASO', 'FALHA', 'CANCELADA'] },
        quantidade_liberada: { bsonType: 'int', minimum: 0 },
        retirada_confirmada_sensor: { bsonType: 'bool' },
        alertas: {
          bsonType: 'array',
          items: {
            bsonType: 'object',
            required: ['id_alerta', 'tipo', 'mensagem', 'data_hora'],
            properties: {
              id_alerta: { bsonType: 'string', pattern: UUID_REGEX },
              tipo: { enum: ['ATRASO_RETIRADA', 'ESTOQUE_BAIXO', 'FALHA_DISPENSACAO', 'PRAZO_ARMAZENAMENTO', 'FALHA_SENSOR', 'DISPOSITIVO_OFFLINE'] },
              mensagem: { bsonType: 'string' },
              data_hora: { bsonType: 'date' },
              visualizacoes: {
                bsonType: 'array',
                items: {
                  bsonType: 'object', required: ['id_usuario', 'visualizado_em'],
                  properties: { id_usuario: { bsonType: 'string', pattern: UUID_REGEX }, visualizado_em: { bsonType: 'date' } }
                }
              }
            }
          }
        }
      },
      // Mesmas regras dos CHECK da tabela dispensacao:
      // retirada confirmada pelo sensor exige data de retirada.
      not: { properties: { retirada_confirmada_sensor: { enum: [true] }, data_hora_retirada: { bsonType: 'null' } }, required: ['retirada_confirmada_sensor', 'data_hora_retirada'] }
    }
  }
});
db.dispensacoes.createIndex({ 'paciente.id_paciente': 1, data_hora_programada: -1 }, { name: 'ix_dispensacao_paciente_historico' });
db.dispensacoes.createIndex(
  { id_usuario: 1, chave_evento_dispositivo: 1 },
  { name: 'ux_dispensacao_chave_evento', unique: true, partialFilterExpression: { chave_evento_dispositivo: { $type: 'string' } } }
);
db.dispensacoes.createIndex({ id_tratamento: 1, data_hora_programada: 1 }, { name: 'ux_dispensacao_tratamento_horario', unique: true });
db.dispensacoes.createIndex(
  { prazo_retirada: 1 },
  { name: 'ix_dispensacao_prazo_pendente', partialFilterExpression: { status: 'LIBERADA' } }
);

// ---------------------------------------------------------------------
// 3) telemetria_ambiente  (Abordagem 2 - dado novo, complementar)
//    O ESP32 publica temperatura, umidade e indice UV a cada 60 s
//    (topico MQTT caresync/MAC/telemetria). Hoje o backend so guarda a
//    ULTIMA leitura em memoria; aqui guardamos o historico numa colecao
//    de serie temporal, que apaga sozinha as leituras com mais de 90 dias.
// ---------------------------------------------------------------------
db.createCollection('telemetria_ambiente', {
  timeseries: { timeField: 'medido_em', metaField: 'dispositivo', granularity: 'minutes' },
  expireAfterSeconds: 60 * 60 * 24 * 90
});
db.telemetria_ambiente.createIndex(
  { 'dispositivo.mac_address': 1, medido_em: -1 },
  { name: 'ix_telemetria_mac_data' }
);

print(`Banco "${NOME_BANCO}" pronto. Colecoes:`);
db.getCollectionInfos({}, { nameOnly: false }).forEach(c => {
  if (c.name.startsWith('system.')) return;
  const indices = db.getCollection(c.name).getIndexes().map(i => i.name).join(', ');
  print(` - ${c.name} (${c.type}) | indices: ${indices}`);
});
