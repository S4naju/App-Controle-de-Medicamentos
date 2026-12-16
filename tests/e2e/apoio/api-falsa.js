// API falsa (dublê de teste) do backend Care Sync.
//
// O backend real depende do Supabase (Auth + Postgres com RLS). Para que os testes E2E rodem
// em qualquer máquina e sempre com os mesmos dados, o Playwright intercepta as chamadas do
// front para http://localhost:8000 e responde com esta API em memória. Ela segue o contrato
// do backend (backend/app/routes e backend/app/schemas): mesmas rotas, mesmos formatos de
// resposta e as mesmas regras de validação (limites do Pydantic e regra dos 7 dias).

import fs from "node:fs";
import { fileURLToPath } from "node:url";

const DIA = 86_400_000;
const PRAZO_DIAS = 7;

export const USUARIO_PADRAO = { email: "ana@caresync.com", senha: "Senha@123", nome: "Ana Almeida" };
export const PACIENTE_PADRAO = { id_paciente: "pac-1", nome: "Maria Almeida", data_nascimento: "1948-05-10" };
export const MAC_PADRAO = "A4:CF:12:3B:9E:01";

let seq = 0;
const novoId = prefixo => `${prefixo}-n${++seq}`;

// Mesma regra de backend/app/regras.py (situacao_armazenamento).
export function situacaoArmazenamento(dataAbastecimento, agora = Date.now()) {
  const restante = new Date(dataAbastecimento).getTime() + PRAZO_DIAS * DIA - agora;
  const situacao = restante <= 0 ? "VENCIDO" : restante <= DIA ? "ATENCAO" : "OK";
  return { situacao, dias_restantes: restante > 0 ? Math.ceil(restante / DIA) : 0 };
}

function gavetas(idDispositivo, quantidade) {
  return Array.from({ length: quantidade }, (_, i) => ({
    id_compartimento: `${idDispositivo}-g${i + 1}`,
    numero_compartimento: i + 1,
  }));
}

// Monta um estado inicial. Cada teste pode sobrescrever partes dele.
export function criarEstado({ comDispensador = true, medicamentos = [], historico = [], alertas = [], online = true } = {}) {
  const estado = {
    usuarios: [{ id_usuario: "usr-1", ...USUARIO_PADRAO }],
    pacientes: [{ ...PACIENTE_PADRAO }],
    dispositivos: [],
    disponiveis: [],
    detectados: [],
    medicamentos: [],
    historico,
    alertas,
  };
  if (comDispensador) {
    estado.dispositivos.push({
      id_dispositivo: "dev-1",
      id_paciente: PACIENTE_PADRAO.id_paciente,
      mac_address: MAC_PADRAO,
      proprietario: true,
      online,
      ultimo_contato: new Date().toISOString(),
      compartimento: gavetas("dev-1", 2),
    });
  }
  for (const m of medicamentos) adicionarMedicamento(estado, m);
  return estado;
}

// Atalho para semear um medicamento já abastecido há `diasNoDispensador` dias.
export function adicionarMedicamento(estado, { nome, dosagem = null, gaveta = null, diasNoDispensador = 0,
  quantidade = 10, quantidade_dose = 1, intervalo_minutos = 480, proximaDoseEmHoras = 2 }) {
  const id = novoId("med");
  const disp = estado.dispositivos[0];
  let abastecimento = null;
  if (gaveta && disp) {
    const comp = disp.compartimento.find(c => c.numero_compartimento === gaveta);
    abastecimento = {
      id_compartimento: comp.id_compartimento,
      numero_compartimento: gaveta,
      id_dispositivo: disp.id_dispositivo,
      data_abastecimento: new Date(Date.now() - diasNoDispensador * DIA).toISOString(),
      quantidade_inicial: quantidade,
      quantidade_atual: quantidade,
    };
  }
  estado.medicamentos.push({
    id_medicamento: id,
    id_paciente: PACIENTE_PADRAO.id_paciente,
    nome,
    dosagem,
    instrucoes_armazenamento: null,
    tratamento: {
      intervalo_minutos,
      quantidade_dose,
      proxima_dose_em: new Date(Date.now() + proximaDoseEmHoras * 3_600_000).toISOString(),
    },
    abastecimento,
  });
  return id;
}

