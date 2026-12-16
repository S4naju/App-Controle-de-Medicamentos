// =====================================================================
// Care Sync - APD4 (Banco de Dados NoSQL) - 03: operacoes CRUD
//
//   mongosh "<URI>" --file database/nosql/03_operacoes_crud.js
//
// Cada bloco tem um ID (C = create, R = read, U = update, D = delete) que
// e o mesmo usado na documentacao tecnica (docs/APD4-banco-nosql.md).
// Execute 01 e 02 antes. O script pode ser executado varias vezes:
// ele limpa o paciente de demonstracao (paciente 7) no inicio.
// =====================================================================

db = db.getSiblingDB(process.env.MONGODB_DB || 'caresync');

const uid = (prefixo, n) => `${prefixo}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const agora = new Date();
const MIN = 60000, DIA = 24 * 60 * MIN;
const mostrar = (valor) => printjson(valor);
function etapa(id, titulo) {
  print('\n' + '='.repeat(72));
  print(`${id} - ${titulo}`);
  print('='.repeat(72));
}

// Ids usados na demonstracao
const PACIENTE_NOVO = uid('20000000', 7);
const RESPONSAVEL_NOVO = uid('10000000', 7);
const DISPOSITIVO_NOVO = uid('30000000', 7);
const MAC_NOVO = '24:6F:28:00:00:07';
const MED_NOVO = uid('60000000', 7);
const MED_EXTRA = uid('60000000', 23);
const TRAT_NOVO = uid('80000000', 7);
const DISP_NOVA = uid('90000000', 700);

// limpeza para permitir reexecucao
db.prontuarios.deleteOne({ _id: PACIENTE_NOVO });
db.dispensacoes.deleteMany({ 'paciente.id_paciente': PACIENTE_NOVO });
db.telemetria_ambiente.deleteMany({ 'dispositivo.mac_address': MAC_NOVO });

// ---------------------------------------------------------------------
// CREATE
// ---------------------------------------------------------------------
etapa('C1', 'Cadastrar paciente com dispensador e primeiro medicamento (insertOne)');
const abastecidoEm = new Date(agora.getTime() - 2 * 60 * MIN);
mostrar(db.prontuarios.insertOne({
  _id: PACIENTE_NOVO,
  nome: 'Fernanda Souza',
  data_nascimento: new Date('1956-09-12T00:00:00Z'),
  data_cadastro: agora,
  atualizado_em: agora,
  responsavel: { id_usuario: RESPONSAVEL_NOVO, nome: 'Fernanda Souza (filha)' },
  dispositivo: {
    id_dispositivo: DISPOSITIVO_NOVO, mac_address: MAC_NOVO,
    status_conexao: 'OFFLINE', ultimo_contato: null, vinculado_em: agora
  },
  medicamentos: [{
    id_medicamento: MED_NOVO, nome: 'Hidroclorotiazida', dosagem: '25 mg',
    instrucoes_armazenamento: 'Manter em local seco e protegido da luz.',
    data_cadastro: agora,
    tratamentos: [{
      id_tratamento: TRAT_NOVO, intervalo_minutos: NumberInt(720), quantidade_dose: NumberInt(1),
      tolerancia_retirada_minutos: NumberInt(10), data_inicio: agora, data_fim: null,
      proxima_dose_em: new Date(agora.getTime() + 30 * MIN), estado_contagem: 'CONTANDO', ativo: true
    }],
    abastecimento: {
      id_abastecimento: uid('70000000', 7), numero_compartimento: NumberInt(1),
      quantidade_inicial: NumberInt(14), quantidade_atual: NumberInt(14),
      data_abastecimento: abastecidoEm,
      data_limite_armazenamento: new Date(abastecidoEm.getTime() + 7 * DIA)
    }
  }]
}));

etapa('C2', 'Adicionar um novo medicamento ao prontuario ($push no array embutido)');
mostrar(db.prontuarios.updateOne(
  { _id: PACIENTE_NOVO },
  {
    $push: {
      medicamentos: {
        id_medicamento: MED_EXTRA, nome: 'Levotiroxina', dosagem: '50 mcg',
        instrucoes_armazenamento: 'Manter em temperatura ambiente.', data_cadastro: agora,
        tratamentos: [{
          id_tratamento: uid('80000000', 23), intervalo_minutos: NumberInt(1440), quantidade_dose: NumberInt(1),
          tolerancia_retirada_minutos: NumberInt(15), data_inicio: agora, data_fim: null,
          proxima_dose_em: new Date(agora.getTime() + 8 * 60 * MIN), estado_contagem: 'AGUARDANDO_INICIO', ativo: true
        }],
        abastecimento: {
          id_abastecimento: uid('70000000', 23), numero_compartimento: NumberInt(2),
          quantidade_inicial: NumberInt(7), quantidade_atual: NumberInt(7),
          data_abastecimento: agora, data_limite_armazenamento: new Date(agora.getTime() + 7 * DIA)
        }
      }
    },
    $set: { atualizado_em: new Date() }
  }
));

etapa('C3', 'Registrar a liberacao de uma dose pelo ESP32 (insertOne em dispensacoes)');
const liberadaEm = new Date(agora.getTime() - 5 * MIN);
mostrar(db.dispensacoes.insertOne({
  _id: DISP_NOVA,
  id_usuario: RESPONSAVEL_NOVO,
  id_tratamento: TRAT_NOVO,
  chave_evento_dispositivo: 'EVT-CARESYNC-00700',
  paciente: { id_paciente: PACIENTE_NOVO, nome: 'Fernanda Souza' },
  medicamento: { id_medicamento: MED_NOVO, nome: 'Hidroclorotiazida', dosagem: '25 mg', numero_compartimento: NumberInt(1) },
  data_hora_programada: liberadaEm,
  data_hora_liberacao: liberadaEm,
  prazo_retirada: new Date(liberadaEm.getTime() + 10 * MIN),
  data_hora_retirada: null,
  status: 'LIBERADA',
  quantidade_liberada: NumberInt(1),
  retirada_confirmada_sensor: false,
  alertas: []
}));

etapa('C4', 'Gravar leituras de telemetria recebidas via MQTT (insertMany na serie temporal)');
const leiturasNovas = [0, 1, 2].map(i => ({
  medido_em: new Date(agora.getTime() - (2 - i) * MIN),
  dispositivo: { mac_address: MAC_NOVO, id_dispositivo: DISPOSITIVO_NOVO },
  temperatura: 23.5 + i * 0.2, umidade: 58, uv_index: 0.4
}));
mostrar(db.telemetria_ambiente.insertMany(leiturasNovas));

etapa('C5', 'Validacao do esquema: insercao invalida deve ser REJEITADA');
try {
  db.prontuarios.insertOne({
    _id: uid('20000000', 999), nome: 'Teste invalido', data_cadastro: agora,
    responsavel: { id_usuario: RESPONSAVEL_NOVO, nome: 'X' },
    dispositivo: { id_dispositivo: DISPOSITIVO_NOVO, mac_address: 'mac-invalido', status_conexao: 'LIGADO' },
    medicamentos: []
  });
  print('ERRO: o documento invalido foi aceito');
} catch (e) {
  const regras = JSON.stringify(e.errInfo && e.errInfo.details ? e.errInfo.details.schemaRulesNotSatisfied : null);
  print(`Rejeitado como esperado -> codigo ${e.code}: ${e.errmsg || e.message}`);
  print(`Regras violadas (resumo): ${regras.match(/"propertyName":"[a-z_]+"/g).join(', ')}`);
}

// ---------------------------------------------------------------------
// READ
// ---------------------------------------------------------------------
etapa('R1', 'Consultar o prontuario completo de um paciente (findOne + projecao)');
mostrar(db.prontuarios.findOne(
  { _id: PACIENTE_NOVO },
  { nome: 1, 'responsavel.nome': 1, 'dispositivo.mac_address': 1, 'medicamentos.nome': 1, 'medicamentos.dosagem': 1, 'medicamentos.tratamentos.estado_contagem': 1 }
));

etapa('R2', 'Regra dos 7 dias: medicamentos vencidos ou vencendo nas proximas 24 h');
mostrar(db.prontuarios.aggregate([
  { $unwind: '$medicamentos' },
  { $match: { 'medicamentos.abastecimento.data_limite_armazenamento': { $lte: new Date(agora.getTime() + DIA) } } },
  {
    $project: {
      _id: 0, paciente: '$nome', medicamento: '$medicamentos.nome',
      compartimento: '$medicamentos.abastecimento.numero_compartimento',
      limite: '$medicamentos.abastecimento.data_limite_armazenamento',
      horas_restantes: { $round: [{ $divide: [{ $subtract: ['$medicamentos.abastecimento.data_limite_armazenamento', agora] }, 3600000] }, 1] },
      situacao: { $cond: [{ $lt: ['$medicamentos.abastecimento.data_limite_armazenamento', agora] }, 'VENCIDO - retirar do dispensador', 'VENCE EM MENOS DE 24 H'] }
    }
  },
  { $sort: { horas_restantes: 1 } }
]).toArray());

etapa('R3', 'Buscar pacientes que usam um medicamento pelo nome (regex, sem diferenciar maiusculas)');
mostrar(db.prontuarios.find(
  { 'medicamentos.nome': { $regex: '^losartana', $options: 'i' } },
  { _id: 0, nome: 1, 'responsavel.nome': 1, medicamentos: { $elemMatch: { nome: { $regex: '^losartana', $options: 'i' } } } }
).toArray().map(d => ({ paciente: d.nome, responsavel: d.responsavel.nome, medicamento: `${d.medicamentos[0].nome} ${d.medicamentos[0].dosagem}` })));

etapa('R4', 'Historico das 5 ultimas dispensacoes de um paciente (sem JOIN)');
mostrar(db.dispensacoes.find(
  { 'paciente.id_paciente': uid('20000000', 1) },
  { _id: 0, 'medicamento.nome': 1, data_hora_programada: 1, status: 1, data_hora_retirada: 1 }
).sort({ data_hora_programada: -1 }).limit(5).toArray());

etapa('R5', 'Taxa de adesao por paciente (doses retiradas / doses programadas)');
mostrar(db.dispensacoes.aggregate([
  {
    $group: {
      _id: '$paciente.nome',
      programadas: { $sum: 1 },
      retiradas: { $sum: { $cond: [{ $in: ['$status', ['RETIRADA', 'RETIRADA_COM_ATRASO']] }, 1, 0] } },
      com_atraso: { $sum: { $cond: [{ $eq: ['$status', 'RETIRADA_COM_ATRASO'] }, 1, 0] } },
      falhas: { $sum: { $cond: [{ $eq: ['$status', 'FALHA'] }, 1, 0] } }
    }
  },
  { $addFields: { adesao_percentual: { $round: [{ $multiply: [{ $divide: ['$retiradas', '$programadas'] }, 100] }, 1] } } },
  { $sort: { adesao_percentual: 1, _id: 1 } }
]).toArray());

etapa('R6', 'Alertas ainda nao visualizados pelo responsavel de cada paciente');
mostrar(db.dispensacoes.aggregate([
  { $unwind: '$alertas' },
  { $match: { $expr: { $not: { $in: ['$id_usuario', { $ifNull: ['$alertas.visualizacoes.id_usuario', []] }] } } } },
  { $project: { _id: 0, paciente: '$paciente.nome', medicamento: '$medicamento.nome', tipo: '$alertas.tipo', id_alerta: '$alertas.id_alerta', data_hora: '$alertas.data_hora' } },
  { $sort: { data_hora: -1 } }
]).toArray());

etapa('R7', 'Condicoes de conservacao nas ultimas 24 h por dispensador (telemetria)');
mostrar(db.telemetria_ambiente.aggregate([
  { $match: { medido_em: { $gte: new Date(agora.getTime() - DIA) } } },
  {
    $group: {
      _id: '$dispositivo.mac_address',
      leituras: { $sum: 1 },
      temp_media: { $avg: '$temperatura' }, temp_max: { $max: '$temperatura' },
      umidade_media: { $avg: '$umidade' }, umidade_max: { $max: '$umidade' },
      leituras_umidade_alta: { $sum: { $cond: [{ $gte: ['$umidade', 70] }, 1, 0] } }
    }
  },
  {
    $project: {
      leituras: 1, temp_max: 1, umidade_max: 1, leituras_umidade_alta: 1,
      temp_media: { $round: ['$temp_media', 1] }, umidade_media: { $round: ['$umidade_media', 1] },
      situacao: { $cond: [{ $gt: ['$leituras_umidade_alta', 0] }, 'ALERTA: umidade acima de 70%', 'OK'] }
    }
  },
  { $sort: { _id: 1 } }
]).toArray());

etapa('R8', 'Estoque baixo: compartimentos com 10 comprimidos ou menos');
mostrar(db.prontuarios.aggregate([
  { $unwind: '$medicamentos' },
  { $match: { 'medicamentos.abastecimento.quantidade_atual': { $lte: 10 } } },
  { $project: { _id: 0, paciente: '$nome', medicamento: '$medicamentos.nome', restante: '$medicamentos.abastecimento.quantidade_atual' } },
  { $sort: { restante: 1 } }
]).toArray());

// ---------------------------------------------------------------------
// UPDATE
// ---------------------------------------------------------------------
etapa('U1', 'Sensor confirmou a retirada: atualiza a dispensacao e baixa o estoque ($set + $inc com arrayFilters)');
const retiradaEm = new Date();
mostrar(db.dispensacoes.updateOne(
  { _id: DISP_NOVA, status: 'LIBERADA' },
  { $set: { status: 'RETIRADA', data_hora_retirada: retiradaEm, retirada_confirmada_sensor: true } }
));
mostrar(db.prontuarios.updateOne(
  { _id: PACIENTE_NOVO },
  {
    $inc: { 'medicamentos.$[m].abastecimento.quantidade_atual': -1 },
    $set: {
      'medicamentos.$[m].tratamentos.$[t].proxima_dose_em': new Date(retiradaEm.getTime() + 720 * MIN),
      atualizado_em: retiradaEm
    }
  },
  { arrayFilters: [{ 'm.id_medicamento': MED_NOVO }, { 't.id_tratamento': TRAT_NOVO }] }
));
mostrar(db.prontuarios.aggregate([
  { $match: { _id: PACIENTE_NOVO } }, { $unwind: '$medicamentos' }, { $match: { 'medicamentos.id_medicamento': MED_NOVO } },
  { $project: { _id: 0, medicamento: '$medicamentos.nome', estoque_atual: '$medicamentos.abastecimento.quantidade_atual', proxima_dose: { $first: '$medicamentos.tratamentos.proxima_dose_em' } } }
]).toArray());

etapa('U2', 'Pausar um tratamento (atualizacao em array aninhado)');
mostrar(db.prontuarios.updateOne(
  { _id: PACIENTE_NOVO },
  { $set: { 'medicamentos.$[m].tratamentos.$[t].estado_contagem': 'PAUSADO', 'medicamentos.$[m].tratamentos.$[t].ativo': false } },
  { arrayFilters: [{ 'm.id_medicamento': MED_EXTRA }, { 't.ativo': true }] }
));

etapa('U3', 'Reabastecer o compartimento vencido e renovar o prazo de 7 dias');
const reabastecidoEm = new Date();
mostrar(db.prontuarios.updateOne(
  { _id: uid('20000000', 3), 'medicamentos.id_medicamento': uid('60000000', 22) },
  {
    $set: {
      'medicamentos.$.abastecimento.quantidade_inicial': NumberInt(7),
      'medicamentos.$.abastecimento.quantidade_atual': NumberInt(7),
      'medicamentos.$.abastecimento.data_abastecimento': reabastecidoEm,
      'medicamentos.$.abastecimento.data_limite_armazenamento': new Date(reabastecidoEm.getTime() + 7 * DIA),
      atualizado_em: reabastecidoEm
    }
  }
));

etapa('U4', 'Marcar um alerta como visualizado pelo responsavel ($addToSet no array do alerta)');
const alertaPendente = db.dispensacoes.findOne({ 'alertas.visualizacoes': { $size: 0 } }, { id_usuario: 1, 'alertas.id_alerta': 1 });
mostrar(db.dispensacoes.updateOne(
  { _id: alertaPendente._id },
  { $addToSet: { 'alertas.$[a].visualizacoes': { id_usuario: alertaPendente.id_usuario, visualizado_em: new Date() } } },
  { arrayFilters: [{ 'a.id_alerta': alertaPendente.alertas[0].id_alerta }] }
));

etapa('U5', 'Dispensador voltou a se comunicar: status ONLINE e ultimo contato');
mostrar(db.prontuarios.updateOne(
  { 'dispositivo.mac_address': MAC_NOVO },
  { $set: { 'dispositivo.status_conexao': 'ONLINE', 'dispositivo.ultimo_contato': new Date() } }
));

// ---------------------------------------------------------------------
// DELETE
// ---------------------------------------------------------------------
etapa('D1', 'Remover do prontuario um medicamento suspenso pelo medico ($pull)');
mostrar(db.prontuarios.updateOne(
  { _id: PACIENTE_NOVO },
  { $pull: { medicamentos: { id_medicamento: MED_EXTRA } }, $set: { atualizado_em: new Date() } }
));

etapa('D2', 'Excluir dispensacoes com FALHA de um paciente depois de auditadas (deleteMany)');
mostrar(db.dispensacoes.deleteMany({ 'paciente.id_paciente': uid('20000000', 2), status: 'FALHA' }));

etapa('D3', 'Desligar o paciente: apaga o prontuario e o historico dele (exclusao em cascata pela aplicacao)');
mostrar(db.dispensacoes.deleteMany({ 'paciente.id_paciente': PACIENTE_NOVO }));
mostrar(db.prontuarios.deleteOne({ _id: PACIENTE_NOVO }));

etapa('D4', 'Dispensador descadastrado: apaga a telemetria dele (deleteMany na serie temporal)');
mostrar(db.telemetria_ambiente.deleteMany({ 'dispositivo.mac_address': MAC_NOVO }));
print('Obs.: as demais leituras saem sozinhas apos 90 dias (expireAfterSeconds da colecao).');

etapa('FIM', 'Contagem final das colecoes');
for (const c of ['prontuarios', 'dispensacoes', 'telemetria_ambiente']) {
  print(` - ${c}: ${db.getCollection(c).countDocuments()}`);
}
