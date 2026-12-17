// Cliente da API Care Sync. Guarda a sessão no localStorage e renova o token quando expira.
const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");
const CHAVE_SESSAO = "caresync.sessao";

let aoExpirar = () => {};

export function definirAoExpirar(funcao) {
  aoExpirar = funcao;
}

export function lerSessao() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_SESSAO));
  } catch {
    return null;
  }
}

function salvarSessao(sessao) {
  if (sessao) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
  else localStorage.removeItem(CHAVE_SESSAO);
}

async function chamar(caminho, { metodo = "GET", corpo, autenticado = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const sessao = lerSessao();
  if (autenticado && sessao) headers.Authorization = `Bearer ${sessao.access_token}`;

  let resposta;
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      headers,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new Error("Não foi possível falar com o servidor. Verifique sua conexão.");
  }

  if (resposta.status === 204) return null;
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const erro = new Error(mensagemDeErro(dados) || `Erro ${resposta.status}`);
    erro.status = resposta.status;
    throw erro;
  }
  return dados;
}

function mensagemDeErro(dados) {
  if (!dados) return null;
  if (typeof dados.detail === "string") return dados.detail;
  if (Array.isArray(dados.detail)) {
    return dados.detail.map(d => `${(d.loc || []).slice(1).join(".")}: ${d.msg}`).join("; ");
  }
  return null;
}

let renovando = null;

async function renovar() {
  const sessao = lerSessao();
  if (!sessao?.refresh_token) throw new Error("Sessão expirada.");
  renovando ??= chamar("/auth/refresh", {
    metodo: "POST",
    corpo: { refresh_token: sessao.refresh_token },
    autenticado: false,
  }).finally(() => (renovando = null));
  const nova = await renovando;
  salvarSessao({ ...sessao, ...nova });
}

// Requisição autenticada: se o token expirou, renova uma vez e tenta de novo.
async function api(caminho, opcoes) {
  try {
    return await chamar(caminho, opcoes);
  } catch (erro) {
    if (erro.status !== 401) throw erro;
    try {
      await renovar();
    } catch {
      sair();
      aoExpirar();
      throw new Error("Sua sessão expirou. Entre novamente.");
    }
    return chamar(caminho, opcoes);
  }
}

export async function entrar(email, senha) {
  const sessao = await chamar("/auth/login", { metodo: "POST", corpo: { email, senha }, autenticado: false });
  salvarSessao(sessao);
  return sessao;
}

export async function cadastrar(dados) {
  const sessao = await chamar("/auth/register", { metodo: "POST", corpo: dados, autenticado: false });
  salvarSessao(sessao);
  return sessao;
}

export function sair() {
  salvarSessao(null);
}

const q = params => {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return p.length ? `?${new URLSearchParams(p)}` : "";
};

export const Api = {
  eu: () => api("/auth/me"),

  // Pacientes de exemplo do banco (rota pública, sem login).
  pacientesDemo: () => chamar("/demo/pacientes", { autenticado: false }),

  pacientes: () => api("/pacientes"),
  criarPaciente: dados => api("/pacientes", { metodo: "POST", corpo: dados }),

  medicamentos: idPaciente => api(`/medicamentos${q({ id_paciente: idPaciente })}`),
  criarMedicamento: dados => api("/medicamentos", { metodo: "POST", corpo: dados }),
  atualizarMedicamento: (id, dados) => api(`/medicamentos/${id}`, { metodo: "PATCH", corpo: dados }),
  excluirMedicamento: id => api(`/medicamentos/${id}`, { metodo: "DELETE" }),
  reabastecer: dados => api("/abastecimentos", { metodo: "POST", corpo: dados }),

  historico: idPaciente => api(`/historico${q({ id_paciente: idPaciente })}`),

  alertas: idPaciente => api(`/alertas${q({ id_paciente: idPaciente })}`),
  marcarAlertaVisto: id => api(`/alertas/${id}/visto`, { metodo: "POST" }),

  dispositivos: () => api("/dispositivos"),
  cadastrarDispositivo: dados => api("/dispositivos", { metodo: "POST", corpo: dados }),
  dispositivosDisponiveis: () => api("/dispositivos/disponiveis"),
  dispositivosDetectados: () => api("/dispositivos/detectados"),
  entrarDispositivo: id => api(`/dispositivos/${id}/entrar`, { metodo: "POST" }),
  vincularDispositivo: dados => api("/dispositivos/vincular", { metodo: "POST", corpo: dados }),
  tokenDispositivo: id => api(`/dispositivos/${id}/token`),
  acessos: id => api(`/dispositivos/${id}/acessos`),
  revogarAcesso: (id, idUsuario) => api(`/dispositivos/${id}/acessos/${idUsuario}`, { metodo: "DELETE" }),

  hardware: id => api(`/dispositivos/${id}/hardware`),
  testarAlarme: (id, dados = {}) => api(`/dispositivos/${id}/alarme`, { metodo: "POST", corpo: dados }),
  simularTelemetria: (id, dados) => api(`/dispositivos/${id}/simular/telemetria`, { metodo: "POST", corpo: dados }),
  simularQueda: (id, idMedicamento) =>
    api(`/dispositivos/${id}/simular/queda`, { metodo: "POST", corpo: { id_medicamento: idMedicamento } }),
};
