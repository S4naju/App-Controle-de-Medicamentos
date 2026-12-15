import { Icon, dataHora, intervaloTexto, tempoNoDispensador } from "../comum";
import { CartaoPrescricao } from "../Receitas";

export default function Medicamentos({ medicamentos, acoes, abrirNovo, abrirEdicao }) {
  const porGaveta = [...medicamentos].sort(
    (a, b) => (a.abastecimento?.numero_compartimento ?? 99) - (b.abastecimento?.numero_compartimento ?? 99)
  );

  return (
    <main className="cs-content">
      <div className="cs-welcome-row">
        <div>
          <h3>Prescrições e Controle de Abastecimento (RF01)</h3>
          <p>Cadastre horários, dosagens e registre quando o remédio saiu do blister para o dispensador.</p>
        </div>
        <button type="button" className="cs-primary-btn compact" onClick={abrirNovo}>
          <Icon name="add" size={18} />
          <span>Nova Prescrição</span>
        </button>
      </div>

      <div className="cs-table-card">
        <table className="cs-rf01-table">
          <thead>
            <tr>
              <th>GAVETA</th>
              <th>MEDICAMENTO</th>
              <th>DOSAGEM</th>
              <th>PRÓXIMA DOSE</th>
              <th>PRAZO 7 DIAS</th>
              <th>AÇÕES</th>
            </tr>
          </thead>
          <tbody>
            {porGaveta.map(med => {
              const tempo = tempoNoDispensador(med.abastecimento);
              return (
                <tr key={med.id_medicamento}>
                  <td className="col-drawer">{med.abastecimento ? `#${med.abastecimento.numero_compartimento}` : "—"}</td>
                  <td>
                    <strong>{med.nome}</strong>
                    <span className="sub-cat">{intervaloTexto(med.tratamento.intervalo_minutos)}</span>
                  </td>
                  <td>{med.dosagem || "—"} ({med.tratamento.quantidade_dose} comp.)</td>
                  <td><strong>{dataHora(med.tratamento.proxima_dose_em)}</strong></td>
                  <td>
                    {tempo ? (
                      <span className={`cs-status-pill ${tempo.cor}`}>{tempo.dias.toFixed(1)} dias decorridos</span>
                    ) : (
                      <span className="cs-status-pill amber">Fora do dispensador</span>
                    )}
                  </td>
                  <td>
                    <div className="cs-table-actions">
                      <button type="button" className="cs-repor-btn" onClick={() => acoes.repor(med)}>Repor Gaveta</button>
                      <button type="button" className="cs-del-small-btn" onClick={() => acoes.excluir(med)}>Excluir</button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!medicamentos.length && (
              <tr><td colSpan={6} className="cs-empty">Nenhuma prescrição cadastrada.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="cs-block">
        <h4 className="cs-block-title">
          <Icon name="medication" size={18} /> Visualização Detalhada por Gaveta
        </h4>
        <div className="cs-prescriptions-grid">
          {porGaveta.map(med => (
            <CartaoPrescricao key={med.id_medicamento} med={med} aoEditar={abrirEdicao} aoExcluir={acoes.excluir}
              aoRepor={acoes.repor} aoTestarAlarme={acoes.testarAlarme} />
          ))}
        </div>
      </div>
    </main>
  );
}
