// Alerta "Hora do Remédio": aparece por cima de qualquer tela (site e celular) quando chega a hora de um remédio.
//
// Regra simples: usa a "próxima dose" de cada remédio cadastrado. Se esse horário chegou há no máximo
// JANELA_MIN minutos, o alerta aparece. Não depende de gaveta, do ESP32 estar online nem do histórico.
// Também aparece quando alguém aperta "Testar Alarme" / "Disparar Alarme" (alerta de teste).
//
// Botões:
//  - "Confirmar que tomei": fecha na hora. Se o remédio estiver numa gaveta, tenta registrar a retirada
//    (mesmo caminho dos eventos do ESP32); se isso falhar, só mostra o erro no aviso do canto.
//  - "Adiar 10 minutos": fecha e o alerta volta em 10 minutos.
import { useEffect, useState } from "react";
import { Api } from "./api";
import { Icon } from "./comum";
import "./alerta-remedio.css";

const ADIAR_MIN = 10;
const JANELA_MIN = 30;
const VERIFICAR_A_CADA_MS = 10_000;
const CHAVE = "caresync.alerta-remedio";

// { "<id_medicamento>|<horário>": escondido até (ms) }
function lerEscondidos() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE) || "{}");
    const agora = Date.now();
    return Object.fromEntries(Object.entries(s).filter(([, ate]) => ate > agora));
  } catch {
    return {};
  }
}

function esconder(chave, ate) {
  const novos = { ...lerEscondidos(), [chave]: ate };
  localStorage.setItem(CHAVE, JSON.stringify(novos));
  return novos;
}

function horaMinuto(iso) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// Bip curto (o navegador pode bloquear o som até a primeira interação com a página) e vibração no celular.
function tocarBip() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      [0, 0.35, 0.7].forEach(inicio => {
        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();
        osc.frequency.value = 880;
        ganho.gain.setValueAtTime(0.2, ctx.currentTime + inicio);
        ganho.gain.setValueAtTime(0, ctx.currentTime + inicio + 0.22);
        osc.connect(ganho).connect(ctx.destination);
        osc.start(ctx.currentTime + inicio);
        osc.stop(ctx.currentTime + inicio + 0.25);
      });
      setTimeout(() => ctx.close(), 1500);
    }
  } catch {
    /* sem som, o alerta visual continua */
  }
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
}

export default function AlertaRemedio({ medicamentos, dispositivo, teste, fecharTeste, recarregar, avisar }) {
  const [agora, setAgora] = useState(Date.now());
  const [escondidos, setEscondidos] = useState(lerEscondidos);

  useEffect(() => {
    const id = setInterval(() => {
      setAgora(Date.now());
      setEscondidos(lerEscondidos());
    }, VERIFICAR_A_CADA_MS);
    return () => clearInterval(id);
  }, []);

  // Remédios cuja hora chegou agora (mais antigo primeiro).
  const naHora = medicamentos
    .map(med => ({ med, horario: med.tratamento?.proxima_dose_em }))
    .filter(({ med, horario }) => {
      if (!horario) return false;
      const t = new Date(horario).getTime();
      return t <= agora && agora - t <= JANELA_MIN * 60_000 && !escondidos[`${med.id_medicamento}|${horario}`];
    })
    .sort((a, b) => a.horario.localeCompare(b.horario));

  const atual = teste
    ? { med: medicamentos.find(m => m.id_medicamento === teste.id_medicamento) || { nome: teste.nome_medicamento }, horario: teste.data_hora_programada }
    : naHora[0];
  const chave = atual ? (teste ? `teste-${teste.criado}` : `${atual.med.id_medicamento}|${atual.horario}`) : null;

  useEffect(() => {
    if (chave) tocarBip();
  }, [chave]);

  if (!atual) return null;

  const { med, horario } = atual;
  const qtd = med.tratamento?.quantidade_dose ?? 1;
  const gaveta = med.abastecimento?.numero_compartimento;
  const detalhes = [med.dosagem, `${qtd} pílula${qtd === 1 ? "" : "s"}`, gaveta != null ? `Gaveta ${gaveta}` : null]
    .filter(Boolean).join(" • ");
  const outros = teste ? 0 : naHora.length - 1;

  function confirmar() {
    if (teste) {
      fecharTeste();
      return;
    }
    setEscondidos(esconder(chave, Date.now() + (JANELA_MIN + 5) * 60_000));
    avisar(`Dose de ${med.nome} confirmada.`);
    if (med.abastecimento && dispositivo) {
      Api.simularQueda(dispositivo.id_dispositivo, med.id_medicamento)
        .then(() => recarregar())
        .catch(err => avisar(`A dose não foi registrada no histórico: ${err.message}`, "erro"));
    }
  }

  function adiar() {
    if (teste) fecharTeste();
    else setEscondidos(esconder(chave, Date.now() + ADIAR_MIN * 60_000));
    avisar(`Alerta adiado: ele volta em ${ADIAR_MIN} minutos.`);
  }

  return (
    <div className="cs-hora-overlay" role="presentation">
      <div className="cs-hora-card" role="alertdialog" aria-modal="true" aria-labelledby="cs-hora-titulo">
        <div className="cs-hora-icone"><Icon name="alarm" size={34} /></div>
        <h2 id="cs-hora-titulo">Hora do Remédio</h2>
        <p className="cs-hora-sub">
          {teste ? "Alarme de teste enviado ao dispensador." : "Este é o horário que você cadastrou."}
        </p>

        <div className="cs-hora-dose">
          <div className="cs-hora-relogio">
            <Icon name="schedule" size={30} />
            <strong>{horaMinuto(horario)}</strong>
          </div>
          <h3>{med.nome}</h3>
          <span>{detalhes}</span>
        </div>

        {outros > 0 && <p className="cs-hora-mais">+ {outros} outro{outros === 1 ? "" : "s"} remédio{outros === 1 ? "" : "s"} neste horário</p>}

        <button type="button" className="cs-hora-confirmar" onClick={confirmar}>
          Confirmar que tomei <Icon name="check" size={22} />
        </button>
        <button type="button" className="cs-hora-soneca" onClick={adiar}>
          Adiar {ADIAR_MIN} minutos <Icon name="snooze" size={22} />
        </button>
      </div>
    </div>
  );
}
