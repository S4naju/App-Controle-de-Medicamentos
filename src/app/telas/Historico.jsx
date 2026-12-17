import { useState } from "react";
import { Icon, STATUS_HISTORICO, hora } from "../comum";

const PERIODOS = { semanal: 7, mensal: 30 };

// Como cada dose aparece no card: cor, ícone e texto curto embaixo do horário.
const CARD = {
  RETIRADA: { cls: "green", icon: "check_circle", label: "Tomado" },
  RETIRADA_COM_ATRASO: { cls: "yellow", icon: "alarm_on", label: "Tomado com atraso" },
  ATRASADA: { cls: "red", icon: "cancel", label: "Não tomado" },
  FALHA: { cls: "red", icon: "error", label: "Falha na liberação" },
  LIBERADA: { cls: "pending", icon: "schedule", label: "Pendente" },
  PROGRAMADA: { cls: "pending", icon: "schedule", label: "Pendente" },
};

const PENDENTES = new Set(["LIBERADA", "PROGRAMADA"]);

function chaveDia(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

// "Hoje • 20 de outubro", "Ontem • 19 de outubro", "Sexta-feira • 17 de outubro"
function tituloDia(iso) {
  const d = new Date(iso);
  const diaMes = d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86400000);
  if (d.toDateString() === hoje.toDateString()) return `Hoje • ${diaMes}`;
  if (d.toDateString() === ontem.toDateString()) return `Ontem • ${diaMes}`;
  const semana = d.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} • ${diaMes}`;
}

function pilulas(qtd) {
  if (!qtd) return null;
  return `${qtd} ${qtd === 1 ? "pílula" : "pílulas"}`;
}

export default function Historico({ historico, medicamentos = [] }) {
  const [periodo, setPeriodo] = useState("semanal");
  const limite = Date.now() - PERIODOS[periodo] * 86400000;
  const hojeTexto = new Date().toDateString();

  // Entram as doses que já aconteceram e as pendentes de hoje (próxima dose programada ou liberada).
  // Programadas de outros dias e canceladas ficam de fora.
  const registros = historico.filter(h => {
    if (!CARD[h.status]) return false;
    const quando = new Date(h.data_hora_programada);
    if (h.status === "PROGRAMADA" && quando.toDateString() !== hojeTexto) return false;
    return quando.getTime() >= limite;
  });
  const concluidos = registros.filter(h => STATUS_HISTORICO[h.status] && !PENDENTES.has(h.status));
  const contagem = cls => concluidos.filter(h => STATUS_HISTORICO[h.status].cls === cls).length;

  const qtdPorMedicamento = Object.fromEntries(
    medicamentos.map(m => [m.id_medicamento, m.tratamento?.quantidade_dose])
  );

  // Agrupa por dia: dias mais recentes primeiro, doses do dia em ordem de horário.
  const dias = [];
  const porDia = {};
  [...registros]
    .sort((a, b) => new Date(a.data_hora_programada) - new Date(b.data_hora_programada))
    .forEach(r => {
      const k = chaveDia(r.data_hora_programada);
      if (!porDia[k]) {
        porDia[k] = { chave: k, titulo: tituloDia(r.data_hora_programada), doses: [] };
        dias.unshift(porDia[k]);
      }
      porDia[k].doses.push(r);
    });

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

      <div className="cs-dose-dias">
        {dias.map(dia => (
          <section key={dia.chave} className="cs-dose-dia">
            <h4 className="cs-dose-dia-titulo">{dia.titulo}</h4>
            <div className="cs-dose-lista">
              {dia.doses.map(log => {
                const st = CARD[log.status];
                const detalhes = [log.dosagem, pilulas(qtdPorMedicamento[log.id_medicamento])];
                if (log.status === "RETIRADA_COM_ATRASO" && log.data_hora_retirada) {
                  detalhes.push(`retirado às ${hora(log.data_hora_retirada)}`);
                }
                return (
                  <div key={log.id_dispensacao} className={`cs-dose-card ${st.cls}`}>
                    <div className="cs-dose-icone">
                      <Icon name={st.icon} size={20} />
                    </div>
                    <div className="cs-dose-info">
                      <strong>{log.nome_medicamento}</strong>
                      <span>{detalhes.filter(Boolean).join(" • ")}</span>
                    </div>
                    <div className="cs-dose-hora">
                      <strong>{hora(log.data_hora_programada)}</strong>
                      <span>{st.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        {!dias.length && <p className="cs-empty">Nenhum registro neste período.</p>}
      </div>
    </main>
  );
}
