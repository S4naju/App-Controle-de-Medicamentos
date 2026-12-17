// Agenda do dia: linha do tempo com todas as doses de hoje (já tomadas, a próxima e as programadas).
import { Icon, hora } from "./comum";

// Status da dispensação (backend) -> como aparece na agenda.
const SITUACAO = {
  RETIRADA: { cls: "tomado", rotulo: "Tomado", icone: "check" },
  RETIRADA_COM_ATRASO: { cls: "tomado-atraso", rotulo: "Tomado com atraso", icone: "check" },
  LIBERADA: { cls: "aguardando", rotulo: "Aguardando retirada", icone: "hourglass_top" },
  ATRASADA: { cls: "atrasado", rotulo: "Não tomado", icone: "close" },
  FALHA: { cls: "atrasado", rotulo: "Falha na liberação", icone: "error" },
  PROXIMA: { cls: "proxima", rotulo: "Próxima", icone: "schedule" },
  PROGRAMADA: { cls: "programado", rotulo: "Programado", icone: "schedule" },
};

const TOMADAS = new Set(["RETIRADA", "RETIRADA_COM_ATRASO"]);
const minuto = iso => Math.floor(new Date(iso).getTime() / 60000);

// Junta as doses registradas no histórico hoje com as que ainda vão acontecer até o fim do dia
// (calculadas a partir da próxima dose e do intervalo de cada tratamento).
export function dosesDeHoje(medicamentos, historico, agora = new Date()) {
  const inicio = new Date(agora);
  inicio.setHours(0, 0, 0, 0);
  const fim = new Date(inicio.getTime() + 86400000);
  const hoje = iso => {
    const t = new Date(iso).getTime();
    return t >= inicio.getTime() && t < fim.getTime();
  };
  const porId = Object.fromEntries(medicamentos.map(m => [m.id_medicamento, m]));
  const doses = [];
  const vistos = new Set();

  for (const h of historico) {
    if (h.status === "CANCELADA" || !h.data_hora_programada || !hoje(h.data_hora_programada)) continue;
    const med = porId[h.id_medicamento];
    vistos.add(`${h.id_medicamento}|${minuto(h.data_hora_programada)}`);
    doses.push({
      chave: h.id_dispensacao,
      quando: h.data_hora_programada,
      status: h.status,
      nome: h.nome_medicamento,
      dosagem: h.dosagem,
      quantidade: med?.tratamento?.quantidade_dose,
      gaveta: med?.abastecimento?.numero_compartimento,
    });
  }

  for (const med of medicamentos) {
    const t = med.tratamento;
    if (!t?.proxima_dose_em || !t.intervalo_minutos) continue;
    const passo = t.intervalo_minutos * 60000;
    for (let ms = new Date(t.proxima_dose_em).getTime(); ms < fim.getTime(); ms += passo) {
      if (ms < inicio.getTime()) continue;
      const quando = new Date(ms).toISOString();
      const chave = `${med.id_medicamento}|${minuto(quando)}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      doses.push({
        chave,
        quando,
        status: "PROGRAMADA",
        nome: med.nome,
        dosagem: med.dosagem,
        quantidade: t.quantidade_dose,
        gaveta: med.abastecimento?.numero_compartimento,
      });
    }
  }

  doses.sort((a, b) => new Date(a.quando) - new Date(b.quando));
  const proxima = doses.find(d => d.status === "PROGRAMADA" && new Date(d.quando) >= agora)
    || doses.find(d => d.status === "PROGRAMADA");
  if (proxima) proxima.status = "PROXIMA";
  return doses;
}

function detalhe(d) {
  const partes = [];
  if (d.dosagem) partes.push(d.dosagem);
  if (d.quantidade) partes.push(`${d.quantidade} ${d.quantidade === 1 ? "pílula" : "pílulas"}`);
  partes.push(d.gaveta ? `Gaveta ${d.gaveta}` : "Sem gaveta");
  return partes.join(" • ");
}

export default function AgendaDoDia({ medicamentos, historico, aoVerTodos }) {
  const doses = dosesDeHoje(medicamentos, historico);
  const tomadas = doses.filter(d => TOMADAS.has(d.status)).length;

  return (
    <div className="cs-block">
      <div className="cs-block-header">
        <h4 className="cs-block-title">
          <Icon name="event_note" size={18} /> Agenda do Dia
        </h4>
        <div className="cs-agenda-head-right">
          {doses.length > 0 && <span className="cs-agenda-count">{tomadas} de {doses.length} tomadas</span>}
          {aoVerTodos && <button type="button" className="cs-link-btn" onClick={aoVerTodos}>Ver todos</button>}
        </div>
      </div>

      <div className="cs-agenda">
        {doses.map(d => {
          const s = SITUACAO[d.status] || SITUACAO.PROGRAMADA;
          return (
            <div key={d.chave} className={`cs-agenda-item ${s.cls}`}>
              <div className="cs-agenda-marker">
                <span className="cs-agenda-dot">{s.icone && <Icon name={s.icone} size={14} />}</span>
              </div>
              <div className="cs-agenda-card">
                <div className="cs-agenda-top">
                  <strong className="cs-agenda-time">{hora(d.quando)}</strong>
                  <span className="cs-agenda-tag">{s.rotulo}</span>
                </div>
                <span className="cs-agenda-name">{d.nome}</span>
                <span className="cs-agenda-detail">{detalhe(d)}</span>
              </div>
            </div>
          );
        })}
        {!doses.length && (
          <p className="cs-empty">
            {medicamentos.length ? "Nenhuma dose programada para hoje." : "Nenhum medicamento cadastrado ainda."}
          </p>
        )}
      </div>
    </div>
  );
}
