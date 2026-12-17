from app.database import cliente_supabase, conexao_confiavel


def _tokens(sessao, usuario) -> dict:
    return {
        "access_token": sessao.access_token,
        "refresh_token": sessao.refresh_token,
        "expires_at": sessao.expires_at,
        "token_type": "bearer",
        "user_id": usuario.id,
        "email": usuario.email,
    }


def realizar_login(email: str, senha: str) -> dict:
    cliente = cliente_supabase()
    try:
        resposta = cliente.auth.sign_in_with_password({"email": email, "password": senha})
    except Exception:
        raise ValueError("E-mail ou senha invalidos.")
    return _tokens(resposta.session, resposta.user)


def renovar_sessao(refresh_token: str) -> dict:
    cliente = cliente_supabase()
    try:
        resposta = cliente.auth.refresh_session(refresh_token)
    except Exception:
        raise ValueError("Sessao expirada. Faca login novamente.")
    if not resposta.session:
        raise ValueError("Sessao expirada. Faca login novamente.")
    return _tokens(resposta.session, resposta.user)


def realizar_cadastro(nome: str, email: str, senha: str, nome_paciente: str | None = None) -> dict:
    cliente = cliente_supabase()
    try:
        resposta = cliente.auth.sign_up({"email": email, "password": senha})
    except Exception as erro:
        if "already" not in str(erro).lower():
            raise ValueError(f"Nao foi possivel criar a conta: {erro}")
        # A conta ja existe no Supabase Auth (ex.: um cadastro anterior parou no meio).
        # Se a senha confere, completa o cadastro em vez de dar erro.
        try:
            resposta = cliente.auth.sign_in_with_password({"email": email, "password": senha})
        except Exception:
            raise ValueError("Este e-mail ja esta cadastrado. Use 'Entrar'.")

    if not resposta.user:
        raise ValueError("Nao foi possivel criar a conta.")
    if not resposta.session:
        raise ValueError(
            "Conta criada, mas sem sessao. Desligue 'Confirm email' em "
            "Authentication > Providers > Email no Supabase."
        )

    # O perfil e o primeiro paciente sao criados pelo backend confiavel: em Perfis_Previlegios.sql
    # o papel authenticated nao tem INSERT na tabela usuario. O id vem da resposta do Supabase Auth.
    try:
        with conexao_confiavel() as conn:
            usuario = conn.execute(
                """INSERT INTO public.usuario (auth_user_id, nome) VALUES (%s, %s)
                   ON CONFLICT (auth_user_id) DO UPDATE SET nome = EXCLUDED.nome
                   RETURNING id_usuario, nome""",
                (resposta.user.id, nome.strip()),
            ).fetchone()
            # O paciente normalmente e cadastrado junto com o dispensador. Se o nome vier no
            # cadastro, ja cria (uma vez so).
            paciente = None
            if nome_paciente and nome_paciente.strip():
                paciente = conn.execute(
                    "SELECT * FROM public.paciente WHERE id_usuario = %s AND nome = %s LIMIT 1",
                    (usuario["id_usuario"], nome_paciente.strip()),
                ).fetchone() or conn.execute(
                    "INSERT INTO public.paciente (id_usuario, nome) VALUES (%s, %s) RETURNING *",
                    (usuario["id_usuario"], nome_paciente.strip()),
                ).fetchone()
    except Exception as erro:
        raise ValueError(
            "A conta foi criada no Supabase, mas o backend nao conseguiu gravar no banco. "
            f"Confira a DATABASE_URL no arquivo .env. Detalhe: {type(erro).__name__}: {erro}"
        )

    return {
        "mensagem": "Cadastro realizado com sucesso!",
        **_tokens(resposta.session, resposta.user),
        "usuario": {"id_usuario": str(usuario["id_usuario"]), "nome": usuario["nome"]},
        "paciente": paciente,
    }
