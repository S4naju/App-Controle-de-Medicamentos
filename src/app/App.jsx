import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import "./extra.css";
import { Api, definirAoExpirar, lerSessao, sair } from "./api";
import { Icon, Toast, idade, iniciais } from "./comum";
import { ModalReceita, useAcoesReceita } from "./Receitas";
import Entrada from "./telas/Entrada";
import EscolhaDispensador from "./telas/EscolhaDispensador";
import Home from "./telas/Home";
import Medicamentos from "./telas/Medicamentos";
import Historico from "./telas/Historico";
import Hardware from "./telas/Hardware";
import PacientesDemo from "./telas/PacientesDemo";

const ATUALIZAR_A_CADA_MS = 30_000;
const CHAVE_DISPOSITIVO = "caresync.dispositivo";
const ROTA_EXEMPLOS = "#/pacientes";

// Rota simples por hash: #/pacientes abre a vitrine de pacientes de exemplo (com ou sem login).
function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const mudar = () => setHash(window.location.hash);
    window.addEventListener("hashchange", mudar);
    return () => window.removeEventListener("hashchange", mudar);
  }, []);
  return hash;
}

const abrirExemplos = () => { window.location.hash = ROTA_EXEMPLOS; };
const fecharExemplos = () => { window.history.pushState("", document.title, window.location.pathname + window.location.search); window.dispatchEvent(new HashChangeEvent("hashchange")); };

const TITULOS = {
  home: "Visão geral",
  medicines: "Medicamentos",
  history: "Histórico de doses",
  device: "Monitoramento do dispositivo",
};

function useFonteDeIcones() {
  useEffect(() => {
    const linkId = "google-material-symbols";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400..700,0..1,0";
      document.head.appendChild(link);
    }
  }, []);
}

// Fluxo: "entrada" (login/cadastro) -> "dispositivos" (escolha do dispensador) -> painel do paciente
export default function App() {
  useFonteDeIcones();
  const [logado, setLogado] = useState(Boolean(lerSessao()));
  const [toast, setToast] = useState(null);
  const hash = useHash();

  const avisar = useCallback((texto, tipo = "ok") => {
    setToast({ texto, tipo });
    setTimeout(() => setToast(null), tipo === "erro" ? 5000 : 3200);
  }, []);

  useEffect(() => definirAoExpirar(() => setLogado(false)), []);

  if (hash === ROTA_EXEMPLOS) {
    return <PacientesDemo voltar={fecharExemplos} textoVoltar={logado ? "Voltar ao painel" : "Voltar ao login"} />;
  }
  if (!logado) return <Entrada verExemplos={abrirExemplos} aoEntrar={msg => { setLogado(true); avisar(msg); }} />;
  return <Logado avisar={avisar} toast={toast} aoSair={() => { sair(); localStorage.removeItem(CHAVE_DISPOSITIVO); setLogado(false); }} />;
}

function Logado({ avisar, toast, aoSair }) {
  const [usuario, setUsuario] = useState(null);
  const [pacientes, setPacientes] = useState([]);
  const [dispositivos, setDispositivos] = useState([]);
  const [idDispositivo, setIdDispositivo] = useState(localStorage.getItem(CHAVE_DISPOSITIVO) || null);
  const [carregado, setCarregado] = useState(false);

  const carregarBase = useCallback(async () => {
    try {
      const [eu, ps, ds] = await Promise.all([Api.eu(), Api.pacientes(), Api.dispositivos()]);
      setUsuario(eu);
      setPacientes(ps);
      setDispositivos(ds);
    } catch (err) {
      avisar(err.message, "erro");
    } finally {
      setCarregado(true);
    }
  }, [avisar]);

  useEffect(() => {
    carregarBase();
  }, [carregarBase]);

  function escolher(dev) {
    localStorage.setItem(CHAVE_DISPOSITIVO, dev.id_dispositivo);
    setIdDispositivo(dev.id_dispositivo);
    carregarBase();
  }

  function trocar() {
    localStorage.removeItem(CHAVE_DISPOSITIVO);
    setIdDispositivo(null);
    carregarBase();
  }

  const dispositivo = dispositivos.find(d => d.id_dispositivo === idDispositivo);

  if (!carregado) {
    return <div className="cs-entry-page"><p className="cs-empty">Carregando...</p></div>;
  }

  if (!dispositivo) {
    return (
      <EscolhaDispensador usuario={usuario} dispositivos={dispositivos} pacientes={pacientes} aoEscolher={escolher}
        aoSair={aoSair} recarregar={carregarBase} toast={toast} avisar={avisar} />
    );
  }

  const paciente = pacientes.find(p => p.id_paciente === dispositivo.id_paciente);
  return (
    <Painel usuario={usuario} dispositivo={dispositivo} paciente={paciente} dispositivos={dispositivos} pacientes={pacientes}
      escolher={escolher} trocar={trocar} aoSair={aoSair} avisar={avisar} toast={toast} recarregarBase={carregarBase} />
  );
}

