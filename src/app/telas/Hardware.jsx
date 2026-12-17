import { useCallback, useEffect, useState } from "react";
import { Api } from "../api";
import { Icon, dataHora, hora } from "../comum";

const ALARME_ATIVO_MS = 20_000;

export default function Hardware({ dispositivo, paciente, medicamentos, acoes, recarregar, recarregarBase, avisar }) {
  const [hw, setHw] = useState(null);
  const [token, setToken] = useState(null);
  const [acessos, setAcessos] = useState([]);
  const [ocupado, setOcupado] = useState(null);

  const atualizar = useCallback(() => {
    Api.hardware(dispositivo.id_dispositivo).then(setHw).catch(() => {});
  }, [dispositivo.id_dispositivo]);

  useEffect(() => {
    atualizar();
    const id = setInterval(atualizar, 5000);
    return () => clearInterval(id);
  }, [atualizar]);

  // Mantem o selo do topo em sincronia com o status ao vivo.
  useEffect(() => {
    if (hw && hw.online !== dispositivo.online) recarregarBase();
  }, [hw?.online, dispositivo.online, recarregarBase]);

  useEffect(() => {
    Api.acessos(dispositivo.id_dispositivo).then(setAcessos).catch(() => setAcessos([]));
  }, [dispositivo.id_dispositivo]);

  const t = hw?.telemetria || {};
  const sit = hw?.situacao || {};
  const alarme = hw?.ultimo_alarme;
  const alarmeAtivo = alarme && (!alarme.entregue_em || Date.now() - new Date(alarme.entregue_em).getTime() < ALARME_ATIVO_MS);
  const aguardando = hw?.aguardando_retirada || [];
  const destravada = aguardando.length > 0;
  // Status ao vivo (a cada 5 s); antes da primeira resposta usa o da lista de dispensadores.
  const online = hw ? hw.online : dispositivo.online;
  const ultimoContato = hw ? hw.ultimo_contato : dispositivo.ultimo_contato;

  async function simularLeitura(dados, mensagem) {
    try {
      await Api.simularTelemetria(dispositivo.id_dispositivo, dados);
      avisar(mensagem);
      atualizar();
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  async function simularQueda(med) {
    setOcupado(med.id_medicamento);
    try {
      await Api.simularQueda(dispositivo.id_dispositivo, med.id_medicamento);
      avisar(`Queda confirmada pelo sensor! ${med.nome} registrado no histórico.`);
      recarregar();
      atualizar();
    } catch (err) {
      avisar(err.message, "erro");
    } finally {
      setOcupado(null);
    }
  }

  async function dispararAlarme() {
    await acoes.testarAlarme(null);
    atualizar();
  }

  async function mostrarToken() {
    try {
      setToken((await Api.tokenDispositivo(dispositivo.id_dispositivo)).token_dispositivo);
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  async function revogar(a) {
    if (!window.confirm(`Remover o acesso de ${a.nome}?`)) return;
    try {
      await Api.revogarAcesso(dispositivo.id_dispositivo, a.id_usuario);
      setAcessos(lista => lista.map(x => (x.id_usuario === a.id_usuario ? { ...x, ativo: false } : x)));
      avisar("Acesso removido.");
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  const uvOk = sit.uv !== "ALERTA";
  const umidOk = sit.umidade !== "ALERTA";
  const tempOk = sit.temperatura !== "ALERTA";
  const origem = t.origem === "SIMULACAO" ? " (simulado)" : "";

  return (
    <main className="cs-content">
      <div className="cs-welcome-row">
        <div>
          <h3>Monitoramento do dispositivo</h3>
          <p>Informações e telemetria do dispensador físico (atualiza a cada 5 segundos).</p>
        </div>
      </div>

      <div className="cs-hw-card">
        <div className="cs-hw-top">
          <div className="cs-hw-chip-icon"><Icon name="memory" size={28} /></div>
          <div>
            <h4>Dispensador {dispositivo.mac_address}</h4>
            <span>
              Microcontrolador ESP32 • Paciente: {paciente?.nome} • último contato {dataHora(ultimoContato)}
              {dispositivo.ultimo_ip ? ` • último IP ${dispositivo.ultimo_ip}` : ""}
            </span>
          </div>
          <span className={`cs-status-pill ${online ? "green" : "danger"}`}>
            {online ? "Conectado" : "Offline"}
          </span>
        </div>

        <div className="cs-hw-modules-grid">
          <div className="cs-mod-item">
            <Icon name={online ? "wifi" : "wifi_off"} size={20} />
            <div>
              <strong>Conexão</strong>
              <span>{online ? "Wi-Fi / HTTPS ativo" : "Sem contato há mais de 5 min"}</span>
            </div>
          </div>
          <div className="cs-mod-item">
            <Icon name="lock" size={20} />
            <div>
              <strong>Trava das gavetas</strong>
              <span>{destravada ? `Gaveta #${aguardando[0].numero_compartimento} liberada` : "Todas travadas"}</span>
            </div>
          </div>
          <div className="cs-mod-item">
            <Icon name="sensors" size={20} />
            <div>
              <strong>Sensor de presença (IR)</strong>
              <span>{destravada ? "Aguardando retirada" : "Em espera"}</span>
            </div>
          </div>
          <div className="cs-mod-item">
            <Icon name="notifications_active" size={20} />
            <div>
              <strong>Alarme sonoro e LED</strong>
              <span>
                {alarmeAtivo
                  ? alarme.entregue_em ? "TOCANDO AGORA" : "Enviado, aguardando o ESP32"
                  : "Pronto para disparo"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="cs-hw-card">
        <div className="cs-hw-section-header">
          <h4>
            <Icon name="thermostat" size={19} /> Telemetria Ambiental da Câmara do Dispensador
          </h4>
          <div className="cs-sim-controls">
            <button type="button" className="cs-sim-btn"
              onClick={() => (uvOk
                ? simularLeitura({ uv_index: 4 }, "Simulação: luz entrando na câmara (UV 4).")
                : simularLeitura({ uv_index: 0 }, "Simulação: tampa fechada (UV 0)."))}>
              UV: {t.uv_index ?? "—"} ({uvOk ? "Simular Luz Aberta" : "Fechar Tampa"})
            </button>
            <button type="button" className="cs-sim-btn"
              onClick={() => (umidOk
                ? simularLeitura({ umidade: 68 }, "Simulação: umidade externa (68%).")
                : simularLeitura({ umidade: 32 }, "Simulação: umidade normalizada (32%)."))}>
              Umidade: {t.umidade ?? "—"}% ({umidOk ? "Simular Externa" : "Normalizar"})
            </button>
          </div>
        </div>

        <div className="cs-telemetry-grid">
          <div className={`cs-telem-box ${t.uv_index == null ? "neutral" : uvOk ? "green" : "amber"}`}>
            <span className="telem-label">BLINDAGEM SOLAR UV</span>
            <h3>{t.uv_index == null ? "Sem leitura" : uvOk ? `100% Protegido (${t.uv_index} UV)` : `Alerta Exposição (${t.uv_index} UV)`}</h3>
            <p>A carcaça com aditivo anti-UV impede radiação direta sobre os comprimidos.</p>
          </div>
          <div className={`cs-telem-box ${t.umidade == null ? "neutral" : umidOk ? "cyan" : "amber"}`}>
            <span className="telem-label">VEDAÇÃO COM BORRACHA</span>
            <h3>{t.umidade == null ? "Sem leitura" : `${t.umidade}% Umidade Relativa`}</h3>
            <p>O anel perimetral de borracha isola o ar externo, mantendo os comprimidos secos.</p>
          </div>
          <div className={`cs-telem-box ${t.temperatura == null ? "neutral" : tempOk ? "neutral" : "amber"}`}>
            <span className="telem-label">TEMPERATURA INTERNA</span>
            <h3>{t.temperatura == null ? "Sem leitura" : `${t.temperatura} °C`}</h3>
            <p>Teto de estabilidade de 30 °C para os comprimidos fora do blister.</p>
          </div>
        </div>
        <p className="cs-form-hint">
          {t.recebido_em ? `Última leitura${origem}: ${hora(t.recebido_em)}.` : "O ESP32 ainda não enviou leituras."} Os
          botões acima simulam leituras para a demonstração.
        </p>
      </div>

      <div className="cs-hw-card">
        <h4 className="cs-hw-title-simple">
          <Icon name="grid_view" size={19} /> Mapeamento Físico das {dispositivo.compartimento.length} Gavetas do Hardware
        </h4>

        <div className="cs-8drawers-grid">
          {dispositivo.compartimento.map(g => {
            const med = medicamentos.find(m => m.abastecimento?.id_compartimento === g.id_compartimento);
            const liberada = aguardando.find(a => a.numero_compartimento === g.numero_compartimento);
            return (
              <div key={g.id_compartimento} className={`cs-hw-drawer ${med ? "occupied" : "free"}`}>
                <div className="hw-drawer-top">
                  <span>Gaveta #{g.numero_compartimento}</span>
                  <span className="badge">{liberada ? "LIBERADA" : med ? "OCUPADA" : "LIVRE"}</span>
                </div>
                {med ? (
                  <>
                    <strong>{med.nome}</strong>
                    <small>
                      {med.dosagem ? `${med.dosagem} • ` : ""}
                      {med.abastecimento.quantidade_atual} comp. • próxima {hora(med.tratamento.proxima_dose_em)}
                    </small>
                    <span className="ok-tag">✓ Borracha & UV OK</span>
                    <button type="button" className="cs-drop-btn" disabled={ocupado === med.id_medicamento}
                      onClick={() => simularQueda(med)}>
                      {ocupado === med.id_medicamento ? "Simulando..." : "Simular Queda"}
                    </button>
                  </>
                ) : (
                  <div className="hw-drawer-empty">Pronta para receber prescrição</div>
                )}
              </div>
            );
          })}
        </div>
        <p className="cs-form-hint">
          "Simular Queda" faz o mesmo caminho do ESP32: libera a próxima dose e confirma a retirada pelo sensor.
          Fica registrado no histórico e baixa o estoque da gaveta.
        </p>
      </div>

      <div className="cs-hw-card">
        <div className="cs-hw-section-header">
          <h4>
            <Icon name="sensors" size={19} /> Dispensador Físico Inteligente (Hardware)
          </h4>
          <span className="cs-rnf-badge">Sem Touchscreen (RNF09)</span>
        </div>

        <div className="cs-hw-state-list">
          <div className="state-row">
            <span>Sinalizador LED (Alto Contraste):</span>
            <strong className={alarmeAtivo ? "text-blue" : ""}>{alarmeAtivo ? "PISCANDO (ALERTA ATIVO)" : "STANDBY (DESLIGADO)"}</strong>
          </div>
          <div className="state-row">
            <span>Buzzer Piezoelétrico:</span>
            <strong className={alarmeAtivo ? "text-blue" : ""}>{alarmeAtivo ? "EMITINDO BIP SONORO" : "SILENCIOSO"}</strong>
          </div>
          <div className="state-row">
            <span>Trava Eletromecânica:</span>
            <strong>{destravada ? "DESTRAVADA (SERVO 90°)" : "TRAVADA (SERVO 0°)"}</strong>
          </div>
          {alarme && (
            <div className="state-row">
              <span>Último alarme:</span>
              <strong>
                {hora(alarme.criado_em)} • {alarme.entregue_em ? `entregue ao ESP32 às ${hora(alarme.entregue_em)}` : "aguardando o ESP32"}
              </strong>
            </div>
          )}
        </div>

        <button type="button" className="cs-wide-alarm-btn" onClick={dispararAlarme}>
          <Icon name="schedule" size={19} />
          <span>Disparar Alarme do Horário Programado</span>
        </button>
      </div>

      <div className="cs-hw-card">
        <div className="cs-hw-section-header">
          <h4>
            <Icon name="group" size={19} /> Configuração e acesso compartilhado
          </h4>
        </div>
        {dispositivo.proprietario && (
          <>
            <p className="cs-form-hint">
              Este dispensador é o ESP32 de MAC <strong>{dispositivo.mac_address}</strong>. Grave no firmware o token abaixo.
            </p>
            {token ? (
              <code className="cs-token-box">{token}</code>
            ) : (
              <button type="button" className="cs-btn-secondary" onClick={mostrarToken}>
                <Icon name="key" size={17} /> Mostrar token do ESP32
              </button>
            )}
          </>
        )}
        <p className="cs-form-hint">
          Outros cuidadores veem este dispensador na lista de disponíveis, logo após o login, e entram com um clique.
        </p>
        <div className="cs-hw-state-list">
          {acessos.filter(a => a.ativo).map(a => (
            <div className="state-row" key={a.id_usuario}>
              <span><Icon name="person" size={16} /> {a.nome} (desde {dataHora(a.data_vinculo)})</span>
              {dispositivo.proprietario ? (
                <button type="button" className="cs-del-small-btn" onClick={() => revogar(a)}>Remover acesso</button>
              ) : <strong>Cuidador</strong>}
            </div>
          ))}
          {!acessos.some(a => a.ativo) && (
            <div className="state-row"><span>Somente o responsável principal tem acesso.</span></div>
          )}
        </div>
      </div>
    </main>
  );
}
