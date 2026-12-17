import { Icon } from "../comum";

// Aba "Configurações" do menu inferior do celular. Reúne o que não cabe na barra
// (Dispositivo, Pacientes de exemplo, trocar dispensador e sair).
export default function Configuracoes({ usuario, dispositivo, irPara, verExemplos, trocar, aoSair }) {
  const itens = [
    { icone: "memory", texto: "Dispositivo", detalhe: "Gavetas, sensores e conexão do dispensador", acao: () => irPara("device") },
    { icone: "groups", texto: "Pacientes de exemplo", detalhe: "Vitrine com pacientes fictícios", acao: verExemplos },
    { icone: "swap_horiz", texto: "Trocar dispositivo", detalhe: "Escolher outro dispensador ou cadastrar um novo", acao: trocar },
  ];

  return (
    <main className="cs-content">
      <div className="cs-config-perfil">
        <div className="cs-user-avatar"><Icon name="person" size={22} /></div>
        <div>
          <strong>{usuario?.nome}</strong>
          <span>{dispositivo.proprietario ? "Responsável principal" : "Cuidador vinculado"}</span>
        </div>
      </div>

      <div className="cs-config-lista">
        {itens.map(item => (
          <button key={item.texto} type="button" className="cs-config-item" onClick={item.acao}>
            <span className="cs-config-icone"><Icon name={item.icone} size={20} /></span>
            <span className="cs-config-texto">
              <strong>{item.texto}</strong>
              <small>{item.detalhe}</small>
            </span>
            <Icon name="chevron_right" size={20} />
          </button>
        ))}
      </div>

      <button type="button" className="cs-config-item cs-config-sair" onClick={aoSair}>
        <span className="cs-config-icone"><Icon name="logout" size={20} /></span>
        <span className="cs-config-texto"><strong>Sair da conta</strong></span>
      </button>
    </main>
  );
}
