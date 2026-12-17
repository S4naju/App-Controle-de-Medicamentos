// Modal de receita (cadastro/edicao) e cartao de prescricao, usados na Home e em Medicamentos.
import { useState } from "react";
import { Api } from "./api";
import { Icon, dataHora, hora, intervaloTexto, tempoNoDispensador } from "./comum";
import { HorariosNoDispenser, RodaHorario, SeletorFrequencia, minParaTexto, primeiraLiberacao } from "./HorarioDose";
import "./cadastro-home.css";

// Minutos desde 00:00 da próxima hora cheia (horário inicial sugerido no cadastro).
function proximaHoraCheia() {
  return ((new Date().getHours() + 1) % 24) * 60;
}

function minutosDoDia(iso) {
  const d = iso ? new Date(iso) : new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function textoLiberacao(d) {
  const hoje = new Date();
  const amanha = new Date(hoje);
  amanha.setDate(hoje.getDate() + 1);
  const dia = d.toDateString() === hoje.toDateString() ? "hoje"
    : d.toDateString() === amanha.toDateString() ? "amanhã"
    : d.toLocaleDateString("pt-BR");
  return `${dia} às ${minParaTexto(d.getHours() * 60 + d.getMinutes())}`;
}

export function ModalReceita({ dispositivo, idPaciente, medicamentos, editando, fechar, aoSalvar, avisar }) {
  const gavetas = [...(dispositivo?.compartimento || [])]
    .filter(g => g.ativo !== false)
    .sort((a, b) => a.numero_compartimento - b.numero_compartimento);
  const numeros = gavetas.map(g => g.numero_compartimento);
  const faixaGavetas = !numeros.length
    ? "nenhuma cadastrada"
    : numeros.length === 1
      ? `#${numeros[0]}`
      : `#${numeros[0]} a #${numeros[numeros.length - 1]}`;
  const ocupante = id => medicamentos.find(m => m.abastecimento?.id_compartimento === id);
  const primeiraLivre = gavetas.find(g => !ocupante(g.id_compartimento));
  // Sem gaveta livre: oferece a proxima (#maior + 1), criada junto com o cadastro.
  const NOVA = "nova";
  const numeroNova = (numeros.length ? numeros[numeros.length - 1] : 0) + 1;
  const podeNova = Boolean(dispositivo?.id_dispositivo) && !primeiraLivre;

  const [form, setForm] = useState(
    editando
      ? {
          nome: editando.nome,
          dosagem: editando.dosagem || "",
          quantidade_dose: editando.tratamento.quantidade_dose,
          intervalo_minutos: editando.tratamento.intervalo_minutos,
          instrucoes_armazenamento: editando.instrucoes_armazenamento || "",
          primeiro_min: minutosDoDia(editando.tratamento.proxima_dose_em),
        }
      : {
          id_compartimento: primeiraLivre?.id_compartimento || (podeNova ? NOVA : ""),
          primeiro_min: proximaHoraCheia(),
          nome: "",
          dosagem: "",
          quantidade_dose: 1,
          intervalo_minutos: 480,
          quantidade_abastecida: 10,
          instrucoes_armazenamento: "",
        }
  );
  const [enviando, setEnviando] = useState(false);
  const campo = (nome, conv = v => v) => ({ value: form[nome], onChange: e => setForm({ ...form, [nome]: conv(e.target.value) }) });

  async function salvar(e) {
    e.preventDefault();
    setEnviando(true);
    try {
      const comum = {
        nome: form.nome.trim(),
        dosagem: form.dosagem.trim() || null,
        quantidade_dose: Number(form.quantidade_dose),
        intervalo_minutos: Number(form.intervalo_minutos),
        instrucoes_armazenamento: form.instrucoes_armazenamento.trim() || null,
      };
      if (editando) {
        await Api.atualizarMedicamento(editando.id_medicamento, comum);
        avisar("Prescrição atualizada com sucesso!");
      } else {
        await Api.criarMedicamento({
          ...comum,
          id_paciente: idPaciente,
          primeira_dose_em: primeiraLiberacao(form.primeiro_min, Number(form.intervalo_minutos)).toISOString(),
          id_compartimento: form.id_compartimento && form.id_compartimento !== NOVA ? form.id_compartimento : null,
          nova_gaveta_dispositivo: form.id_compartimento === NOVA ? dispositivo.id_dispositivo : null,
          quantidade_abastecida: form.id_compartimento ? Number(form.quantidade_abastecida) : null,
        });
        const g = gavetas.find(x => x.id_compartimento === form.id_compartimento);
        const numero = form.id_compartimento === NOVA ? numeroNova : g?.numero_compartimento;
        avisar(numero ? `${comum.nome} cadastrado na Gaveta #${numero}!` : `${comum.nome} cadastrado!`);
      }
      aoSalvar();
    } catch (err) {
      avisar(err.message, "erro");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cs-modal-overlay">
      <div className="cs-modal-card cs-modal-cadastro">
        <div className="cs-modal-header">
          <h3>{editando ? "Editar Prescrição" : "Cadastrar Novo Medicamento"}</h3>
          <button type="button" className="cs-icon-close" onClick={fechar}><Icon name="close" size={20} /></button>
        </div>

        <form onSubmit={salvar} className="cs-modal-form">
          <div className="cs-modal-grid">
            {!editando && (
              <>
                <label>
                  Gaveta do Dispensador ({faixaGavetas})
                  <select {...campo("id_compartimento")}>
                    <option value="">Colocar na gaveta depois</option>
                    {gavetas.map(g => {
                      const m = ocupante(g.id_compartimento);
                      return (
                        <option key={g.id_compartimento} value={g.id_compartimento} disabled={Boolean(m)}>
                          Gaveta #{g.numero_compartimento}{m ? ` (ocupada: ${m.nome})` : ""}
                        </option>
                      );
                    })}
                    {podeNova && <option value={NOVA}>Gaveta #{numeroNova} (nova)</option>}
                  </select>
                </label>
              </>
            )}

            <label>
              Nome do Medicamento
              <input required placeholder="Ex: Losartana Potássica" {...campo("nome")} />
            </label>
            <label>
              Dosagem
              <input placeholder="Ex: 50mg" {...campo("dosagem")} />
            </label>
            <label>
              Comprimidos por dose
              <input required type="number" min="1" max="20" {...campo("quantidade_dose")} />
            </label>
            {!editando && form.id_compartimento && (
              <label>
                Comprimidos colocados na gaveta
                <input required type="number" min="1" max="1000" {...campo("quantidade_abastecida")} />
              </label>
            )}
          </div>

          <div className={`cs-horario-sec ${editando ? "so-frequencia" : ""}`}>
            {!editando && (
              <div className="cs-horario-bloco">
                <span className="cs-horario-titulo">Primeiro horário</span>
                <RodaHorario minutos={form.primeiro_min} aoMudar={v => setForm(f => ({ ...f, primeiro_min: v }))} />
              </div>
            )}
            <div className="cs-horario-bloco">
              <span className="cs-horario-titulo">Frequência</span>
              <SeletorFrequencia valor={Number(form.intervalo_minutos)}
                aoMudar={v => setForm(f => ({ ...f, intervalo_minutos: v }))} />
              <HorariosNoDispenser primeiroMin={form.primeiro_min} intervalo={Number(form.intervalo_minutos)} />
            </div>
          </div>

          <label>
            Instrução de Administração / Armazenamento
            <input placeholder="Ex: Ingerir pela manhã em jejum com copo cheio de água" {...campo("instrucoes_armazenamento")} />
          </label>

          {!editando && (
            <p className="cs-form-hint">
              Primeira liberação: <strong>{textoLiberacao(primeiraLiberacao(form.primeiro_min, Number(form.intervalo_minutos)))}</strong>.
              As próximas seguem a frequência, a partir da retirada confirmada pelo sensor.
            </p>
          )}

          <div className="cs-modal-actions">
            <button type="button" className="cs-btn-secondary" onClick={fechar}>Cancelar</button>
            <button type="submit" className="cs-primary-btn" disabled={enviando}>
              {enviando ? "Salvando..." : "Salvar Prescrição"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CartaoPrescricao({ med, aoEditar, aoExcluir, aoRepor, aoTestarAlarme }) {
  const tempo = tempoNoDispensador(med.abastecimento);
  const gaveta = med.abastecimento?.numero_compartimento;
  return (
    <div className={`cs-presc-card ${tempo && tempo.cor !== "green" ? "warning-border" : ""}`}>
      <div className="cs-presc-top">
        <span className="cs-drawer-pill">{gaveta ? `Gaveta #${gaveta}` : "Sem gaveta"}</span>
        <span className="cs-presc-time">
          <Icon name="schedule" size={15} /> {hora(med.tratamento.proxima_dose_em)}
        </span>
      </div>
      <h4>{med.nome}</h4>
      <div className="cs-presc-dose">
        {med.dosagem && <span className="dose-tag">{med.dosagem}</span>}
        <span>{med.tratamento.quantidade_dose} comprimido(s) • {intervaloTexto(med.tratamento.intervalo_minutos)}</span>
      </div>
      <p className="cs-presc-doctor">Próxima dose: {dataHora(med.tratamento.proxima_dose_em)}</p>
      <div className="cs-protection-badges">
        <span className="prot-uv"><Icon name="shield" size={13} /> Proteção UV</span>
        <span className="prot-rubber"><Icon name="water_drop" size={13} /> Borracha Anti-Umidade</span>
      </div>
      {med.instrucoes_armazenamento && <div className="cs-presc-quote">"{med.instrucoes_armazenamento}"</div>}

      {tempo ? (
        <div className="cs-timer-section">
          <div className="cs-timer-labels">
            <span>Tempo no Dispensador:</span>
            <strong>{tempo.dias.toFixed(1)} / 7 dias</strong>
          </div>
          <div className="cs-progress-bar">
            <div className={`cs-progress-fill ${tempo.cor === "danger" ? "danger" : tempo.cor}`} style={{ width: `${tempo.percentual}%` }}></div>
          </div>
          <div className="cs-timer-footer">
            <span className={`cs-status-pill ${tempo.cor}`}>{tempo.rotulo}</span>
            <button type="button" className="cs-reset-48-btn" onClick={() => aoRepor(med)}>
              <Icon name="refresh" size={14} /> Repor gaveta
            </button>
          </div>
          <small className="cs-stock-line">
            Estoque na gaveta: {med.abastecimento.quantidade_atual}/{med.abastecimento.quantidade_inicial} comprimidos
          </small>
        </div>
      ) : (
        <div className="cs-timer-section">
          <div className="cs-timer-footer">
            <span className="cs-status-pill amber">AINDA NÃO ESTÁ EM UMA GAVETA</span>
            <button type="button" className="cs-reset-48-btn" onClick={() => aoRepor(med)}>
              <Icon name="inventory_2" size={14} /> Colocar na gaveta
            </button>
          </div>
        </div>
      )}

      <button type="button" className="cs-alarm-esp-btn" onClick={() => aoTestarAlarme(med)} disabled={!gaveta}>
        <Icon name="bolt" size={17} /> Testar Alarme no ESP32
      </button>
      <div className="cs-presc-actions">
        <button type="button" className="cs-edit-small-btn" onClick={() => aoEditar(med)}>
          <Icon name="edit" size={15} /> Editar
        </button>
        <button type="button" className="cs-del-small-btn" onClick={() => aoExcluir(med)}>
          <Icon name="delete" size={15} /> Excluir
        </button>
      </div>
    </div>
  );
}

// Acoes de receita compartilhadas (excluir, repor, alarme).
export function useAcoesReceita({ dispositivo, medicamentos, recarregar, avisar }) {
  async function excluir(med) {
    if (!window.confirm(`Excluir ${med.nome}? As doses futuras serão canceladas e o histórico será mantido.`)) return;
    try {
      await Api.excluirMedicamento(med.id_medicamento);
      avisar(`${med.nome} removido da gaveta.`);
      recarregar();
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  async function repor(med) {
    let idGaveta = med.abastecimento?.id_compartimento;
    if (!idGaveta) {
      const livres = (dispositivo?.compartimento || []).filter(g => !medicamentos.some(m => m.abastecimento?.id_compartimento === g.id_compartimento));
      if (!livres.length) return avisar("Nenhuma gaveta livre neste dispensador.", "erro");
      const n = window.prompt(`Em qual gaveta? Livres: ${livres.map(g => g.numero_compartimento).join(", ")}`, String(livres[0].numero_compartimento));
      idGaveta = livres.find(g => String(g.numero_compartimento) === n?.trim())?.id_compartimento;
      if (!idGaveta) return;
    }
    const qtd = Number(window.prompt(`Quantos comprimidos de ${med.nome} foram colocados na gaveta?`, "10"));
    if (!qtd || qtd < 1) return;
    try {
      await Api.reabastecer({ id_medicamento: med.id_medicamento, id_compartimento: idGaveta, quantidade: qtd });
      avisar(`Gaveta reposta: prazo de 7 dias de ${med.nome} reiniciado.`);
      recarregar();
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  async function testarAlarme(med) {
    if (!dispositivo) return;
    try {
      await Api.testarAlarme(dispositivo.id_dispositivo, {
        numero_compartimento: med?.abastecimento?.numero_compartimento ?? null,
        motivo: med ? `Teste: ${med.nome}` : "Horário programado",
      });
      avisar(`Alarme enviado ao ESP32${med ? ` para ${med.nome}` : ""}. Ele toca na próxima consulta do aparelho.`);
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  return { excluir, repor, testarAlarme };
}
