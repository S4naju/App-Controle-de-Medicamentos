import { useState } from "react";
import { Icon, STATUS_HISTORICO, data, hora } from "../comum";

const PERIODOS = { semanal: 7, mensal: 30 };

export default function Historico({ historico }) {
  const [periodo, setPeriodo] = useState("semanal");
  const limite = Date.now() - PERIODOS[periodo] * 86400000;

  // So entram doses que ja aconteceram (programadas futuras e canceladas ficam de fora).
  const registros = historico.filter(
    h => STATUS_HISTORICO[h.status] && new Date(h.data_hora_programada).getTime() >= limite
  );
  const contagem = cls => registros.filter(h => STATUS_HISTORICO[h.status].cls === cls).length;

  return (
    <main className="cs-content">
      <div className="cs-welcome-row">
        <div>
          <h3>Histórico de administração e Relatório</h3>
          <p>Acompanhe a adesão ao tratamento com classificação automática por horário.</p>
        </div>
        <div className="cs-period-tabs">
          <button type="button" className={periodo === "semanal" ? "active" : ""} onClick={() => setPeriodo("semanal")}>
            Relatório Semanal
          </button>
          <button type="button" className={periodo === "mensal" ? "active" : ""} onClick={() => setPeriodo("mensal")}>
            Relatório Mensal
          </button>
        </div>
      </div>

      <div className="cs-legend-banner">
        <div className="cs-legend-item green">
          <span className="dot"></span>
          <div>
            <strong>Verde: Tomou no horário ({contagem("green")})</strong>
            <span>Retirada dentro da tolerância de 30 min</span>
          </div>
        </div>
        <div className="cs-legend-item yellow">
          <span className="dot"></span>
          <div>
            <strong>Amarelo: Passou do horário e tomou ({contagem("yellow")})</strong>
            <span>Retirada realizada com atraso</span>
          </div>
        </div>
        <div className="cs-legend-item red">
          <span className="dot"></span>
          <div>
            <strong>Vermelho: Passou do horário e não tomou ({contagem("red")})</strong>
            <span>Dose não retirada ou falha na liberação</span>
          </div>
        </div>
      </div>

      <div className="cs-history-list">
        {registros.map(log => {
          const st = STATUS_HISTORICO[log.status];
          return (
            <div key={log.id_dispensacao} className={`cs-history-row-card border-${st.cls}`}>
              <div className={`cs-hist-badge-icon ${st.cls}`}>
                <Icon name={st.icon} size={22} />
              </div>
              <div className="cs-hist-main">
                <strong>{log.nome_medicamento}</strong>
                <span>
                  {log.dosagem ? `${log.dosagem} • ` : ""}
                  Programado: <strong>{hora(log.data_hora_programada)}</strong> • Retirada:{" "}
                  <strong>{log.data_hora_retirada ? hora(log.data_hora_retirada) : "Não registrada"}</strong>
                </span>
                <small>{data(log.data_hora_programada)}</small>
              </div>
              <span className={`cs-hist-pill ${st.cls}`}>{st.label}</span>
            </div>
          );
        })}
        {!registros.length && <p className="cs-empty">Nenhum registro neste período.</p>}
      </div>
    </main>
  );
}
