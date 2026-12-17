// Seletor de horário do cadastro de remédio: roda de hora/minuto, frequência e os horários do dia no dispenser.
import { useRef } from "react";
import { Icon } from "./comum";

export const FREQUENCIAS = [
  { minutos: 240, texto: "A cada 4h" },
  { minutos: 360, texto: "A cada 6h" },
  { minutos: 480, texto: "A cada 8h" },
  { minutos: 720, texto: "A cada 12h" },
  { minutos: 1440, texto: "1 vez ao dia" },
];

const dois = n => String(n).padStart(2, "0");

function frequenciaTexto(minutos) {
  const f = FREQUENCIAS.find(x => x.minutos === minutos);
  if (f) return f.texto;
  if (minutos % 1440 === 0) return `A cada ${minutos / 1440} dias`;
  if (minutos % 60 === 0) return `A cada ${minutos / 60}h`;
  return `A cada ${minutos} min`;
}

// Horários (em minutos desde 00:00) em que o remédio sai no dia, a partir do primeiro horário.
export function horariosDoDia(primeiroMin, intervalo) {
  if (!intervalo || intervalo <= 0) return [primeiroMin];
  const lista = [];
  for (let m = primeiroMin; lista.length < Math.ceil(1440 / intervalo); m += intervalo) lista.push(m % 1440);
  return [...new Set(lista)].sort((a, b) => a - b);
}

export const minParaTexto = m => `${dois(Math.floor(m / 60))}:${dois(m % 60)}`;

// Próximo horário do dia (hoje ou amanhã) a partir de agora: é a primeira liberação.
export function primeiraLiberacao(primeiroMin, intervalo, agora = new Date()) {
  const candidatos = [];
  for (const dia of [0, 1]) {
    for (const m of horariosDoDia(primeiroMin, intervalo)) {
      const d = new Date(agora);
      d.setDate(d.getDate() + dia);
      d.setHours(Math.floor(m / 60), m % 60, 0, 0);
      candidatos.push(d);
    }
  }
  return candidatos.filter(d => d > agora).sort((a, b) => a - b)[0];
}

function Coluna({ valor, total, rotulo, aoMudar }) {
  const toque = useRef(null);
  const mover = passo => aoMudar((valor + passo + total) % total);

  return (
    <div className="cs-roda-col">
      <button type="button" className="cs-roda-vizinho" onClick={() => mover(-1)} aria-label={`${rotulo} anterior`}>
        {dois((valor - 1 + total) % total)}
      </button>
      <div
        className="cs-roda-atual"
        role="spinbutton"
        tabIndex={0}
        aria-label={rotulo}
        aria-valuenow={valor}
        aria-valuemin={0}
        aria-valuemax={total - 1}
        onKeyDown={e => {
          if (e.key === "ArrowUp") { e.preventDefault(); mover(-1); }
          if (e.key === "ArrowDown") { e.preventDefault(); mover(1); }
        }}
        onWheel={e => mover(e.deltaY > 0 ? 1 : -1)}
        onTouchStart={e => { toque.current = e.touches[0].clientY; }}
        onTouchMove={e => {
          if (toque.current == null) return;
          const dy = e.touches[0].clientY - toque.current;
          if (Math.abs(dy) >= 24) {
            mover(dy < 0 ? 1 : -1);
            toque.current = e.touches[0].clientY;
          }
        }}
        onTouchEnd={() => { toque.current = null; }}
      >
        {dois(valor)}
      </div>
      <button type="button" className="cs-roda-vizinho" onClick={() => mover(1)} aria-label={`próximo ${rotulo}`}>
        {dois((valor + 1) % total)}
      </button>
      <span className="cs-roda-rotulo">{rotulo}</span>
    </div>
  );
}

export function RodaHorario({ minutos, aoMudar }) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return (
    <div className="cs-roda">
      <Coluna valor={h} total={24} rotulo="hora" aoMudar={v => aoMudar(v * 60 + m)} />
      <span className="cs-roda-sep">:</span>
      <Coluna valor={m} total={60} rotulo="minuto" aoMudar={v => aoMudar(h * 60 + v)} />
    </div>
  );
}

export function SeletorFrequencia({ valor, aoMudar }) {
  return (
    <div className="cs-freq">
      <Icon name="repeat" size={20} />
      <select value={valor} onChange={e => aoMudar(Number(e.target.value))} aria-label="Frequência">
        {FREQUENCIAS.map(f => <option key={f.minutos} value={f.minutos}>{f.texto}</option>)}
        {!FREQUENCIAS.some(f => f.minutos === valor) && <option value={valor}>{frequenciaTexto(valor)}</option>}
      </select>
    </div>
  );
}

export function HorariosNoDispenser({ primeiroMin, intervalo }) {
  const lista = horariosDoDia(primeiroMin, intervalo);
  return (
    <div className="cs-horarios-dia">
      <span>Horários diários no dispenser</span>
      <div className="cs-horarios-lista">
        {lista.map(m => <strong key={m}>{minParaTexto(m)}</strong>)}
      </div>
    </div>
  );
}
