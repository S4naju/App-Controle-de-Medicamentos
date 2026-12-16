import { useState } from "react";
import { cadastrar, entrar } from "../api";
import { Icon, Marca, Toast } from "../comum";

const EMAIL_VALIDO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Tela de entrada: cadastro e login lado a lado (Supabase Auth via backend).
export default function Entrada({ aoEntrar, verExemplos }) {
  const [cadastro, setCadastro] = useState({ nome: "", email: "", senha: "" });
  const [login, setLogin] = useState({ email: "", senha: "" });
  const [enviando, setEnviando] = useState(null);
  const [toast, setToast] = useState(null);

  function avisarErro(texto) {
    setToast({ texto, tipo: "erro" });
    setTimeout(() => setToast(null), 5000);
  }

  async function enviarCadastro(e) {
    e.preventDefault();
    // O type="email" do navegador aceita "ana@caresync" (sem ponto), mas a API não (DEF-02).
    if (!EMAIL_VALIDO.test(cadastro.email.trim())) {
      avisarErro("E-mail inválido. Use o formato nome@dominio.com.");
      return;
    }
    setEnviando("cadastro");
    try {
      await cadastrar({ nome: cadastro.nome.trim(), email: cadastro.email.trim(), senha: cadastro.senha });
      aoEntrar(`Cadastro confirmado! Agora escolha ou cadastre um dispensador.`);
    } catch (err) {
      avisarErro(err.message);
    } finally {
      setEnviando(null);
    }
  }

  async function enviarLogin(e) {
    e.preventDefault();
    setEnviando("login");
    try {
      await entrar(login.email.trim(), login.senha);
      aoEntrar("Bem-vindo(a)! Escolha o dispensador.");
    } catch (err) {
      avisarErro(err.message);
    } finally {
      setEnviando(null);
    }
  }

  return (
    <div className="cs-entry-page">
      <Toast toast={toast} />
      <div className="cs-auth-container">
        <div className="cs-entry-header">
          <Marca subtitulo="Sistema Inteligente de Controle de Medicação" />
        </div>

        <div className="cs-auth-grid">
          <div className="cs-auth-card">
            <div className="cs-auth-card-header">
              <span className="cs-kicker">PRIMEIRO ACESSO</span>
              <h2>Cadastro de Usuário</h2>
              <p>Crie sua conta para acessar e gerenciar os dispensadores</p>
            </div>

            <form onSubmit={enviarCadastro} className="cs-auth-form">
              <div className="cs-input-group">
                <label>Nome</label>
                <input required minLength={2} placeholder="Ex: Ana Almeida" value={cadastro.nome}
                  onChange={e => setCadastro({ ...cadastro, nome: e.target.value })} />
              </div>
              <div className="cs-input-group">
                <label>E-mail</label>
                <input required type="email" autoComplete="email" placeholder="Ex: ana@email.com" value={cadastro.email}
                  onChange={e => setCadastro({ ...cadastro, email: e.target.value })} />
              </div>
              <div className="cs-input-group">
                <label>Senha</label>
                <input required type="password" minLength={8} autoComplete="new-password" placeholder="Mínimo de 8 caracteres"
                  value={cadastro.senha} onChange={e => setCadastro({ ...cadastro, senha: e.target.value })} />
              </div>
              <button type="submit" className="cs-primary-btn" disabled={enviando === "cadastro"}>
                {enviando === "cadastro" ? "Criando conta..." : "Confirmar"}
              </button>
            </form>
          </div>

          <div className="cs-auth-card login-side">
            <div className="cs-auth-card-header">
              <span className="cs-kicker">JÁ POSSUI CONTA</span>
              <h2>Login de Usuário</h2>
              <p>Entre com seu e-mail e senha</p>
            </div>

            <form onSubmit={enviarLogin} className="cs-auth-form">
              <div className="cs-input-group">
                <label>E-mail</label>
                <input required type="email" autoComplete="email" placeholder="Digite seu e-mail" value={login.email}
                  onChange={e => setLogin({ ...login, email: e.target.value })} />
              </div>
              <div className="cs-input-group">
                <label>Senha</label>
                <input required type="password" autoComplete="current-password" placeholder="Digite sua senha"
                  value={login.senha} onChange={e => setLogin({ ...login, senha: e.target.value })} />
              </div>
              <div className="cs-login-spacer"></div>
              <button type="submit" className="cs-primary-btn" disabled={enviando === "login"}>
                {enviando === "login" ? "Entrando..." : "Confirmar"}
              </button>
            </form>
          </div>
        </div>

        <button type="button" className="cs-demo-link" onClick={verExemplos}>
          <Icon name="groups" size={18} /> Ver pacientes e medicamentos de exemplo do banco
        </button>
      </div>
    </div>
  );
}