function Painel({ usuario, dispositivo, paciente, dispositivos, pacientes, escolher, trocar, aoSair, avisar, toast, recarregarBase }) {
  const [aba, setAba] = useState("home");
  const [dados, setDados] = useState({ medicamentos: [], historico: [], alertas: [] });
  const [modal, setModal] = useState(null); // { editando: med | null }
  const idPaciente = dispositivo.id_paciente;

  const recarregar = useCallback(async () => {
    try {
      const [medicamentos, historico, alertas] = await Promise.all([
        Api.medicamentos(idPaciente),
        Api.historico(idPaciente),
        Api.alertas(idPaciente),
      ]);
      setDados({ medicamentos, historico, alertas });
    } catch (err) {
      avisar(err.message, "erro");
    }
  }, [idPaciente, avisar]);

  useEffect(() => {
    recarregar();
    const id = setInterval(() => {
      recarregar();
      recarregarBase(); // status online/offline do dispensador
    }, ATUALIZAR_A_CADA_MS);
    return () => clearInterval(id);
  }, [recarregar, recarregarBase]);

  const acoes = useAcoesReceita({ dispositivo, medicamentos: dados.medicamentos, recarregar, avisar });
  const props = {
    ...dados,
    dispositivo,
    paciente,
    acoes,
    recarregar,
    recarregarBase,
    avisar,
    irPara: setAba,
    abrirNovo: () => setModal({ editando: null }),
    abrirEdicao: med => setModal({ editando: med }),
  };
  const naoVistos = dados.alertas.filter(a => !a.visualizado).length;

  return (
    <div className="cs-app-layout">
      <Toast toast={toast} />

      {modal && (
        <ModalReceita dispositivo={dispositivo} idPaciente={idPaciente} medicamentos={dados.medicamentos}
          editando={modal.editando} avisar={avisar} fechar={() => setModal(null)}
          aoSalvar={() => { setModal(null); recarregar(); }} />
      )}

      <aside className="cs-sidebar">
        <div className="cs-sidebar-brand">
          <div className="cs-brand-icon-box"><Icon name="heart_plus" size={24} /></div>
          <div>
            <h2>Care<span>Sync</span></h2>
            <span>Controle de medicação</span>
          </div>
        </div>

        <div className="cs-nav-label">MENU PRINCIPAL</div>

        <nav className="cs-nav-menu">
          <BotaoMenu aba="home" atual={aba} ir={setAba} icone="home" texto="Home" badge={naoVistos} />
          <BotaoMenu aba="medicines" atual={aba} ir={setAba} icone="medication" texto="Medicamentos" />
          <BotaoMenu aba="history" atual={aba} ir={setAba} icone="history" texto="Histórico" />
          <BotaoMenu aba="device" atual={aba} ir={setAba} icone="memory" texto="Dispositivo" />
          <button type="button" onClick={abrirExemplos}>
            <Icon name="groups" size={20} />
            <span>Pacientes de exemplo</span>
          </button>
        </nav>

        <div className="cs-sidebar-footer">
          <div className="cs-user-pill">
            <div className="cs-user-avatar"><Icon name="person" size={20} /></div>
            <div className="cs-user-meta">
              <strong>{usuario?.nome}</strong>
              <span>{dispositivo.proprietario ? "Responsável principal" : "Cuidador vinculado"}</span>
            </div>
          </div>
          <button type="button" className="cs-switch-dev-btn" onClick={trocar}>
            <Icon name="swap_horiz" size={16} />
            <span>Trocar Dispositivo</span>
          </button>
        </div>
      </aside>

      <div className="cs-main-wrapper">
        <header className="cs-main-topbar">
          <div className="cs-topbar-left">
            <SeletorPaciente dispositivo={dispositivo} paciente={paciente} dispositivos={dispositivos}
              pacientes={pacientes} escolher={escolher} verTodos={trocar} />
            <h2>{TITULOS[aba]}</h2>
          </div>

          <div className="cs-topbar-right">
            <div className={`cs-conn-badge ${dispositivo.online ? "" : "offline"}`}>
              <span className={dispositivo.online ? "online-dot" : "offline-dot"}></span>
              <span>{dispositivo.online ? "Dispensador online" : "Dispensador offline"}</span>
            </div>
            <button className="cs-profile-btn" onClick={aoSair} title="Sair da conta">
              <Icon name="logout" size={19} />
            </button>
          </div>
        </header>

        {aba === "home" && <Home {...props} />}
        {aba === "medicines" && <Medicamentos {...props} />}
        {aba === "history" && <Historico {...props} />}
        {aba === "device" && <Hardware {...props} />}

        <footer className="cs-footer">CareSync © 2026 • Sistema de Gestão e Controle Inteligente de Medicação</footer>
      </div>
    </div>
  );
}

