import { Api } from "../api";
import { ALERTA, Icon, STATUS_DOSE, dataHora, hora, intervaloTexto } from "../util";

export default function Painel({ medicamentos, historico, alertas, dispositivo, recarregar, avisar, irPara }) {
  const porHorario = [...medicamentos].sort((a, b) =>
    (a.tratamento.proxima_dose_em || "9").localeCompare(b.tratamento.proxima_dose_em || "9")
  );
  const proxima = porHorario.find(m => m.tratamento.proxima_dose_em);
  const aguardando = historico.filter(h => h.status === "LIBERADA" || h.status === "ATRASADA");
  const retiradasHoje = historico.filter(
    h => h.data_hora_retirada && new Date(h.data_hora_retirada).toDateString() === new Date().toDateString()
  );
  const naoVistos = alertas.filter(a => !a.visualizado);

  async function marcarVisto(alerta) {
    try {
      await Api.marcarAlertaVisto(alerta.id_alerta);
      recarregar();
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  return (
    <section className="content">
      {proxima && (
        <div className="hero-card">
          <div className="hero-info">
            <span className="hero-tag">
              <Icon name="schedule" size={15} /> PRÓXIMA DOSE PROGRAMADA
            </span>
            <h3>
              {proxima.nome} {proxima.dosagem && <span>• {proxima.dosagem}</span>}
            </h3>
            <p>
              Liberação prevista para <strong>{dataHora(proxima.tratamento.proxima_dose_em)}</strong>
              {proxima.abastecimento
                ? <> no compartimento <strong>{proxima.abastecimento.numero_compartimento}</strong></>
                : " (medicamento ainda não abastecido)"}
            </p>
          </div>
          <div className="hero-button hero-static">
            <Icon name="sensors" size={19} />
            Retirada confirmada pelo sensor de peso
          </div>
        </div>
      )}

      {aguardando.map(h => (
        <div key={h.id_dispensacao} className={`alert-box ${h.status === "ATRASADA" ? "danger-alert" : "warning-alert"}`}>
          <Icon name={STATUS_DOSE[h.status].icone} size={22} />
          <div>
            <strong>{h.nome_medicamento}: {STATUS_DOSE[h.status].texto.toLowerCase()}</strong>
            <p>Liberada às {hora(h.data_hora_liberacao)}. Prazo para retirada: {hora(h.prazo_retirada)}.</p>
          </div>
        </div>
      ))}

      <div className="stats-grid">
        <Estatistica icone="medication" cor="primary" titulo="Medicamentos Ativos" valor={medicamentos.length} />
        <Estatistica icone="check_circle" cor="cyan" titulo="Doses Retiradas Hoje" valor={retiradasHoje.length} />
        <Estatistica icone="notifications_active" cor="amber" titulo="Alertas Não Lidos" valor={naoVistos.length} />
      </div>

      <div className="dashboard-columns">
        <div className="column-main">
          <div className="section-title">
            <h3>
              <Icon name="schedule" size={20} /> Cronograma
            </h3>
            <button className="text-button" onClick={() => irPara("medicines")}>
              Gerenciar todos →
            </button>
          </div>

          <div className="medicine-list">
            {porHorario.map(m => (
              <div className="medicine-row" key={m.id_medicamento}>
                <div className="medicine-icon">
                  <Icon name="medication" size={21} />
                </div>
                <div className="medicine-details">
                  <strong>{m.nome}</strong>
                  <span>
                    {m.tratamento.quantidade_dose} un. {intervaloTexto(m.tratamento.intervalo_minutos)}
                    {m.abastecimento ? ` • compartimento ${m.abastecimento.numero_compartimento}` : ""}
                  </span>
                </div>
                <div className="medicine-time">
                  <Icon name="schedule" size={15} />
                  {dataHora(m.tratamento.proxima_dose_em)}
                </div>
              </div>
            ))}

            {medicamentos.length === 0 && <p className="empty">Nenhum medicamento cadastrado.</p>}
          </div>
        </div>

        <div className="column-side">
          <div className="section-title">
            <h3>
              <Icon name="notifications" size={20} /> Avisos e Segurança
            </h3>
          </div>

          {!dispositivo && (
            <div className="alert-box warning-alert">
              <Icon name="memory" size={22} />
              <div>
                <strong>Nenhum dispensador ligado a este paciente</strong>
                <p>
                  <button className="text-button" onClick={() => irPara("device")}>Cadastrar ou vincular dispensador →</button>
                </p>
              </div>
            </div>
          )}

          {naoVistos.slice(0, 8).map(a => {
            const info = ALERTA[a.tipo] || { icone: "warning", titulo: a.tipo };
            return (
              <div className={`alert-box ${info.critico ? "danger-alert" : "warning-alert"}`} key={a.id_alerta}>
                <Icon name={info.icone} size={22} />
                <div className="alert-body">
                  <strong>{info.titulo}{a.nome_medicamento ? `: ${a.nome_medicamento}` : ""}</strong>
                  <p>{a.mensagem}</p>
                  <small>{dataHora(a.data_hora)}</small>
                </div>
                <button className="icon-button small" title="Marcar como lido" onClick={() => marcarVisto(a)}>
                  <Icon name="done" size={17} />
                </button>
              </div>
            );
          })}

          <div className="alert-box sun-alert">
            <Icon name="light_mode" size={22} />
            <div>
              <strong>Proteção Térmica e Solar</strong>
              <p>Mantenha o dispensador longe da luz solar direta e umidade.</p>
            </div>
          </div>

          <div className="late-notice">
            <Icon name="info" size={20} />
            <div>
              <strong>Tolerância de 30 minutos</strong>
              <p>Alertas críticos são disparados se a retirada não for detectada pelo sensor de peso em até 30 min.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Estatistica({ icone, cor, titulo, valor }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${cor}`}>
        <Icon name={icone} size={24} />
      </div>
      <div>
        <span>{titulo}</span>
        <h2>{valor}</h2>
      </div>
    </div>
  );
}
