// =====================================================================
// Care Sync - APD4 (Banco de Dados NoSQL) - 02: carga inicial de dados
//
//   mongosh "<URI>" --file database/nosql/02_insercao_dados.js
//
// Usa os MESMOS identificadores (UUID) da carga relacional
// (database/Insercao_Dados.sql) para os pacientes 1 a 6, assim cada
// documento aponta para as linhas correspondentes no PostgreSQL/Supabase.
// Diferenca proposital: o limite de armazenamento segue a regra do projeto
// (data do abastecimento + 7 dias), para as consultas de vencimento terem
// casos reais. Execute 01_criacao_colecoes.js antes.
// =====================================================================

db = db.getSiblingDB(process.env.MONGODB_DB || 'caresync');

const uid = (prefixo, n) => `${prefixo}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const agora = new Date();
const menos = (min) => new Date(agora.getTime() - min * 60000);
const mais = (min) => new Date(agora.getTime() + min * 60000);
const DIA = 24 * 60;
const int = (n) => NumberInt(n);

const responsaveis = ['Mariana Oliveira', 'Joao Carlos Ferreira', 'Ana Paula Santos', 'Roberto Almeida', 'Luciana Costa', 'Pedro Henrique Lima'];
const pacientes = ['Maria Oliveira', 'Joao Ferreira', 'Ana Santos', 'Roberto Almeida', 'Luciana Costa', 'Pedro Lima'];
const remedios = [
  ['Losartana potassica', '50 mg'], ['Metformina', '850 mg'], ['Atenolol', '25 mg'],
  ['Omeprazol', '20 mg'], ['Sinvastatina', '20 mg'], ['Anlodipino', '5 mg']
];
// Segundo medicamento de alguns pacientes (mostra o relacionamento 1:N embutido).
const extras = {
  1: { n: 21, nome: 'Dipirona', dosagem: '500 mg', abastecidoHaMin: 6.5 * DIA },   // vence em ~12 h
  3: { n: 22, nome: 'Vitamina D', dosagem: '2000 UI', abastecidoHaMin: 8 * DIA }   // ja passou dos 7 dias
};
const INSTRUCAO = 'Manter em local seco, protegido da luz e em temperatura ambiente, conforme bula.';
const INTERVALOS = [360, 480, 720, 1440];

// Permite rodar de novo sem erro de chave duplicada.
db.prontuarios.deleteMany({});
db.dispensacoes.deleteMany({});
db.telemetria_ambiente.deleteMany({});

function medicamento(n, nome, dosagem, numeroCompartimento, abastecidoHaMin, g) {
  const abastecidoEm = menos(abastecidoHaMin);
  return {
    id_medicamento: uid('60000000', n),
    nome,
    dosagem,
    instrucoes_armazenamento: INSTRUCAO,
    data_cadastro: menos(g * 2 * DIA),
    tratamentos: [{
      id_tratamento: uid('80000000', n),
      intervalo_minutos: int(INTERVALOS[(n - 1) % 4]),
      quantidade_dose: int(n % 5 === 0 ? 2 : 1),
      tolerancia_retirada_minutos: int(10),
      data_inicio: menos(g * 2 * DIA),
      data_fim: null,
      proxima_dose_em: mais(n * 15),
      estado_contagem: n % 5 === 0 ? 'AGUARDANDO_INICIO' : (n % 4 === 0 ? 'PAUSADO' : 'CONTANDO'),
      ativo: n % 4 !== 0
    }],
    abastecimento: {
      id_abastecimento: uid('70000000', n),
      numero_compartimento: int(numeroCompartimento),
      quantidade_inicial: int(30 + (n % 4) * 10),
      quantidade_atual: int(8 + (n % 7)),
      data_abastecimento: abastecidoEm,
      data_limite_armazenamento: new Date(abastecidoEm.getTime() + 7 * DIA * 60000)
    }
  };
}

// ---------------- prontuarios ----------------
const prontuarios = [];
for (let g = 1; g <= 6; g++) {
  const meds = [medicamento(g, remedios[g - 1][0], remedios[g - 1][1], 1, g * DIA, g)];
  if (extras[g]) meds.push(medicamento(extras[g].n, extras[g].nome, extras[g].dosagem, 2, extras[g].abastecidoHaMin, g));
  prontuarios.push({
    _id: uid('20000000', g),
    nome: pacientes[g - 1],
    data_nascimento: new Date(Date.UTC(1948, 0, 1) + g * 431 * DIA * 60000),
    data_cadastro: menos(g * 2 * DIA),
    atualizado_em: agora,
    responsavel: { id_usuario: uid('10000000', g), nome: responsaveis[g - 1] },
    dispositivo: {
      id_dispositivo: uid('30000000', g),
      mac_address: '24:6F:28:00:00:' + g.toString(16).toUpperCase().padStart(2, '0'),
      status_conexao: g % 4 === 0 ? 'OFFLINE' : 'ONLINE',
      ultimo_contato: g % 4 === 0 ? menos(2 * DIA) : menos(g * 7),
      vinculado_em: menos(g * 4 * DIA)
    },
    medicamentos: meds
  });
}
const r1 = db.prontuarios.insertMany(prontuarios);
print(`prontuarios inseridos: ${Object.keys(r1.insertedIds).length}`);

// ---------------- dispensacoes ----------------
// 4 doses por medicamento nas ultimas horas, com status variados.
const TIPOS_ALERTA = {
  RETIRADA_COM_ATRASO: ['ATRASO_RETIRADA', 'A retirada da dose ocorreu fora do prazo previsto.'],
  FALHA: ['FALHA_DISPENSACAO', 'O dispositivo registrou uma falha durante a dispensacao.'],
  LIBERADA: ['FALHA_SENSOR', 'Sensor sem confirmacao de leitura; verificar o compartimento.']
};
const dispensacoes = [];
let seq = 0;
for (const p of prontuarios) {
  for (const m of p.medicamentos) {
    const t = m.tratamentos[0];
    for (let k = 4; k >= 1; k--) {
      seq++;
      const programada = menos(k * t.intervalo_minutos);
      const status = (seq % 9 === 0) ? 'FALHA'
        : (seq % 5 === 0) ? 'RETIRADA_COM_ATRASO'
        : (k === 1 && seq % 3 === 0) ? 'LIBERADA'
        : 'RETIRADA';
      const liberada = status === 'FALHA' ? null : programada;
      const retirada = (status === 'RETIRADA') ? new Date(programada.getTime() + 5 * 60000)
        : (status === 'RETIRADA_COM_ATRASO') ? new Date(programada.getTime() + 25 * 60000) : null;
      const alertas = [];
      if (TIPOS_ALERTA[status]) {
        const idAlerta = uid('a0000000', seq);
        alertas.push({
          id_alerta: idAlerta,
          tipo: TIPOS_ALERTA[status][0],
          mensagem: TIPOS_ALERTA[status][1],
          data_hora: new Date(programada.getTime() + 15 * 60000),
          visualizacoes: seq % 2 === 0 ? [{ id_usuario: p.responsavel.id_usuario, visualizado_em: new Date(programada.getTime() + 40 * 60000) }] : []
        });
      }
      dispensacoes.push({
        _id: uid('90000000', seq),
        id_usuario: p.responsavel.id_usuario,
        id_tratamento: t.id_tratamento,
        chave_evento_dispositivo: 'EVT-CARESYNC-' + String(seq).padStart(5, '0'),
        paciente: { id_paciente: p._id, nome: p.nome },
        medicamento: { id_medicamento: m.id_medicamento, nome: m.nome, dosagem: m.dosagem, numero_compartimento: m.abastecimento.numero_compartimento },
        data_hora_programada: programada,
        data_hora_liberacao: liberada,
        prazo_retirada: liberada ? new Date(liberada.getTime() + 15 * 60000) : null,
        data_hora_retirada: retirada,
        status,
        quantidade_liberada: int(liberada ? t.quantidade_dose : 0),
        retirada_confirmada_sensor: retirada !== null,
        alertas
      });
    }
  }
}
const r2 = db.dispensacoes.insertMany(dispensacoes);
print(`dispensacoes inseridas: ${Object.keys(r2.insertedIds).length}`);

// ---------------- telemetria_ambiente ----------------
// 1 leitura a cada 30 min nas ultimas 24 h para cada dispensador.
// Dispensador 4 fica num comodo umido (umidade acima do limite de 70%).
const leituras = [];
for (const p of prontuarios) {
  const g = parseInt(p._id.slice(-2), 10);
  for (let i = 47; i >= 0; i--) {
    const hora = i / 2;
    leituras.push({
      medido_em: menos(i * 30),
      dispositivo: { mac_address: p.dispositivo.mac_address, id_dispositivo: p.dispositivo.id_dispositivo },
      temperatura: Math.round((24 + 3 * Math.sin(hora / 24 * 2 * Math.PI) + g * 0.3) * 10) / 10,
      umidade: Math.round((g === 4 ? 74 : 55) + 5 * Math.cos(hora / 24 * 2 * Math.PI)),
      uv_index: Math.max(0, Math.round(4 * Math.sin((hora - 6) / 12 * Math.PI) * 10) / 10)
    });
  }
}
const r3 = db.telemetria_ambiente.insertMany(leituras);
print(`leituras de telemetria inseridas: ${Object.keys(r3.insertedIds).length}`);

print('Contagem final:');
for (const c of ['prontuarios', 'dispensacoes', 'telemetria_ambiente']) {
  print(` - ${c}: ${db.getCollection(c).countDocuments()}`);
}