function BotaoMenu({ aba, atual, ir, icone, texto, badge }) {
  return (
    <button className={atual === aba ? "active" : ""} onClick={() => ir(aba)}>
      <Icon name={icone} size={20} filled={atual === aba} />
      <span>{texto}</span>
      {badge ? <span className="cs-nav-badge">{badge}</span> : null}
    </button>
  );
}

// Seletor de paciente no topo: mostra o paciente atual e troca de dispensador sem sair do painel.
function SeletorPaciente({ dispositivo, paciente, dispositivos, pacientes, escolher, verTodos }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);
  const pacientePorId = Object.fromEntries(pacientes.map(p => [p.id_paciente, p]));
  const anos = idade(paciente?.data_nascimento);

  useEffect(() => {
    if (!aberto) return;
    const fechar = e => ref.current && !ref.current.contains(e.target) && setAberto(false);
    const esc = e => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div className="cs-patient-switch" ref={ref}>
      <button type="button" className="cs-patient-trigger" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <span className="cs-patient-avatar">{iniciais(paciente?.nome)}</span>
        <span className="cs-patient-text">
          <strong>{paciente?.nome || "Paciente"}</strong>
          <small>
            {anos !== null ? `${anos} anos • ` : ""}
            {dispositivo.numero_serie}
          </small>
        </span>
        <span className={dispositivo.online ? "online-dot" : "offline-dot"}></span>
        <Icon name={aberto ? "expand_less" : "expand_more"} size={20} />
      </button>

      {aberto && (
        <div className="cs-patient-menu" role="listbox">
          <span className="cs-kicker">TROCAR DE PACIENTE</span>
          {dispositivos.map(d => {
            const p = pacientePorId[d.id_paciente];
            const a = idade(p?.data_nascimento);
            const atual = d.id_dispositivo === dispositivo.id_dispositivo;
            return (
              <button key={d.id_dispositivo} type="button" role="option" aria-selected={atual}
                className={`cs-patient-option ${atual ? "atual" : ""}`}
                onClick={() => { setAberto(false); if (!atual) escolher(d); }}>
                <span className="cs-patient-avatar">{iniciais(p?.nome)}</span>
                <span className="cs-patient-text">
                  <strong>{p?.nome || "Paciente"}</strong>
                  <small>{a !== null ? `${a} anos • ` : ""}{d.numero_serie}</small>
                </span>
                <span className={`cs-dev-status ${d.online ? "online" : "offline"}`}>
                  <span className="dot"></span>{d.online ? "Online" : "Offline"}
                </span>
                {atual && <Icon name="check" size={18} />}
              </button>
            );
          })}
          <button type="button" className="cs-patient-all" onClick={() => { setAberto(false); verTodos(); }}>
            <Icon name="grid_view" size={17} /> Ver todos os dispensadores / cadastrar novo
          </button>
        </div>
      )}
    </div>
  );
}
