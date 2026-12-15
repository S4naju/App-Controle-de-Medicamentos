import { useState } from "react";
import { Api } from "../api";
import { Icon, Marca, Toast, dataHora, idade, iniciais } from "../comum";

// Tela essencial do fluxo: cada dispensador pertence a um paciente.
export default function EscolhaDispensador({ usuario, dispositivos, pacientes, aoEscolher, aoSair, recarregar, toast, avisar }) {
  const [modal, setModal] = useState(null); // "cadastrar" | "vincular"
  const [busca, setBusca] = useState("");

  const pacientePorId = Object.fromEntries(pacientes.map(p => [p.id_paciente, p]));
  const lista = dispositivos.filter(d => {
    const nome = pacientePorId[d.id_paciente]?.nome || "";
    return `${nome} ${d.numero_serie}`.toLowerCase().includes(busca.toLowerCase());
  });

  return (
    <div className="cs-entry-page">
      <Toast toast={toast} />
      <div className="cs-entry-container">
        <div className="cs-auth-topbar">
          <Marca subtitulo={`Olá, ${usuario?.nome || ""}`} />
          <button type="button" className="cs-back-link" onClick={aoSair}>
            <Icon name="logout" size={18} />
            <span>Sair da conta</span>
          </button>
        </div>

        <div className="cs-entry-title-block">
          <span className="cs-kicker">SEUS DISPENSADORES</span>
          <h2>Selecione o dispensador para acessar</h2>
          <p>Escolha qual dispositivo CareSync você deseja gerenciar e veja a qual paciente ele pertence.</p>
        </div>

        {dispositivos.length > 5 && (
          <div className="cs-search-box">
            <Icon name="search" size={19} />
            <input placeholder="Buscar por paciente ou número de série" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
        )}

        <div className="cs-devices-grid">
          {lista.map(dev => {
            const paciente = pacientePorId[dev.id_paciente];
            const anos = idade(paciente?.data_nascimento);
            return (
              <div key={dev.id_dispositivo} className={`cs-device-select-card ${!dev.online ? "offline" : ""}`}
                onClick={() => aoEscolher(dev)} role="button" tabIndex={0}
                onKeyDown={e => e.key === "Enter" && aoEscolher(dev)}>
                <div className="cs-dev-card-top">
                  <div className="cs-dev-hw-icon">
                    <Icon name="developer_board" size={26} />
                  </div>
                  <span className={`cs-dev-status ${dev.online ? "online" : "offline"}`}>
                    <span className="dot"></span>
                    {dev.online ? "Online • Wi-Fi" : "Offline"}
                  </span>
                </div>

                <div className="cs-dev-owner-box">
                  <span className="owner-label">PACIENTE RESPONSÁVEL</span>
                  <div className="cs-patient-line">
                    <span className="cs-patient-avatar">{iniciais(paciente?.nome)}</span>
                    <h3>{paciente?.nome || "Paciente não informado"}</h3>
                  </div>
                  <span className="owner-sub">
                    {anos !== null ? `${anos} anos • ` : ""}
                    {dev.proprietario ? "Você é o responsável principal" : "Acesso compartilhado"}
                  </span>
                </div>

                <div className="cs-dev-meta-footer">
                  <div className="dev-id-tag">
                    <Icon name="memory" size={15} />
                    <span>{dev.numero_serie}</span>
                  </div>
                  <div className="dev-bat-tag">
                    <Icon name="grid_view" size={15} />
                    <span>{dev.compartimento.length} gavetas</span>
                  </div>
                </div>
                <small className="cs-dev-last">Último contato: {dataHora(dev.ultimo_contato)}</small>

                <button type="button" className="cs-dev-enter-btn">
                  <span>Acessar painel deste paciente</span>
                  <Icon name="arrow_forward" size={18} />
                </button>
              </div>
            );
          })}

          <div className="cs-device-select-card cs-add-card" onClick={() => setModal("cadastrar")} role="button" tabIndex={0}>
            <Icon name="add_circle" size={34} />
            <h3>Cadastrar novo dispensador</h3>
            <p>Informe o número de série e o paciente que vai usar o aparelho.</p>
          </div>
          <div className="cs-device-select-card cs-add-card" onClick={() => setModal("vincular")} role="button" tabIndex={0}>
            <Icon name="link" size={34} />
            <h3>Entrar em um dispensador existente</h3>
            <p>Use o número de série e a senha de vínculo passada pelo responsável.</p>
          </div>
        </div>
      </div>

      {modal === "cadastrar" && (
        <ModalCadastrar pacientes={pacientes} dispositivos={dispositivos} avisar={avisar}
          fechar={() => setModal(null)} recarregar={recarregar} aoEscolher={aoEscolher} />
      )}
      {modal === "vincular" && (
        <ModalVincular avisar={avisar} fechar={() => setModal(null)} recarregar={recarregar} />
      )}
    </div>
  );
}

