export function Icon({ name, size = 20 }) {
  return (
    <span
      className="material-symbols-outlined"
      style={{ fontSize: `${size}px`, lineHeight: 1, verticalAlign: "middle" }}
    >
      {name}
    </span>
  );
}

export function dataHora(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

export function hora(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function intervaloTexto(minutos) {
  if (!minutos) return "";
  if (minutos % 1440 === 0) return minutos === 1440 ? "1 vez ao dia" : `a cada ${minutos / 1440} dias`;
  if (minutos % 60 === 0) return `de ${minutos / 60} em ${minutos / 60} horas`;
  return `a cada ${minutos} min`;
}

// Situação do prazo de armazenamento calculada pelo backend (OK, ATENCAO, VENCIDO).
export const SITUACAO = {
  OK: { classe: "status-safe", texto: "Dentro do prazo" },
  ATENCAO: { classe: "status-warning", texto: "Prazo próximo" },
  VENCIDO: { classe: "status-danger", texto: "Prazo atingido" },
};

export const STATUS_DOSE = {
  PROGRAMADA: { classe: "status-neutral", texto: "Programada", icone: "schedule" },
  LIBERADA: { classe: "status-warning", texto: "Aguardando retirada", icone: "hourglass_top" },
  ATRASADA: { classe: "status-danger", texto: "Atrasada", icone: "alarm" },
  RETIRADA: { classe: "status-ok", texto: "Retirada confirmada", icone: "check_circle" },
  RETIRADA_COM_ATRASO: { classe: "status-warning", texto: "Retirada com atraso", icone: "check_circle" },
  FALHA: { classe: "status-danger", texto: "Falha", icone: "error" },
  CANCELADA: { classe: "status-neutral", texto: "Cancelada", icone: "block" },
};

export const ALERTA = {
  ATRASO_RETIRADA: { icone: "alarm", titulo: "Dose atrasada", critico: true },
  ESTOQUE_BAIXO: { icone: "inventory_2", titulo: "Estoque baixo", critico: false },
  FALHA_DISPENSACAO: { icone: "error", titulo: "Falha na liberação", critico: true },
  PRAZO_ARMAZENAMENTO: { icone: "event_busy", titulo: "Prazo de armazenamento", critico: false },
  FALHA_SENSOR: { icone: "sensors_off", titulo: "Falha no sensor", critico: true },
  DISPOSITIVO_OFFLINE: { icone: "wifi_off", titulo: "Dispensador offline", critico: true },
};