// A fonte de ícones (Material Symbols) vem do Google Fonts. Nos testes ela é servida a partir
// do pacote npm "material-symbols", para não depender da internet e deixar as evidências legíveis.
const ARQUIVO_FONTE = fileURLToPath(import.meta.resolve("material-symbols/material-symbols-outlined.woff2"));
async function servirFonteDeIconesLocal(page) {
  await page.route(/fonts\.googleapis\.com\/css2/, rota => rota.fulfill({
    contentType: "text/css",
    body: `@font-face { font-family: "Material Symbols Outlined"; font-style: normal; font-weight: 100 700;
      font-display: block; src: url("https://fonts.gstatic.com/local/outlined.woff2") format("woff2"); }
      .material-symbols-outlined { font-family: "Material Symbols Outlined"; font-weight: normal; font-style: normal;
      line-height: 1; letter-spacing: normal; text-transform: none; display: inline-block; white-space: nowrap;
      word-wrap: normal; direction: ltr; -webkit-font-smoothing: antialiased; font-feature-settings: "liga"; }`,
  }));
  await page.route(/fonts\.gstatic\.com/, rota => rota.fulfill({ contentType: "font/woff2", body: fs.readFileSync(ARQUIVO_FONTE) }));
}

// ---------- validação no formato do FastAPI/Pydantic (422) ----------
class ErroValidacao extends Error {
  constructor(campo, msg) {
    super(msg);
    this.detalhe = [{ loc: ["body", campo], msg, type: "value_error" }];
  }
}
class ErroHttp extends Error {
  constructor(status, detail) {
    super(detail);
    this.status = status;
  }
}

const texto = (corpo, campo, { min = 0, max = Infinity, opcional = false } = {}) => {
  const v = corpo[campo];
  if (v === undefined || v === null) {
    if (opcional) return;
    throw new ErroValidacao(campo, "Field required");
  }
  if (String(v).length < min) throw new ErroValidacao(campo, `String should have at least ${min} characters`);
  if (String(v).length > max) throw new ErroValidacao(campo, `String should have at most ${max} characters`);
};
const inteiro = (corpo, campo, { gt, ge, le, opcional = false }) => {
  const v = corpo[campo];
  if (v === undefined || v === null) {
    if (opcional) return;
    throw new ErroValidacao(campo, "Field required");
  }
  if (!Number.isInteger(v)) throw new ErroValidacao(campo, "Input should be a valid integer");
  if (gt !== undefined && !(v > gt)) throw new ErroValidacao(campo, `Input should be greater than ${gt}`);
  if (ge !== undefined && !(v >= ge)) throw new ErroValidacao(campo, `Input should be greater than or equal to ${ge}`);
  if (le !== undefined && !(v <= le)) throw new ErroValidacao(campo, `Input should be less than or equal to ${le}`);
};
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const email = (corpo, campo) => {
  if (!EMAIL.test(corpo[campo] || "")) throw new ErroValidacao(campo, "value is not a valid email address");
};

function normalizarMac(valor) {
  const hexa = String(valor || "").replace(/[\s:\-.]/g, "").toUpperCase();
  if (!/^[0-9A-F]{12}$/.test(hexa)) throw new ErroValidacao("mac_address", "Value error, MAC invalido. Use o formato AA:BB:CC:DD:EE:FF.");
  return hexa.match(/../g).join(":");
}

// ---------- rotas ----------
function montarMedicamento(m) {
  if (!m.abastecimento) return m;
  return { ...m, abastecimento: { ...m.abastecimento, ...situacaoArmazenamento(m.abastecimento.data_abastecimento) } };
}

