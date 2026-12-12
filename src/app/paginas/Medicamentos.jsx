import { useState } from "react";
import { Api } from "../api";
import { Icon, SITUACAO, dataHora, intervaloTexto } from "../util";

const INTERVALOS = [
  { minutos: 240, texto: "De 4 em 4 horas" },
  { minutos: 360, texto: "De 6 em 6 horas" },
  { minutos: 480, texto: "De 8 em 8 horas" },
  { minutos: 720, texto: "De 12 em 12 horas" },
  { minutos: 1440, texto: "1 vez ao dia" },
];

function proximaHoraCheia() {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

const FORM_VAZIO = () => ({
  nome: "",
  dosagem: "",
  instrucoes_armazenamento: "",
  intervalo_minutos: 480,
  quantidade_dose: 1,
  primeira_dose_em: proximaHoraCheia(),
  id_compartimento: "",
  quantidade_abastecida: 10,
});

export default function Medicamentos({ medicamentos, dispositivo, idPaciente, recarregar, avisar, irPara }) {
  const [mostrarForm, setMostrarForm] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(FORM_VAZIO);
  const [busca, setBusca] = useState("");
  const [enviando, setEnviando] = useState(false);

  const compartimentos = dispositivo?.compartimento || [];
  const ocupado = id => medicamentos.find(m => m.abastecimento?.id_compartimento === id);

  const campo = (nome, conversor = v => v) => ({
    value: form[nome],
    onChange: e => setForm({ ...form, [nome]: conversor(e.target.value) }),
  });

  function abrirNovo() {
    setEditando(null);
    setForm(FORM_VAZIO());
    setMostrarForm(!mostrarForm || editando !== null);
  }

  function abrirEdicao(m) {
    setEditando(m);
    setForm({
      ...FORM_VAZIO(),
      nome: m.nome,
      dosagem: m.dosagem || "",
      instrucoes_armazenamento: m.instrucoes_armazenamento || "",
      intervalo_minutos: m.tratamento.intervalo_minutos,
      quantidade_dose: m.tratamento.quantidade_dose,
    });
    setMostrarForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function salvar(e) {
    e.preventDefault();
    setEnviando(true);
    try {
      const comum = {
        nome: form.nome.trim(),
        dosagem: form.dosagem.trim() || null,
        instrucoes_armazenamento: form.instrucoes_armazenamento.trim() || null,
        intervalo_minutos: Number(form.intervalo_minutos),
        quantidade_dose: Number(form.quantidade_dose),
      };
      if (editando) {
        await Api.atualizarMedicamento(editando.id_medicamento, comum);
        avisar(`${comum.nome} atualizado.`);
      } else {
        await Api.criarMedicamento({
          ...comum,
          id_paciente: idPaciente,
          primeira_dose_em: new Date(form.primeira_dose_em).toISOString(),
          id_compartimento: form.id_compartimento || null,
          quantidade_abastecida: form.id_compartimento ? Number(form.quantidade_abastecida) : null,
        });
        avisar(`${comum.nome} cadastrado com sucesso!`);
      }
      setMostrarForm(false);
      setEditando(null);
      setForm(FORM_VAZIO());
      recarregar();
    } catch (err) {
      avisar(err.message, "erro");
    } finally {
      setEnviando(false);
    }
  }

  async function excluir(m) {
    if (!window.confirm(`Excluir ${m.nome}? As doses futuras serão canceladas e o histórico será mantido.`)) return;
    try {
      await Api.excluirMedicamento(m.id_medicamento);
      avisar(`${m.nome} removido.`);
      recarregar();
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  async function reabastecer(m) {
    let idCompartimento = m.abastecimento?.id_compartimento;
    if (!idCompartimento) {
      const livres = compartimentos.filter(c => !ocupado(c.id_compartimento));
      if (!livres.length) return avisar("Nenhum compartimento livre no dispensador.", "erro");
      const numero = window.prompt(`Em qual compartimento? Livres: ${livres.map(c => c.numero_compartimento).join(", ")}`);
      idCompartimento = livres.find(c => String(c.numero_compartimento) === numero?.trim())?.id_compartimento;
      if (!idCompartimento) return;
    }
    const qtd = Number(window.prompt(`Quantas unidades de ${m.nome} foram colocadas no compartimento?`, "10"));
    if (!qtd || qtd < 1) return;
    try {
      await Api.reabastecer({ id_medicamento: m.id_medicamento, id_compartimento: idCompartimento, quantidade: qtd });
      avisar(`${m.nome} reabastecido. Prazo de 7 dias reiniciado.`);
      recarregar();
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  const filtrados = medicamentos.filter(m => m.nome.toLowerCase().includes(busca.toLowerCase()));

  return (
    <section className="content">
      <div className="page-intro">
        <div>
          <h3>Gerenciamento de Medicamentos</h3>
          <p>Cadastre a receita, o intervalo entre doses e o compartimento do dispensador.</p>
        </div>

        <button className="primary-button" onClick={abrirNovo}>
          <Icon name={mostrarForm && !editando ? "close" : "add"} size={19} />
          {mostrarForm && !editando ? "Fechar formulário" : "Novo medicamento"}
        </button>
      </div>

      {mostrarForm && (
        <form className="form-card" onSubmit={salvar}>
          <h3>{editando ? `Editar ${editando.nome}` : "Cadastrar Novo Medicamento"}</h3>

          <div className="form-grid">
            <label>
              Nome do medicamento
              <input required placeholder="Ex: Losartana" {...campo("nome")} />
            </label>
            <label>
              Dosagem
              <input placeholder="Ex: 50 mg" {...campo("dosagem")} />
            </label>
            <label>
              Intervalo entre doses
              <select {...campo("intervalo_minutos", Number)}>
                {INTERVALOS.map(i => <option key={i.minutos} value={i.minutos}>{i.texto}</option>)}
                {!INTERVALOS.some(i => i.minutos === form.intervalo_minutos) && (
                  <option value={form.intervalo_minutos}>{intervaloTexto(form.intervalo_minutos)}</option>
                )}
              </select>
            </label>
            <label>
              Unidades por dose
              <input type="number" min="1" max="20" required {...campo("quantidade_dose")} />
            </label>

            {!editando && (
              <>
                <label>
                  Primeira dose
                  <input type="datetime-local" required {...campo("primeira_dose_em")} />
                </label>
                <label>
                  Compartimento do dispensador
                  <select {...campo("id_compartimento")} disabled={!compartimentos.length}>
                    <option value="">{compartimentos.length ? "Abastecer depois" : "Nenhum dispensador cadastrado"}</option>
                    {compartimentos.map(c => {
                      const m = ocupado(c.id_compartimento);
                      return (
                        <option key={c.id_compartimento} value={c.id_compartimento} disabled={Boolean(m)}>
                          Compartimento {c.numero_compartimento}{m ? ` (ocupado: ${m.nome})` : ""}
                        </option>
                      );
                    })}
                  </select>
                </label>
                {form.id_compartimento && (
                  <label>
                    Unidades colocadas no compartimento
                    <input type="number" min="1" max="1000" required {...campo("quantidade_abastecida")} />
                  </label>
                )}
              </>
            )}

            <label className="span-2">
              Instruções de armazenamento (opcional)
              <input placeholder="Ex: manter longe da umidade" {...campo("instrucoes_armazenamento")} />
            </label>
          </div>

          {!editando && !compartimentos.length && (
            <p className="form-hint">
              Para o dispensador liberar este remédio, cadastre o dispensador e escolha um compartimento.{" "}
              <button type="button" className="text-button" onClick={() => irPara("device")}>Ir para Dispensador →</button>
            </p>
          )}

          <div className="form-actions">
            <button type="button" className="cancel-button" onClick={() => { setMostrarForm(false); setEditando(null); }}>
              Cancelar
            </button>
            <button type="submit" className="primary-button" disabled={enviando}>
              {enviando ? "Salvando..." : "Salvar medicamento"}
            </button>
          </div>
        </form>
      )}

      <div className="search-bar">
        <Icon name="search" size={20} />
        <input
          type="text"
          placeholder="Buscar medicamento cadastrado..."
          value={busca}
          onChange={e => setBusca(e.target.value)}
        />
      </div>

      <div className="medicine-cards-grid">
        {filtrados.map(m => {
          const ab = m.abastecimento;
          const sit = ab ? SITUACAO[ab.situacao] : { classe: "status-neutral", texto: "Não abastecido" };
          return (
            <div className="medicine-card" key={m.id_medicamento}>
              <div className="medicine-card-top">
                <div className="medicine-icon">
                  <Icon name="medication" size={24} />
                </div>
                <span className={`status ${sit.classe}`}>{sit.texto}</span>
              </div>

              <div className="medicine-details">
                <strong>{m.nome}</strong>
                <span className="dose-badge">
                  {m.dosagem ? `${m.dosagem} • ` : ""}
                  {m.tratamento.quantidade_dose} un. {intervaloTexto(m.tratamento.intervalo_minutos)}
                </span>
                <span className="storage-info">Próxima dose: {dataHora(m.tratamento.proxima_dose_em)}</span>
                {ab ? (
                  <span className="storage-info">
                    Compartimento {ab.numero_compartimento} • {ab.quantidade_atual}/{ab.quantidade_inicial} un. •{" "}
                    {ab.situacao === "VENCIDO" ? "prazo vencido" : `${ab.dias_restantes} dia(s) restantes`}
                  </span>
                ) : (
                  <span className="storage-info">Ainda não colocado no dispensador</span>
                )}
              </div>

              <div className="medicine-card-footer">
                <button className="confirm-pill-btn" onClick={() => reabastecer(m)}>
                  <Icon name="inventory_2" size={17} />
                  {ab ? "Reabastecer" : "Abastecer"}
                </button>
                <div className="card-actions">
                  <button className="icon-button neutral" title="Editar" onClick={() => abrirEdicao(m)}>
                    <Icon name="edit" size={19} />
                  </button>
                  <button className="icon-button" title="Remover medicamento" onClick={() => excluir(m)}>
                    <Icon name="delete" size={19} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {filtrados.length === 0 && <p className="empty">Nenhum medicamento encontrado.</p>}
      </div>
    </section>
  );
}
