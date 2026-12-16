// F01 / HU01: Como cuidador, quero criar uma conta e entrar no sistema para gerenciar os dispensadores.
// Técnicas: classes de equivalência (credenciais válidas/inválidas, e-mail bem/mal formado,
// e-mail novo/já cadastrado) e valores-limite (senha 7/8 caracteres, nome 1/2 caracteres).
import { test, expect, USUARIO_PADRAO, toast, toastDeErro, mensagemDeValidacao } from "./apoio/fixtures.js";

test.describe("F01 - Cadastro e login de usuário", () => {
  test.beforeEach(async ({ page, api }) => {
    void api; // liga a API falsa antes de abrir a página
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Login de Usuário" })).toBeVisible();
  });

  const formLogin = page => page.locator("form").nth(1);
  const formCadastro = page => page.locator("form").nth(0);

  test("CT01 - login com credenciais válidas abre a escolha de dispensador", async ({ page }) => {
    const form = formLogin(page);
    await form.getByPlaceholder("Digite seu e-mail").fill(USUARIO_PADRAO.email);
    await form.getByPlaceholder("Digite sua senha").fill(USUARIO_PADRAO.senha);
    await form.getByRole("button", { name: "Confirmar" }).click();

    await expect(page.getByRole("heading", { name: "Selecione o dispensador para acessar" })).toBeVisible();
    await expect(page.getByText(`Olá, ${USUARIO_PADRAO.nome}`)).toBeVisible();
    await expect(toast(page)).toContainText("Bem-vindo(a)!");
    expect(await page.evaluate(() => localStorage.getItem("caresync.sessao"))).toContain("access_token");
  });

  test("CT02 - login com senha incorreta mostra erro e continua na tela de login", async ({ page }) => {
    const form = formLogin(page);
    await form.getByPlaceholder("Digite seu e-mail").fill(USUARIO_PADRAO.email);
    await form.getByPlaceholder("Digite sua senha").fill("SenhaErrada1");
    await form.getByRole("button", { name: "Confirmar" }).click();

    await expect(toastDeErro(page)).toContainText("E-mail ou senha invalidos.");
    await expect(page.getByRole("heading", { name: "Login de Usuário" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("caresync.sessao"))).toBeNull();
  });

  test("CT03 - login com e-mail mal formatado é bloqueado antes de chamar a API", async ({ page, api }) => {
    const form = formLogin(page);
    const campo = form.getByPlaceholder("Digite seu e-mail");
    await campo.fill("ana.caresync.com");
    await form.getByPlaceholder("Digite sua senha").fill(USUARIO_PADRAO.senha);
    await form.getByRole("button", { name: "Confirmar" }).click();

    expect(await mensagemDeValidacao(campo)).not.toBe("");
    expect(api.requisicoes.filter(r => r.caminho === "/auth/login")).toHaveLength(0);
  });

  test("CT04 - cadastro com senha de 7 caracteres (limite inferior - 1) é recusado", async ({ page, api }) => {
    const form = formCadastro(page);
    await form.getByPlaceholder("Ex: Ana Almeida").fill("Carlos Souza");
    await form.getByPlaceholder("Ex: ana@email.com").fill("carlos@caresync.com");
    const senha = form.getByPlaceholder("Mínimo de 8 caracteres");
    await senha.fill("1234567");
    await form.getByRole("button", { name: "Confirmar" }).click();

    expect(await senha.evaluate(el => el.validity.tooShort)).toBe(true);
    expect(api.requisicoes.filter(r => r.caminho === "/auth/register")).toHaveLength(0);
  });

  test("CT05 - cadastro com senha de 8 caracteres e nome de 2 letras (limites mínimos) é aceito", async ({ page, api }) => {
    const form = formCadastro(page);
    await form.getByPlaceholder("Ex: Ana Almeida").fill("Lu");
    await form.getByPlaceholder("Ex: ana@email.com").fill("lu@caresync.com");
    await form.getByPlaceholder("Mínimo de 8 caracteres").fill("12345678");
    await form.getByRole("button", { name: "Confirmar" }).click();

    await expect(page.getByRole("heading", { name: "Selecione o dispensador para acessar" })).toBeVisible();
    await expect(page.getByText("Olá, Lu")).toBeVisible();
    await expect(toast(page)).toContainText("Cadastro confirmado!");
    expect(api.estado.usuarios.map(u => u.email)).toContain("lu@caresync.com");
  });

  test("CT06 - cadastro com nome de 1 letra (limite inferior - 1) é recusado", async ({ page, api }) => {
    const form = formCadastro(page);
    const nome = form.getByPlaceholder("Ex: Ana Almeida");
    await nome.fill("L");
    await form.getByPlaceholder("Ex: ana@email.com").fill("l@caresync.com");
    await form.getByPlaceholder("Mínimo de 8 caracteres").fill("12345678");
    await form.getByRole("button", { name: "Confirmar" }).click();

    expect(await nome.evaluate(el => el.validity.tooShort)).toBe(true);
    expect(api.requisicoes.filter(r => r.caminho === "/auth/register")).toHaveLength(0);
  });

  test("CT07 - cadastro com e-mail já existente mostra o erro da API", async ({ page }) => {
    const form = formCadastro(page);
    await form.getByPlaceholder("Ex: Ana Almeida").fill("Ana Almeida");
    await form.getByPlaceholder("Ex: ana@email.com").fill(USUARIO_PADRAO.email);
    await form.getByPlaceholder("Mínimo de 8 caracteres").fill("OutraSenha1");
    await form.getByRole("button", { name: "Confirmar" }).click();

    await expect(toastDeErro(page)).toContainText("Este e-mail ja esta cadastrado");
    await expect(page.getByRole("heading", { name: "Cadastro de Usuário" })).toBeVisible();
  });

  test("CT08 - sair da conta encerra a sessão e volta ao login", async ({ page }) => {
    const form = formLogin(page);
    await form.getByPlaceholder("Digite seu e-mail").fill(USUARIO_PADRAO.email);
    await form.getByPlaceholder("Digite sua senha").fill(USUARIO_PADRAO.senha);
    await form.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByRole("heading", { name: "Selecione o dispensador para acessar" })).toBeVisible();

    await page.getByRole("button", { name: "Sair da conta" }).click();

    await expect(page.getByRole("heading", { name: "Login de Usuário" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("caresync.sessao"))).toBeNull();
  });

  test("CT08b - sessão inválida/expirada bloqueia os dados privados e volta ao login", async ({ page, api }) => {
    await page.evaluate(() => localStorage.setItem("caresync.sessao",
      JSON.stringify({ access_token: "expirado", refresh_token: "velho" })));
    await page.reload();

    await expect(page.getByRole("heading", { name: "Login de Usuário" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("caresync.sessao"))).toBeNull();
    // A API recusou (401) e o app tentou renovar a sessão uma vez antes de desistir.
    expect(api.requisicoes.some(r => r.caminho === "/auth/refresh")).toBe(true);
    await expect(page.getByText("Maria Almeida")).toHaveCount(0);
  });

  // Defeito encontrado (DEF-02): o campo type="email" do navegador aceita "ana@caresync" (sem ponto),
  // mas a API (EmailStr do Pydantic) recusa com 422 e o app mostra a mensagem técnica em inglês.
  // O backend não tem tratador para RequestValidationError (backend/app/main.py).
  test("CT07b - e-mail sem domínio completo deve mostrar mensagem clara em português", async ({ page }) => {
    test.fail(true, "DEF-02: erro de validação da API aparece em inglês e com nome técnico do campo");
    const form = formCadastro(page);
    await form.getByPlaceholder("Ex: Ana Almeida").fill("Ana Almeida");
    await form.getByPlaceholder("Ex: ana@email.com").fill("ana@caresync");
    await form.getByPlaceholder("Mínimo de 8 caracteres").fill("Senha@123");
    await form.getByRole("button", { name: "Confirmar" }).click();

    await expect(toastDeErro(page)).toBeVisible();
    await expect(toastDeErro(page)).toContainText("E-mail inválido", { timeout: 2000 });
  });
});

