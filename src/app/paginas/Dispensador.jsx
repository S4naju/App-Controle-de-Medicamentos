import { useEffect, useState } from "react";
import { Api } from "../api";
import { Icon, dataHora } from "../util";

export default function Dispensador({ dispositivo, medicamentos, idPaciente, recarregar, avisar }) {
  const [token, setToken] = useState(null);
  const [acessos, setAcessos] = useState([]);

  useEffect(() => {
    setToken(null);
    if (!dispositivo) return;
    Api.acessos(dispositivo.id_dispositivo).then(setAcessos).catch(() => setAcessos([]));
  }, [dispositivo?.id_dispositivo]);

  if (!dispositivo) {
    return <SemDispensador idPaciente={idPaciente} recarregar={recarregar} avisar={avisar} aoCadastrar={setToken} token={token} />;
  }

  async function mostrarToken() {
    try {
      setToken((await Api.tokenDispositivo(dispositivo.id_dispositivo)).token_dispositivo);
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  async function revogar(acesso) {
    if (!window.confirm(`Remover o acesso de ${acesso.nome}?`)) return;
    try {
      await Api.revogarAcesso(dispositivo.id_dispositivo, acesso.id_usuario);
      setAcessos(lista => lista.map(a => (a.id_usuario === acesso.id_usuario ? { ...a, ativo: false } : a)));
      avisar("Acesso removido.");
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  const noCompartimento = id => medicamentos.find(m => m.abastecimento?.id_compartimento === id);

  return (
    <section className="content">
      <div className="page-intro">
        <div>
          <h3>Monitoramento do Hardware</h3>
          <p>Status do dispensador e conteúdo de cada compartimento.</p>
        </div>
      </div>

      <div className="device-card">
        <div className="device-heading">
          <div className="device-icon">
            <Icon name="memory" size={30} />
          </div>
          <div>
            <h3>Dispensador {dispositivo.numero_serie}</h3>
            <span>Controlador ESP32 • HTTPS • último contato {dataHora(dispositivo.ultimo_contato)}</span>
          </div>
          <span className={`status ${dispositivo.online ? "status-ok" : "status-danger"}`}>
            {dispositivo.online ? "Online" : "Offline"}
          </span>
        </div>

        <div className="compartments-grid">
          {dispositivo.compartimento.map(c => {
            const m = noCompartimento(c.id_compartimento);
            const ab = m?.abastecimento;
            return (
              <div className={`compartment ${m ? "filled" : ""}`} key={c.id_compartimento}>
                <span className="compartment-number">{c.numero_compartimento}</span>
                {m ? (
                  <>
                    <strong>{m.nome}</strong>
                    <span>{ab.quantidade_atual}/{ab.quantidade_inicial} un.</span>
                    <span className={ab.situacao === "OK" ? "" : "text-danger"}>
                      {ab.situacao === "VENCIDO" ? "Prazo vencido" : `Vence ${dataHora(ab.data_limite_armazenamento)}`}
                    </span>
                  </>
                ) : (
                  <span>Vazio</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {dispositivo.proprietario && (
        <div className="form-card">
          <h3>Configuração do ESP32</h3>
          <p className="form-hint">
            Grave no firmware o número de série <strong>{dispositivo.numero_serie}</strong> e o token abaixo.
          </p>
          {token ? (
            <code className="token-box">{token}</code>
          ) : (
            <button className="cancel-button" onClick={mostrarToken}>
              <Icon name="key" size={17} /> Mostrar token do dispositivo
            </button>
          )}
        </div>
      )}

      <div className="form-card">
        <h3>Cuidadores com acesso</h3>
        <p className="form-hint">
          Outros cuidadores podem acompanhar este dispensador usando o número de série e a senha de vínculo
          (menu Dispensador → Vincular).
        </p>
        <div className="history-card flat">
          {acessos.filter(a => a.ativo).map(a => (
            <div className="history-row" key={a.id_usuario}>
              <div className="history-icon"><Icon name="person" size={22} /></div>
              <div className="medicine-details">
                <strong>{a.nome}</strong>
                <span>Vinculado em {dataHora(a.data_vinculo)}</span>
              </div>
              {dispositivo.proprietario && (
                <button className="icon-button" title="Remover acesso" onClick={() => revogar(a)}>
                  <Icon name="person_remove" size={19} />
                </button>
              )}
            </div>
          ))}
          {!acessos.some(a => a.ativo) && <p className="empty">Somente o proprietário tem acesso.</p>}
        </div>
      </div>
    </section>
  );
}

function SemDispensador({ idPaciente, recarregar, avisar, aoCadastrar, token }) {
  const [novo, setNovo] = useState({ numero_serie: "", senha_vinculo: "", quantidade_compartimentos: 4 });
  const [vinculo, setVinculo] = useState({ numero_serie: "", senha_vinculo: "" });
  const [criado, setCriado] = useState(null);

  async function cadastrar(e) {
    e.preventDefault();
    try {
      const d = await Api.cadastrarDispositivo({
        ...novo,
        id_paciente: idPaciente,
        quantidade_compartimentos: Number(novo.quantidade_compartimentos),
      });
      setCriado(d);
      aoCadastrar(d.token_dispositivo);
      avisar("Dispensador cadastrado!");
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  async function vincular(e) {
    e.preventDefault();
    try {
      await Api.vincularDispositivo(vinculo);
      avisar("Dispensador vinculado! Atualizando pacientes...");
      // Recarrega para trazer os pacientes compartilhados pelo proprietario.
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  if (criado) {
    return (
      <section className="content">
        <div className="form-card">
          <h3>Dispensador {criado.numero_serie} cadastrado</h3>
          <p className="form-hint">Grave no firmware do ESP32 o número de série e este token:</p>
          <code className="token-box">{token}</code>
          <div className="form-actions">
            <button className="primary-button" onClick={recarregar}>Continuar</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="content">
      <div className="page-intro">
        <div>
          <h3>Nenhum dispensador para este paciente</h3>
          <p>Cadastre um dispensador novo ou entre em um que outro cuidador já cadastrou.</p>
        </div>
      </div>

      <div className="dashboard-columns even">
        <form className="form-card" onSubmit={cadastrar}>
          <h3>Cadastrar dispensador</h3>
          <div className="form-grid single">
            <label>
              Número de série
              <input required minLength={3} placeholder="Ex: CS-0001" value={novo.numero_serie}
                onChange={e => setNovo({ ...novo, numero_serie: e.target.value })} />
            </label>
            <label>
              Senha de vínculo (para outros cuidadores)
              <input type="password" required minLength={6} value={novo.senha_vinculo}
                onChange={e => setNovo({ ...novo, senha_vinculo: e.target.value })} />
            </label>
            <label>
              Quantidade de compartimentos
              <input type="number" min="1" max="32" required value={novo.quantidade_compartimentos}
                onChange={e => setNovo({ ...novo, quantidade_compartimentos: e.target.value })} />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="primary-button">Cadastrar</button>
          </div>
        </form>

        <form className="form-card" onSubmit={vincular}>
          <h3>Vincular a um dispensador existente</h3>
          <div className="form-grid single">
            <label>
              Número de série
              <input required value={vinculo.numero_serie}
                onChange={e => setVinculo({ ...vinculo, numero_serie: e.target.value })} />
            </label>
            <label>
              Senha de vínculo
              <input type="password" required value={vinculo.senha_vinculo}
                onChange={e => setVinculo({ ...vinculo, senha_vinculo: e.target.value })} />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="primary-button">Vincular</button>
          </div>
        </form>
      </div>
    </section>
  );
}
