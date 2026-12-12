import { useCallback, useEffect, useState } from "react";
import "./App.css";
import "./extra.css";
import { Api, definirAoExpirar, lerSessao, sair } from "./api";
import Login from "./Login";
import Painel from "./paginas/Painel";
import Medicamentos from "./paginas/Medicamentos";
import Historico from "./paginas/Historico";
import Dispensador from "./paginas/Dispensador";
import { Icon } from "./util";

const ATUALIZAR_A_CADA_MS = 30_000;
const CHAVE_PACIENTE = "caresync.paciente";

const TITULOS = {
  dashboard: "Visão Geral",
  medicines: "Meus Medicamentos",
  history: "Histórico de Doses",
  device: "Status do Dispensador",
};

function useFonteDeIcones() {
  useEffect(() => {
    const linkId = "google-material-symbols";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0";
      document.head.appendChild(link);
    }
  }, []);
}

export default function App() {
  useFonteDeIcones();
  const [logado, setLogado] = useState(Boolean(lerSessao()));

  useEffect(() => definirAoExpirar(() => setLogado(false)), []);

  if (!logado) return <Login aoEntrar={() => setLogado(true)} />;
  return <Aplicativo aoSair={() => { sair(); setLogado(false); }} />;
}

function Aplicativo({ aoSair }) {
  const [activePage, setActivePage] = useState("dashboard");
  const [toast, setToast] = useState(null);
  const [usuario, setUsuario] = useState(null);
  const [pacientes, setPacientes] = useState([]);
  const [idPaciente, setIdPaciente] = useState(localStorage.getItem(CHAVE_PACIENTE) || "");
  const [dados, setDados] = useState({ medicamentos: [], historico: [], alertas: [], dispositivos: [] });
  const [carregando, setCarregando] = useState(true);

  const avisar = useCallback((texto, tipo = "ok") => {
    setToast({ texto, tipo });
    setTimeout(() => setToast(null), 3500);
  }, []);

  // Usuário e pacientes
  useEffect(() => {
    Promise.all([Api.eu(), Api.pacientes()])
      .then(([eu, lista]) => {
        setUsuario(eu);
        setPacientes(lista);
        setIdPaciente(atual => (lista.some(p => p.id_paciente === atual) ? atual : lista[0]?.id_paciente || ""));
      })
      .catch(err => avisar(err.message, "erro"));
  }, [avisar]);

  useEffect(() => {
    if (idPaciente) localStorage.setItem(CHAVE_PACIENTE, idPaciente);
  }, [idPaciente]);

  const recarregar = useCallback(async () => {
    if (!idPaciente) return;
    try {
      const [medicamentos, historico, alertas, dispositivos] = await Promise.all([
        Api.medicamentos(idPaciente),
        Api.historico(idPaciente),
        Api.alertas(idPaciente),
        Api.dispositivos(),
      ]);
      setDados({ medicamentos, historico, alertas, dispositivos });
    } catch (err) {
      avisar(err.message, "erro");
    } finally {
      setCarregando(false);
    }
  }, [idPaciente, avisar]);

  // Atualiza ao trocar de paciente e a cada 30 s (status do dispensador, doses e alertas).
  useEffect(() => {
    setCarregando(true);
    recarregar();
    const id = setInterval(recarregar, ATUALIZAR_A_CADA_MS);
    return () => clearInterval(id);
  }, [recarregar]);

  async function novoPaciente() {
    const nome = window.prompt("Nome do novo paciente:");
    if (!nome?.trim()) return;
    try {
      const p = await Api.criarPaciente({ nome: nome.trim() });
      setPacientes(lista => [...lista, p]);
      setIdPaciente(p.id_paciente);
      avisar(`Paciente ${p.nome} cadastrado.`);
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  const dispositivo = dados.dispositivos.find(d => d.id_paciente === idPaciente) || null;
  const alertasNaoVistos = dados.alertas.filter(a => !a.visualizado);
  const contexto = { ...dados, dispositivo, idPaciente, recarregar, avisar, irPara: setActivePage, usuario };

  return (
    <div className="app">
      {toast && (
        <div className={`toast ${toast.tipo === "erro" ? "toast-error" : ""}`}>
          <Icon name={toast.tipo === "erro" ? "error" : "check_circle"} size={18} />
          <span>{toast.texto}</span>
        </div>
      )}

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Icon name="heart_plus" size={26} />
          </div>
          <div>
            <h2>Care Sync</h2>
            <span>Smart Dispenser</span>
          </div>
        </div>

        <div className="menu-label">NAVEGAÇÃO</div>

        <nav>
          <BotaoMenu pagina="dashboard" atual={activePage} ir={setActivePage} icone="dashboard" texto="Visão Geral"
            badge={alertasNaoVistos.length || null} />
          <BotaoMenu pagina="medicines" atual={activePage} ir={setActivePage} icone="medication" texto="Medicamentos"
            badge={dados.medicamentos.length} />
          <BotaoMenu pagina="history" atual={activePage} ir={setActivePage} icone="history" texto="Histórico" />
          <BotaoMenu pagina="device" atual={activePage} ir={setActivePage} icone="memory" texto="Dispensador" />
        </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar">
            <Icon name="person" size={20} />
          </div>
          <div className="user-info">
            <strong>{usuario?.nome || "Responsável"}</strong>
            <span>{usuario?.email || "Cuidador"}</span>
          </div>
          <button className="icon-button" title="Sair" onClick={aoSair}>
            <Icon name="logout" size={19} />
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <span className="welcome">Painel de Monitoramento</span>
            <h2>{TITULOS[activePage]}</h2>
          </div>

          <div className="topbar-right">
            <label className="patient-select">
              <Icon name="elderly" size={17} />
              <select value={idPaciente} onChange={e => setIdPaciente(e.target.value)} aria-label="Paciente">
                {pacientes.map(p => (
                  <option key={p.id_paciente} value={p.id_paciente}>{p.nome}</option>
                ))}
              </select>
              <button className="icon-button small" title="Novo paciente" onClick={novoPaciente}>
                <Icon name="person_add" size={17} />
              </button>
            </label>
            <div className="connection">
              <span className={dispositivo?.online ? "online-dot" : "offline-dot"}></span>
              {dispositivo ? (dispositivo.online ? "Dispositivo Online" : "Dispositivo Offline") : "Sem dispensador"}
            </div>
            <button className="icon-button mobile-only" title="Sair" onClick={aoSair}>
              <Icon name="logout" size={19} />
            </button>
          </div>
        </header>

        {carregando && !dados.medicamentos.length ? (
          <section className="content"><p className="empty">Carregando...</p></section>
        ) : (
          <>
            {activePage === "dashboard" && <Painel {...contexto} />}
            {activePage === "medicines" && <Medicamentos {...contexto} />}
            {activePage === "history" && <Historico {...contexto} />}
            {activePage === "device" && <Dispensador {...contexto} />}
          </>
        )}

        <footer>Care Sync © 2026 • Sistema Inteligente de Controle de Medicação</footer>
      </main>
    </div>
  );
}

function BotaoMenu({ pagina, atual, ir, icone, texto, badge }) {
  return (
    <button className={atual === pagina ? "active" : ""} onClick={() => ir(pagina)}>
      <Icon name={icone} size={20} />
      {texto}
      {badge ? <span className="nav-badge">{badge}</span> : null}
    </button>
  );
}
