import { useState } from "react";
import { cadastrar, entrar } from "./api";
import { Icon } from "./util";

export default function Login({ aoEntrar }) {
  const [modo, setModo] = useState("entrar");
  const [form, setForm] = useState({ nome: "", nome_paciente: "", email: "", senha: "" });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  const campo = nome => ({
    value: form[nome],
    onChange: e => setForm({ ...form, [nome]: e.target.value }),
  });

  async function enviar(e) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      if (modo === "entrar") await entrar(form.email, form.senha);
      else await cadastrar({ nome: form.nome, nome_paciente: form.nome_paciente || null, email: form.email, senha: form.senha });
      aoEntrar();
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="form-card auth-card" onSubmit={enviar}>
        <div className="brand auth-brand">
          <div className="brand-icon">
            <Icon name="heart_plus" size={26} />
          </div>
          <div>
            <h2>Care Sync</h2>
            <span>Smart Dispenser</span>
          </div>
        </div>

        <h3>{modo === "entrar" ? "Entrar na sua conta" : "Criar conta de cuidador"}</h3>

        <div className="form-grid single">
          {modo === "cadastrar" && (
            <>
              <label>
                Seu nome
                <input required minLength={2} placeholder="Ex: Maria Souza" {...campo("nome")} />
              </label>
              <label>
                Nome do paciente (opcional)
                <input placeholder="Se vazio, usamos o seu nome" {...campo("nome_paciente")} />
              </label>
            </>
          )}
          <label>
            E-mail
            <input type="email" required autoComplete="email" {...campo("email")} />
          </label>
          <label>
            Senha
            <input
              type="password"
              required
              minLength={modo === "cadastrar" ? 8 : undefined}
              autoComplete={modo === "entrar" ? "current-password" : "new-password"}
              {...campo("senha")}
            />
          </label>
        </div>

        {erro && <p className="form-error">{erro}</p>}

        <div className="form-actions">
          <button type="submit" className="primary-button wide" disabled={enviando}>
            {enviando ? "Aguarde..." : modo === "entrar" ? "Entrar" : "Criar conta"}
          </button>
        </div>

        <p className="auth-switch">
          {modo === "entrar" ? "Ainda não tem conta?" : "Já tem conta?"}{" "}
          <button type="button" className="text-button" onClick={() => { setErro(""); setModo(modo === "entrar" ? "cadastrar" : "entrar"); }}>
            {modo === "entrar" ? "Cadastre-se" : "Entrar"}
          </button>
        </p>
      </form>
    </div>
  );
}
