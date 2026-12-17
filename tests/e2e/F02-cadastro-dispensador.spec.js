// F02 / HU02: Como cuidador, quero cadastrar o dispensador (ESP32) de um paciente para controlar as gavetas.
// Técnicas: valores-limite (quantidade de gavetas 0/1/32/33, senha de vínculo 5/6 caracteres)
// e classes de equivalência (MAC válido em formatos diferentes, MAC inválido, MAC já cadastrado).
import { test, expect, toastDeErro, mensagemDeValidacao } from "./apoio/fixtures.js";
import { MAC_PADRAO } from "./apoio/api-falsa.js";

test.use({ cenario: { comDispensador: false } });

test.describe("F02 - Cadastro de dispensador", () => {
  test.beforeEach(async ({ page, api }) => {
    void api;
    await page.addInitScript(() => {
      localStorage.setItem("caresync.sessao", JSON.stringify({ access_token: "token-usr-1", refresh_token: "refresh" }));
    });
    await page.goto("/");
    await page.getByRole("button", { name: /Cadastrar novo dispensador/ }).click();
    await expect(page.locator(".cs-modal-header")).toContainText("Cadastrar novo dispensador");
  });

  const modal = page => page.locator(".cs-modal-card");

  async function preencher(page, { mac = "A4:CF:12:3B:9E:02", gavetas = "2", senha = "vinculo1", novoPaciente } = {}) {
    const m = modal(page);
    if (novoPaciente) {
      await m.getByRole("combobox").selectOption("novo");
      await m.getByPlaceholder("Ex: Maria Almeida").fill(novoPaciente);
    }
    await m.getByPlaceholder("Ex: A4:CF:12:3B:9E:01").fill(mac);
    await m.getByRole("spinbutton").fill(gavetas);
    await m.getByPlaceholder("Mínimo de 6 caracteres").fill(senha);
    await m.getByRole("button", { name: "Cadastrar dispensador" }).click();
  }

  const chamadasCadastro = api => api.requisicoes.filter(r => r.metodo === "POST" && r.caminho === "/dispositivos");

  test("CT09 - cadastro válido (1 gaveta, senha de 6, MAC sem separador) normaliza o MAC e mostra o token", async ({ page, api }) => {
    await preencher(page, { mac: "a4cf123b9e02", gavetas: "1", senha: "abc123", novoPaciente: "José Pereira" });

    await expect(page.getByRole("heading", { name: "Dispensador cadastrado!" })).toBeVisible();
    await expect(modal(page)).toContainText("A4:CF:12:3B:9E:02");
    await expect(page.locator(".cs-token-box")).toHaveText("tok-A4CF123B9E02");

    await modal(page).getByRole("button", { name: "Acessar painel deste paciente" }).click();
    await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
    await expect(page.locator(".cs-patient-trigger")).toContainText("José Pereira");
    expect(api.estado.dispositivos[0].compartimento).toHaveLength(1);
  });

  test("CT10 - 32 gavetas (limite superior) é aceito", async ({ page, api }) => {
    await preencher(page, { gavetas: "32" });
    await expect(page.getByRole("heading", { name: "Dispensador cadastrado!" })).toBeVisible();
    expect(chamadasCadastro(api)[0].corpo.quantidade_compartimentos).toBe(32);
  });

  for (const [ct, gavetas, regra] of [["CT11", "0", "rangeUnderflow"], ["CT12", "33", "rangeOverflow"]]) {
    test(`${ct} - ${gavetas} gavetas (fora do intervalo 1 a 32) é recusado`, async ({ page, api }) => {
      await preencher(page, { gavetas });
      const campo = modal(page).getByRole("spinbutton");
      expect(await campo.evaluate((el, r) => el.validity[r], regra)).toBe(true);
      expect(chamadasCadastro(api)).toHaveLength(0);
    });
  }

  for (const [ct, mac] of [["CT13", "A4:CF:12:3B:9E"], ["CT14", "G4:CF:12:3B:9E:01"]]) {
    test(`${ct} - MAC inválido "${mac}" é recusado`, async ({ page, api }) => {
      await preencher(page, { mac });
      const campo = modal(page).getByPlaceholder("Ex: A4:CF:12:3B:9E:01");
      expect(await campo.evaluate(el => el.validity.patternMismatch)).toBe(true);
      expect(await mensagemDeValidacao(campo)).not.toBe("");
      expect(chamadasCadastro(api)).toHaveLength(0);
    });
  }

  test("CT15 - senha de vínculo com 5 caracteres (limite inferior - 1) é recusada", async ({ page, api }) => {
    await preencher(page, { senha: "abc12" });
    const campo = modal(page).getByPlaceholder("Mínimo de 6 caracteres");
    expect(await campo.evaluate(el => el.validity.tooShort)).toBe(true);
    expect(chamadasCadastro(api)).toHaveLength(0);
  });

  test("CT16 - MAC já cadastrado mostra o erro da API e mantém o formulário aberto", async ({ page, api }) => {
    api.estado.dispositivos.push({
      id_dispositivo: "dev-x", id_paciente: "outro", mac_address: MAC_PADRAO, proprietario: false, online: true,
      ultimo_contato: null, compartimento: [],
    });
    await preencher(page, { mac: MAC_PADRAO.toLowerCase() });

    await expect(toastDeErro(page)).toContainText("Este MAC ja esta cadastrado");
    await expect(page.locator(".cs-modal-header")).toContainText("Cadastrar novo dispensador");
  });

  // Defeito encontrado (DEF-01): o app cria o paciente novo antes de cadastrar o dispensador.
  // Se o cadastro do dispensador falhar, o paciente fica criado sem dispensador, e cada nova
  // tentativa cria outro paciente igual. test.fail(): o teste descreve o comportamento correto
  // e fica marcado como "falha esperada" até o defeito ser corrigido.
  test("CT16b - falha no cadastro do dispensador não deve deixar paciente novo criado", async ({ page, api }) => {
    test.fail(true, "DEF-01: paciente órfão quando o cadastro do dispensador falha");
    api.estado.dispositivos.push({
      id_dispositivo: "dev-x", id_paciente: "outro", mac_address: MAC_PADRAO, proprietario: false, online: true,
      ultimo_contato: null, compartimento: [],
    });
    const pacientesAntes = api.estado.pacientes.length;

    await preencher(page, { mac: MAC_PADRAO, novoPaciente: "Paciente Repetido" });
    await expect(toastDeErro(page)).toContainText("Este MAC ja esta cadastrado");
    await modal(page).getByRole("button", { name: "Cadastrar dispensador" }).click(); // usuário tenta de novo
    await expect(toastDeErro(page)).toContainText("Este MAC ja esta cadastrado");

    expect(api.estado.pacientes).toHaveLength(pacientesAntes);
  });
});