function ModalCadastrar({ pacientes, dispositivos, avisar, fechar, recarregar, aoEscolher }) {
  const comDispensador = new Set(dispositivos.map(d => d.id_paciente));
  const livres = pacientes.filter(p => !comDispensador.has(p.id_paciente));
  const [form, setForm] = useState({
    id_paciente: livres[0]?.id_paciente || "novo",
    nome_paciente: "",
    data_nascimento: "",
    numero_serie: "",
    senha_vinculo: "",
    quantidade_compartimentos: 6,
  });
  const [criado, setCriado] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const campo = nome => ({ value: form[nome], onChange: e => setForm({ ...form, [nome]: e.target.value }) });

  async function enviar(e) {
    e.preventDefault();
    setEnviando(true);
    try {
      let idPaciente = form.id_paciente;
      if (idPaciente === "novo") {
        const p = await Api.criarPaciente({
          nome: form.nome_paciente.trim(),
          ...(form.data_nascimento ? { data_nascimento: form.data_nascimento } : {}),
        });
        idPaciente = p.id_paciente;
      }
      const d = await Api.cadastrarDispositivo({
        numero_serie: form.numero_serie.trim(),
        id_paciente: idPaciente,
        senha_vinculo: form.senha_vinculo,
        quantidade_compartimentos: Number(form.quantidade_compartimentos),
      });
      setCriado(d);
      await recarregar();
    } catch (err) {
      avisar(err.message, "erro");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cs-modal-overlay">
      <div className="cs-modal-card">
        <div className="cs-modal-header">
          <h3>{criado ? "Dispensador cadastrado!" : "Cadastrar novo dispensador"}</h3>
          <button type="button" className="cs-icon-close" onClick={fechar}><Icon name="close" size={20} /></button>
        </div>

        {criado ? (
          <div className="cs-modal-form">
            <p className="cs-form-hint">
              Grave no firmware do ESP32 o número de série <strong>{criado.numero_serie}</strong> e o token abaixo.
              Você pode ver o token de novo na aba Dispositivo.
            </p>
            <code className="cs-token-box">{criado.token_dispositivo}</code>
            <div className="cs-modal-actions">
              <button type="button" className="cs-primary-btn" onClick={() => aoEscolher(criado)}>
                Acessar painel deste paciente
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={enviar} className="cs-modal-form">
            <label>
              Paciente
              <select {...campo("id_paciente")}>
                {livres.map(p => <option key={p.id_paciente} value={p.id_paciente}>{p.nome}</option>)}
                <option value="novo">+ Novo paciente</option>
              </select>
            </label>
            {form.id_paciente === "novo" && (
              <div className="cs-modal-grid">
                <label>
                  Nome do paciente
                  <input required minLength={2} placeholder="Ex: Maria Almeida" {...campo("nome_paciente")} />
                </label>
                <label>
                  Data de nascimento
                  <input type="date" {...campo("data_nascimento")} />
                </label>
              </div>
            )}
            <div className="cs-modal-grid">
              <label>
                Número de série
                <input required minLength={3} placeholder="Ex: CS-0001" {...campo("numero_serie")} />
              </label>
              <label>
                Quantidade de gavetas
                <input type="number" min="1" max="32" required {...campo("quantidade_compartimentos")} />
              </label>
            </div>
            <label>
              Senha de vínculo (para outros cuidadores acessarem)
              <input type="password" required minLength={6} placeholder="Mínimo de 6 caracteres" {...campo("senha_vinculo")} />
            </label>
            <div className="cs-modal-actions">
              <button type="button" className="cs-btn-secondary" onClick={fechar}>Cancelar</button>
              <button type="submit" className="cs-primary-btn" disabled={enviando}>
                {enviando ? "Cadastrando..." : "Cadastrar dispensador"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function ModalVincular({ avisar, fechar, recarregar }) {
  const [form, setForm] = useState({ numero_serie: "", senha_vinculo: "" });
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setEnviando(true);
    try {
      await Api.vincularDispositivo({ numero_serie: form.numero_serie.trim(), senha_vinculo: form.senha_vinculo });
      await recarregar();
      avisar("Dispensador vinculado! Ele já aparece na lista.");
      fechar();
    } catch (err) {
      avisar(err.message, "erro");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cs-modal-overlay">
      <div className="cs-modal-card">
        <div className="cs-modal-header">
          <h3>Entrar em um dispensador existente</h3>
          <button type="button" className="cs-icon-close" onClick={fechar}><Icon name="close" size={20} /></button>
        </div>
        <form onSubmit={enviar} className="cs-modal-form">
          <label>
            Número de série
            <input required placeholder="Ex: CS-0001" value={form.numero_serie}
              onChange={e => setForm({ ...form, numero_serie: e.target.value })} />
          </label>
          <label>
            Senha de vínculo
            <input type="password" required value={form.senha_vinculo}
              onChange={e => setForm({ ...form, senha_vinculo: e.target.value })} />
          </label>
          <div className="cs-modal-actions">
            <button type="button" className="cs-btn-secondary" onClick={fechar}>Cancelar</button>
            <button type="submit" className="cs-primary-btn" disabled={enviando}>{enviando ? "Vinculando..." : "Vincular"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