function tratar(estado, metodo, caminho, corpo, autorizado) {
  const rota = `${metodo} ${caminho}`;
  const publica = ["POST /auth/login", "POST /auth/register", "POST /auth/refresh", "GET /demo/pacientes"];
  if (!publica.includes(rota) && !autorizado) throw new ErroHttp(401, "Token ausente ou invalido.");

  switch (true) {
    case rota === "POST /auth/login": {
      email(corpo, "email");
      const u = estado.usuarios.find(x => x.email === corpo.email && x.senha === corpo.senha);
      if (!u) throw new ErroHttp(401, "E-mail ou senha invalidos.");
      estado.logado = u;
      return [200, { access_token: `token-${u.id_usuario}`, refresh_token: "refresh", token_type: "bearer", email: u.email }];
    }
    case rota === "POST /auth/register": {
      texto(corpo, "nome", { min: 2, max: 150 });
      email(corpo, "email");
      texto(corpo, "senha", { min: 8, max: 72 });
      if (estado.usuarios.some(x => x.email === corpo.email)) throw new ErroHttp(400, "Este e-mail ja esta cadastrado. Use 'Entrar'.");
      const u = { id_usuario: novoId("usr"), nome: corpo.nome, email: corpo.email, senha: corpo.senha };
      estado.usuarios.push(u);
      estado.logado = u;
      return [201, { access_token: `token-${u.id_usuario}`, refresh_token: "refresh", token_type: "bearer", email: u.email }];
    }
    case rota === "POST /auth/refresh":
      throw new ErroHttp(401, "Sessao expirada. Faca login novamente.");
    case rota === "GET /auth/me": {
      const u = estado.logado || estado.usuarios[0];
      return [200, { id_usuario: u.id_usuario, nome: u.nome, email: u.email }];
    }
    case rota === "GET /demo/pacientes":
      return [200, []];
    case rota === "GET /pacientes":
      return [200, estado.pacientes];
    case rota === "POST /pacientes": {
      texto(corpo, "nome", { min: 2, max: 150 });
      const p = { id_paciente: novoId("pac"), nome: corpo.nome, data_nascimento: corpo.data_nascimento || null };
      estado.pacientes.push(p);
      return [201, p];
    }
    case rota === "GET /dispositivos":
      return [200, estado.dispositivos];
    case rota === "GET /dispositivos/disponiveis":
      return [200, estado.disponiveis];
    case rota === "GET /dispositivos/detectados":
      return [200, estado.detectados];
    case rota === "POST /dispositivos": {
      const mac = normalizarMac(corpo.mac_address);
      texto(corpo, "senha_vinculo", { min: 6, max: 72 });
      inteiro(corpo, "quantidade_compartimentos", { ge: 1, le: 32 });
      // Aceita id_paciente (paciente existente) ou nome_paciente (paciente novo, criado só depois
      // de validar o MAC, para não deixar paciente sem dispensador).
      if (corpo.nome_paciente == null && !estado.pacientes.some(p => p.id_paciente === corpo.id_paciente)) {
        throw new ErroHttp(404, "Paciente nao encontrado.");
      }
      if (estado.dispositivos.some(d => d.mac_address === mac)) throw new ErroHttp(409, "Este MAC ja esta cadastrado. Use 'Vincular dispensador'.");
      if (corpo.nome_paciente != null) {
        texto(corpo, "nome_paciente", { min: 2, max: 150 });
        const p = { id_paciente: novoId("pac"), nome: corpo.nome_paciente, data_nascimento: corpo.data_nascimento_paciente || null };
        estado.pacientes.push(p);
        corpo.id_paciente = p.id_paciente;
      }
      const id = novoId("dev");
      const d = {
        id_dispositivo: id, id_paciente: corpo.id_paciente, mac_address: mac, proprietario: true, online: false,
        ultimo_contato: null, compartimento: gavetas(id, corpo.quantidade_compartimentos),
      };
      estado.dispositivos.push(d);
      return [201, { ...d, token_dispositivo: `tok-${mac.replaceAll(":", "")}` }];
    }
    case /^GET \/medicamentos$/.test(rota):
      return [200, estado.medicamentos.map(montarMedicamento).sort((a, b) => a.nome.localeCompare(b.nome))];
    case rota === "POST /medicamentos": {
      texto(corpo, "nome", { min: 1, max: 180 });
      texto(corpo, "dosagem", { max: 100, opcional: true });
      inteiro(corpo, "intervalo_minutos", { gt: 0, le: 60 * 24 * 7 });
      inteiro(corpo, "quantidade_dose", { gt: 0, le: 20 });
      inteiro(corpo, "quantidade_abastecida", { gt: 0, le: 1000, opcional: true });
      if ((corpo.id_compartimento == null) !== (corpo.quantidade_abastecida == null)) {
        throw new ErroHttp(400, "Informe compartimento e quantidade juntos.");
      }
      const disp = estado.dispositivos.find(d => d.compartimento.some(c => c.id_compartimento === corpo.id_compartimento));
      const comp = disp?.compartimento.find(c => c.id_compartimento === corpo.id_compartimento);
      if (comp && estado.medicamentos.some(m => m.abastecimento?.id_compartimento === comp.id_compartimento)) {
        throw new ErroHttp(400, "Compartimento ja ocupado por outro medicamento.");
      }
      const med = {
        id_medicamento: novoId("med"),
        id_paciente: corpo.id_paciente,
        nome: corpo.nome,
        dosagem: corpo.dosagem,
        instrucoes_armazenamento: corpo.instrucoes_armazenamento,
        tratamento: { intervalo_minutos: corpo.intervalo_minutos, quantidade_dose: corpo.quantidade_dose, proxima_dose_em: corpo.primeira_dose_em },
        abastecimento: comp ? {
          id_compartimento: comp.id_compartimento, numero_compartimento: comp.numero_compartimento, id_dispositivo: disp.id_dispositivo,
          data_abastecimento: new Date().toISOString(), quantidade_inicial: corpo.quantidade_abastecida, quantidade_atual: corpo.quantidade_abastecida,
        } : null,
      };
      estado.medicamentos.push(med);
      return [201, montarMedicamento(med)];
    }
    case /^PATCH \/medicamentos\/[^/]+$/.test(rota): {
      const med = estado.medicamentos.find(m => m.id_medicamento === caminho.split("/")[2]);
      if (!med) throw new ErroHttp(404, "Medicamento nao encontrado.");
      texto(corpo, "nome", { min: 1, max: 180, opcional: true });
      inteiro(corpo, "quantidade_dose", { gt: 0, le: 20, opcional: true });
      inteiro(corpo, "intervalo_minutos", { gt: 0, le: 60 * 24 * 7, opcional: true });
      for (const c of ["nome", "dosagem", "instrucoes_armazenamento"]) if (c in corpo) med[c] = corpo[c];
      for (const c of ["quantidade_dose", "intervalo_minutos"]) if (c in corpo) med.tratamento[c] = corpo[c];
      return [200, montarMedicamento(med)];
    }
    case /^DELETE \/medicamentos\/[^/]+$/.test(rota): {
      const id = caminho.split("/")[2];
      const antes = estado.medicamentos.length;
      estado.medicamentos = estado.medicamentos.filter(m => m.id_medicamento !== id);
      if (antes === estado.medicamentos.length) throw new ErroHttp(404, "Medicamento nao encontrado.");
      return [204, null];
    }
    case rota === "POST /abastecimentos": {
      inteiro(corpo, "quantidade", { gt: 0, le: 1000 });
      const med = estado.medicamentos.find(m => m.id_medicamento === corpo.id_medicamento);
      const disp = estado.dispositivos.find(d => d.compartimento.some(c => c.id_compartimento === corpo.id_compartimento));
      const comp = disp.compartimento.find(c => c.id_compartimento === corpo.id_compartimento);
      med.abastecimento = {
        id_compartimento: comp.id_compartimento, numero_compartimento: comp.numero_compartimento, id_dispositivo: disp.id_dispositivo,
        data_abastecimento: new Date().toISOString(), quantidade_inicial: corpo.quantidade, quantidade_atual: corpo.quantidade,
      };
      return [201, med.abastecimento];
    }
    case /^GET \/historico$/.test(rota):
      return [200, estado.historico];
    case /^GET \/alertas$/.test(rota):
      return [200, estado.alertas];
    case /^POST \/alertas\/[^/]+\/visto$/.test(rota): {
      const a = estado.alertas.find(x => x.id_alerta === caminho.split("/")[2]);
      if (a) a.visualizado = true;
      return [200, a];
    }
    case /^POST \/dispositivos\/[^/]+\/alarme$/.test(rota):
      return [200, { ok: true }];
    case /^GET \/dispositivos\/[^/]+\/hardware$/.test(rota):
      return [200, { telemetria: null, alarme_pendente: null }];
    case /^GET \/dispositivos\/[^/]+\/(acessos|token)$/.test(rota):
      return [200, caminho.endsWith("token") ? { token_dispositivo: "tok" } : []];
    default:
      throw new ErroHttp(404, `Rota nao existe na API falsa: ${rota}`);
  }
}

// Liga a API falsa numa página do Playwright. Devolve o estado (para conferir efeitos) e
// a lista de requisições recebidas (para conferir que o front não chamou a API, por exemplo).
export async function ligarApiFalsa(page, estado = criarEstado()) {
  const requisicoes = [];
  await servirFonteDeIconesLocal(page);
  await page.route("http://localhost:8000/**", async rota => {
    const req = rota.request();
    const url = new URL(req.url());
    const corpo = req.postData() ? JSON.parse(req.postData()) : {};
    requisicoes.push({ metodo: req.method(), caminho: url.pathname, corpo });
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (req.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: cors });
    let status, dados;
    try {
      const autorizado = /^Bearer token-/.test(req.headers().authorization || "");
      [status, dados] = tratar(estado, req.method(), url.pathname, corpo, autorizado);
    } catch (erro) {
      if (erro instanceof ErroValidacao) [status, dados] = [422, { detail: erro.detalhe }];
      else if (erro instanceof ErroHttp) [status, dados] = [erro.status, { detail: erro.message }];
      else throw erro;
    }
    await rota.fulfill({ status, headers: cors, contentType: "application/json", body: dados === null ? "" : JSON.stringify(dados) });
  });
  return { estado, requisicoes };
}
