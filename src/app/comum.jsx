// Componentes e funcoes compartilhados entre as telas.

// Ícone de pílula próprio do projeto (substitui o "medication" do Material Symbols em todo o app).
const PILULA =
  "M8.63,21q-2.35,0-3.99-1.64T3,15.38q0-1.13 0.43-2.15T4.65,11.4L11.4,4.65q0.8-0.8 1.83-1.23T15.38,3q2.35,0 3.99,1.64T21,8.63q0,1.13-0.42,2.15T19.35,12.6L12.6,19.35q-0.8,0.8-1.83,1.22T8.63,21Zm6.65-7.15l2.67-2.65q0.5-0.5 0.78-1.18T19,8.63q0-1.5-1.06-2.56T15.38,5q-0.72,0-1.4,0.27T12.8,6.05L10.15,8.73l5.13,5.13ZM8.63,19q0.72,0 1.4-0.27t1.18-0.78l2.65-2.67L8.73,10.15L6.05,12.8q-0.5,0.5-0.78,1.18T5,15.38q0,1.5 1.06,2.56T8.63,19Z";

export function Icon({ name, size = 20, filled = false }) {
  if (name === "medication" || name === "pilula") {
    return (
      <svg className="cs-icon-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size}
        fill="currentColor" aria-hidden="true" style={{ verticalAlign: "middle", flexShrink: 0 }}>
        <path d={PILULA} />
      </svg>
    );
  }
  return (
    <span
      className="material-symbols-outlined"
      style={{
        fontSize: `${size}px`,
        lineHeight: 1,
        verticalAlign: "middle",
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 500, 'GRAD' 0, 'opsz' 24`,
      }}
    >
      {name}
    </span>
  );
}

export function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div className={`cs-toast ${toast.tipo === "erro" ? "erro" : ""}`}>
      <Icon name={toast.tipo === "erro" ? "error" : "check_circle"} size={18} filled />
      <span>{toast.texto}</span>
    </div>
  );
}

export const PRAZO_DIAS = 7;

export const INTERVALOS = [
  { minutos: 240, texto: "De 4 em 4 horas" },
  { minutos: 360, texto: "De 6 em 6 horas" },
  { minutos: 480, texto: "De 8 em 8 horas" },
  { minutos: 720, texto: "De 12 em 12 horas" },
  { minutos: 1440, texto: "1 vez ao dia" },
];

export function intervaloTexto(minutos) {
  if (!minutos) return "";
  if (minutos === 1440) return "1 vez ao dia";
  if (minutos % 1440 === 0) return `a cada ${minutos / 1440} dias`;
  if (minutos % 60 === 0) return `de ${minutos / 60} em ${minutos / 60} h`;
  return `a cada ${minutos} min`;
}

export function hora(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function data(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86400000);
  const dia = d.toLocaleDateString("pt-BR");
  if (d.toDateString() === hoje.toDateString()) return `Hoje • ${dia}`;
  if (d.toDateString() === ontem.toDateString()) return `Ontem • ${dia}`;
  return dia;
}

export function dataHora(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function idade(dataNascimento) {
  if (!dataNascimento) return null;
  const n = new Date(`${dataNascimento}T12:00:00`);
  const h = new Date();
  let anos = h.getFullYear() - n.getFullYear();
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) anos--;
  return anos;
}

export function iniciais(nome = "") {
  return nome.split(" ").filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join("") || "?";
}

// Tempo no dispensador a partir do abastecimento (limite de 7 dias do projeto).
export function tempoNoDispensador(abastecimento) {
  if (!abastecimento) return null;
  const inicio = new Date(abastecimento.data_abastecimento);
  const dias = Math.max(0, (Date.now() - inicio.getTime()) / 86400000);
  const percentual = Math.min(100, Math.round((dias / PRAZO_DIAS) * 100));
  const situacao = abastecimento.situacao; // OK | ATENCAO | VENCIDO (calculado no backend)
  return {
    dias,
    percentual,
    cor: situacao === "VENCIDO" ? "danger" : situacao === "ATENCAO" ? "amber" : "green",
    rotulo:
      situacao === "VENCIDO"
        ? "PRAZO VENCIDO: TROCAR"
        : situacao === "ATENCAO"
        ? "ATENÇÃO (menos de 1 dia)"
        : `PROTEGIDO (${abastecimento.dias_restantes} dia(s) restantes)`,
  };
}

// Classificacao do historico nas cores da legenda (verde, amarelo, vermelho).
export const STATUS_HISTORICO = {
  RETIRADA: { cls: "green", icon: "check_circle", label: "Tomou no horário" },
  RETIRADA_COM_ATRASO: { cls: "yellow", icon: "schedule", label: "Passou do horário e tomou" },
  ATRASADA: { cls: "red", icon: "cancel", label: "Passou do horário e não tomou" },
  FALHA: { cls: "red", icon: "error", label: "Falha na liberação" },
  LIBERADA: { cls: "yellow", icon: "hourglass_top", label: "Liberada, aguardando retirada" },
};

export const ALERTA = {
  ATRASO_RETIRADA: { icone: "alarm", titulo: "Dose atrasada", critico: true },
  ESTOQUE_BAIXO: { icone: "inventory_2", titulo: "Estoque baixo", critico: false },
  FALHA_DISPENSACAO: { icone: "error", titulo: "Falha na liberação", critico: true },
  PRAZO_ARMAZENAMENTO: { icone: "event_busy", titulo: "Prazo de armazenamento", critico: false },
  FALHA_SENSOR: { icone: "sensors_off", titulo: "Falha no sensor", critico: true },
  DISPOSITIVO_OFFLINE: { icone: "wifi_off", titulo: "Dispensador offline", critico: true },
};

export function Marca({ subtitulo }) {
  return (
    <div className="cs-brand-badge">
      <div className="cs-brand-icon-box">
        <Icon name="heart_plus" size={26} />
      </div>
      <div>
        <h1>
          Care<span>Sync</span>
        </h1>
        <p>{subtitulo}</p>
      </div>
    </div>
  );
}
