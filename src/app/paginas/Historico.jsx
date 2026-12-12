import { Icon, STATUS_DOSE, dataHora } from "../util";

export default function Historico({ historico }) {
  return (
    <section className="content">
      <div className="page-intro">
        <div>
          <h3>Histórico de Administração</h3>
          <p>Doses programadas, liberadas pelo dispensador e retiradas confirmadas pelo sensor.</p>
        </div>
      </div>

      <div className="history-card">
        {historico.map(item => {
          const st = STATUS_DOSE[item.status] || { classe: "status-neutral", texto: item.status, icone: "info" };
          return (
            <div className="history-row" key={item.id_dispensacao}>
              <div className={`history-icon ${st.classe}`}>
                <Icon name={st.icone} size={22} />
              </div>
              <div className="medicine-details">
                <strong>{item.nome_medicamento}</strong>
                <span>
                  {item.dosagem ? `${item.dosagem} • ` : ""}
                  Programada {dataHora(item.data_hora_programada)}
                  {item.data_hora_liberacao && ` • liberada ${dataHora(item.data_hora_liberacao)}`}
                  {item.data_hora_retirada && ` • retirada ${dataHora(item.data_hora_retirada)}`}
                </span>
              </div>
              <span className={`status ${st.classe}`}>{st.texto}</span>
            </div>
          );
        })}

        {historico.length === 0 && <p className="empty">Nenhum registro disponível.</p>}
      </div>
    </section>
  );
}
