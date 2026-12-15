import { Api } from "../api";
import { ALERTA, Icon, dataHora, hora } from "../comum";
import { CartaoPrescricao } from "../Receitas";

export default function Home({ paciente, medicamentos, historico, alertas, acoes, abrirNovo, abrirEdicao, irPara, recarregar, avisar }) {
  const porHorario = [...medicamentos].sort((a, b) =>
    (a.tratamento.proxima_dose_em || "9").localeCompare(b.tratamento.proxima_dose_em || "9")
  );
  const em24h = medicamentos.filter(m => {
    const t = m.tratamento.proxima_dose_em && new Date(m.tratamento.proxima_dose_em).getTime();
    return t && t - Date.now() < 86400000;
  }).length;
  const alertasArmazenamento = medicamentos.filter(m => m.abastecimento && m.abastecimento.situacao !== "OK").length;
  const aguardando = historico.filter(h => h.status === "LIBERADA" || h.status === "ATRASADA");
  const naoVistos = alertas.filter(a => !a.visualizado);

  async function marcarVisto(a) {
    try {
      await Api.marcarAlertaVisto(a.id_alerta);
      recarregar();
    } catch (err) {
      avisar(err.message, "erro");
    }
  }

  return (
    <main className="cs-content">
      <div className="cs-welcome-row">
        <div>
          <h3>Olá! Bem-vindo ao CareSync.</h3>
          <p>
            Acompanhe os medicamentos de <strong>{paciente?.nome}</strong> e o funcionamento do dispositivo.
          </p>
        </div>
        <div className="cs-date-box">
          <Icon name="calendar_today" size={16} />
          <span>{new Date().toLocaleDateString("pt-BR")}</span>
        </div>
      </div>

      <div className="cs-kpi-grid">
        <div className="cs-kpi-card">
          <div className="cs-kpi-icon green"><Icon name="medication" size={24} /></div>
          <div>
            <span>Medicamentos cadastrados</span>
            <h2>{medicamentos.length}</h2>
          </div>
        </div>
        <div className="cs-kpi-card">
          <div className="cs-kpi-icon blue"><Icon name="schedule" size={24} /></div>
          <div>
            <span>Doses nas próximas 24 h</span>
            <h2>{em24h}</h2>
          </div>
        </div>
        <div className="cs-kpi-card">
          <div className="cs-kpi-icon amber"><Icon name="notifications" size={24} /></div>
          <div>
            <span>Alertas de armazenamento</span>
            <h2>{alertasArmazenamento}</h2>
          </div>
        </div>
      </div>

      <div className="cs-block">
        <h4 className="cs-block-title">
          <Icon name="notifications" size={18} /> Avisos importantes
        </h4>

        {aguardando.map(h => (
          <div key={h.id_dispensacao} className={`cs-alert-box ${h.status === "ATRASADA" ? "red" : "amber"}`}>
            <Icon name={h.status === "ATRASADA" ? "alarm" : "hourglass_top"} size={22} />
            <div>
              <strong>{h.nome_medicamento}: {h.status === "ATRASADA" ? "dose atrasada, ainda não retirada" : "liberada, aguardando retirada"}</strong>
              <p>Liberada às {hora(h.data_hora_liberacao)}. Prazo de retirada: {hora(h.prazo_retirada)}.</p>
            </div>
          </div>
        ))}

        {naoVistos.slice(0, 6).map(a => {
          const info = ALERTA[a.tipo] || { icone: "warning", titulo: a.tipo };
          return (
            <div key={a.id_alerta} className={`cs-alert-box ${info.critico ? "red" : "amber"}`}>
              <Icon name={info.icone} size={22} />
              <div className="cs-alert-body">
                <strong>{info.titulo}{a.nome_medicamento ? `: ${a.nome_medicamento}` : ""}</strong>
                <p>{a.mensagem}</p>
                <small>{dataHora(a.data_hora)}</small>
              </div>
              <button type="button" className="cs-mini-btn" title="Marcar como lido" onClick={() => marcarVisto(a)}>
                <Icon name="done" size={17} /> Lido
              </button>
            </div>
          );
        })}

        <div className="cs-alert-amber">
          <Icon name="light_mode" size={22} />
          <div>
            <strong>Proteja os medicamentos da luz solar</strong>
            <p>Mantenha o dispensador em local protegido do sol e de fontes de calor.</p>
          </div>
        </div>
      </div>

      <div className="cs-block">
        <div className="cs-block-header">
          <h4 className="cs-block-title">
            <Icon name="schedule" size={18} /> Próximos horários
          </h4>
          <button type="button" className="cs-link-btn" onClick={() => irPara("medicines")}>Ver todos</button>
        </div>

        <div className="cs-schedule-list">
          {porHorario.map(med => (
            <div className="cs-schedule-item" key={med.id_medicamento}>
              <div className="cs-sched-icon"><Icon name="medication" size={20} /></div>
              <div className="cs-sched-info">
                <strong>{med.nome}</strong>
                <span>
                  {med.dosagem ? `${med.dosagem} • ` : ""}
                  {med.abastecimento ? `Gaveta #${med.abastecimento.numero_compartimento}` : "Sem gaveta"}
                </span>
              </div>
              <div className="cs-sched-time">
                <Icon name="schedule" size={15} />
                <span>{dataHora(med.tratamento.proxima_dose_em)}</span>
              </div>
            </div>
          ))}
          {!medicamentos.length && <p className="cs-empty">Nenhum medicamento cadastrado ainda.</p>}
        </div>

        <div className="cs-late-info">
          <Icon name="warning" size={20} />
          <div>
            <strong>Monitoramento de doses atrasadas</strong>
            <p>
              Caso a retirada não seja confirmada em até 30 minutos após a liberação, o sistema gera um alerta
              crítico ao responsável.
            </p>
          </div>
        </div>
      </div>

      <button type="button" className="cs-wide-register-btn" onClick={abrirNovo}>
        <Icon name="add_circle" size={20} />
        <span>Cadastrar Medicamento</span>
      </button>

      <div className="cs-block">
        <div className="cs-block-header">
          <h4 className="cs-block-title">
            <Icon name="assignment" size={18} /> Prescrições Ativas ({medicamentos.length} cadastradas)
          </h4>
          <span className="cs-hint-right">Clique em "Testar Alarme" para demonstrar o ESP32</span>
        </div>

        <div className="cs-prescriptions-grid">
          {medicamentos.map(med => (
            <CartaoPrescricao key={med.id_medicamento} med={med} aoEditar={abrirEdicao} aoExcluir={acoes.excluir}
              aoRepor={acoes.repor} aoTestarAlarme={acoes.testarAlarme} />
          ))}
        </div>
      </div>

      <div className="cs-whatsapp-box">
        <div className="cs-whatsapp-header">
          <Icon name="chat" size={20} />
          <h4>Notificações por WhatsApp</h4>
        </div>
        <div className="cs-whatsapp-grid single">
          <div className="cs-whatsapp-status">
            <Icon name="update" size={22} />
            <span>
              Próxima versão. Por enquanto os alertas de atraso, prazo e falhas aparecem aqui no app para todos os
              cuidadores vinculados ao dispensador.
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
