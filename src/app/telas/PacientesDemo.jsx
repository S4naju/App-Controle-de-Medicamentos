import { useEffect, useState } from "react";
import { Api } from "../api";
import { Icon, Marca, dataHora, idade, iniciais, intervaloTexto } from "../comum";

const COR_SITUACAO = { OK: "green", ATENCAO: "amber", VENCIDO: "danger" };
const TEXTO_SITUACAO = { OK: "Dentro do prazo", ATENCAO: "Vence em menos de 1 dia", VENCIDO: "Prazo vencido" };

// Vitrine pública: pacientes de exemplo do banco e os medicamentos de cada um (sem login).
export default function PacientesDemo({ voltar, textoVoltar = "Voltar" }) {
  const [pacientes, setPacientes] = useState(null);
  const [erro, setErro] = useState(null);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    Api.pacientesDemo().then(setPacientes).catch(e => setErro(e.message));
  }, []);

  const termo = busca.trim().toLowerCase();
  const filtrados = (pacientes || []).filter(
    p => !termo || p.nome.toLowerCase().includes(termo) || p.medicamentos.some(m => m.nome.toLowerCase().includes(termo))
  );
  const totalMeds = (pacientes || []).reduce((s, p) => s + p.medicamentos.length, 0);

  return (
    <div className="cs-entry-page">
      <div className="cs-entry-container">
        <div className="cs-auth-topbar">
          <Marca subtitulo="Sistema Inteligente de Controle de Medicação" />
          <button type="button" className="cs-back-link" onClick={voltar}>
            <Icon name="arrow_back" size={16} /> {textoVoltar}
          </button>
        </div>

        <div className="cs-entry-title-block">
          <span className="cs-kicker">DADOS DE EXEMPLO DO BANCO</span>
          <h2>Pacientes e medicamentos</h2>
          <p>
            {pacientes
              ? `${pacientes.length} pacientes e ${totalMeds} medicamentos cadastrados no banco de demonstração.`
              : "Carregando os pacientes do banco..."}
          </p>
        </div>

        {pacientes?.length > 0 && (
          <div className="cs-demo-busca">
            <Icon name="search" size={18} />
            <input placeholder="Buscar paciente ou medicamento" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
        )}

        {erro && <p className="cs-empty">Não foi possível carregar os pacientes: {erro}</p>}
        {pacientes && !filtrados.length && <p className="cs-empty">Nenhum paciente encontrado.</p>}

        <div className="cs-devices-grid">
          {filtrados.map(p => (
            <CartaoPaciente key={p.id_paciente} paciente={p} />
          ))}
        </div>
      </div>
    </div>
  );
}

function CartaoPaciente({ paciente }) {
  const anos = idade(paciente.data_nascimento);
  return (
    <article className="cs-device-select-card cs-demo-card">
      <div className="cs-demo-head">
        <span className="cs-patient-avatar">{iniciais(paciente.nome)}</span>
        <div>
          <strong>{paciente.nome}</strong>
          <small>
            {anos !== null ? `${anos} anos` : "Idade não informada"}
            {paciente.numero_serie ? ` • ${paciente.numero_serie}` : ""}
          </small>
        </div>
      </div>
      <p className="cs-demo-resp">
        <Icon name="person" size={15} /> Responsável: {paciente.responsavel}
      </p>

      <ul className="cs-demo-meds">
        {paciente.medicamentos.map(m => (
          <li key={m.id_medicamento}>
            <div className="cs-demo-med-top">
              <Icon name="medication" size={18} />
              <strong>{m.nome}</strong>
              {m.dosagem && <span className="cs-demo-dose">{m.dosagem}</span>}
            </div>
            <div className="cs-demo-med-info">
              {m.intervalo_minutos ? (
                <span>{intervaloTexto(m.intervalo_minutos)} • {m.quantidade_dose} comp.</span>
              ) : (
                <span>Tratamento encerrado</span>
              )}
              {m.numero_compartimento && <span>Gaveta #{m.numero_compartimento} • {m.quantidade_atual} no estoque</span>}
              {m.proxima_dose_em && m.intervalo_minutos && <span>Próxima dose: {dataHora(m.proxima_dose_em)}</span>}
            </div>
            {m.data_limite_armazenamento && (
              <span className={`cs-status-pill ${COR_SITUACAO[m.situacao] || "green"}`}>
                {TEXTO_SITUACAO[m.situacao] || m.situacao}
                {m.situacao !== "VENCIDO" && m.dias_restantes !== null ? ` • faltam ${m.dias_restantes} dias` : ""}
              </span>
            )}
          </li>
        ))}
        {!paciente.medicamentos.length && <li className="cs-empty">Sem medicamentos cadastrados.</li>}
      </ul>
    </article>
  );
}
