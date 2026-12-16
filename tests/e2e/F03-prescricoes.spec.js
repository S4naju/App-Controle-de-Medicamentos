// F03 / HU03 (RF01): Como cuidador, quero cadastrar, editar e excluir as prescrições do paciente,
// informando gaveta, dose, intervalo e a quantidade colocada no dispensador.
// Técnicas: valores-limite (comprimidos por dose 0/1/20/21; comprimidos na gaveta 0/1/1000/1001)
// e classes de equivalência (gaveta livre / ocupada / sem gaveta; nome preenchido / vazio).
import { test, expect, toast } from "./apoio/fixtures.js";

test.use({ cenario: { medicamentos: [{ nome: "Metformina", dosagem: "850mg", gaveta: 2, diasNoDispensador: 1 }] } });

const modal = page => page.locator(".cs-modal-card");
const chamadasCriar = api => api.requisicoes.filter(r => r.metodo === "POST" && r.caminho === "/medicamentos");

async function abrirCadastro(page) {
  await page.getByRole("button", { name: /Cadastrar Medicamento/ }).click();
  await expect(modal(page)).toContainText("Cadastrar Novo Medicamento");
}

async function preencher(page, { nome = "Losartana", dosagem = "50mg", porDose = "1", naGaveta = "10", gaveta } = {}) {
  const m = modal(page);
  if (gaveta !== undefined) await m.getByLabel(/Gaveta do Dispensador/).selectOption(gaveta);
  await m.getByLabel("Nome do Medicamento").fill(nome);
  await m.getByLabel("Dosagem").fill(dosagem);
  await m.getByLabel("Comprimidos por dose").fill(porDose);
  const campoGaveta = m.getByLabel("Comprimidos colocados na gaveta");
  if (await campoGaveta.count()) await campoGaveta.fill(naGaveta);
}

const salvar = page => modal(page).getByRole("button", { name: "Salvar Prescrição" }).click();

test.describe("F03 - Cadastro, edição e exclusão de prescrições", () => {
  test("CT17 - cadastrar prescrição válida na primeira gaveta livre", async ({ painel: page, api }) => {
    await abrirCadastro(page);
    await expect(modal(page).getByLabel(/Gaveta do Dispensador/)).toHaveValue("dev-1-g1"); // sugere a gaveta livre
    await preencher(page, { nome: "Losartana", dosagem: "50mg", porDose: "2", naGaveta: "14" });
    await modal(page).getByLabel("Intervalo entre doses").selectOption({ label: "De 12 em 12 horas" });
    await salvar(page);

    await expect(toast(page)).toContainText("Losartana cadastrado na Gaveta #1!");
    await expect(modal(page)).toHaveCount(0);
    await expect(page.locator(".cs-kpi-card").first()).toContainText("2");

    await page.locator(".cs-nav-menu").getByRole("button", { name: /Medicamentos/ }).click();
    const linha = page.locator(".cs-rf01-table tbody tr", { hasText: "Losartana" });
    await expect(linha).toContainText("#1");
    await expect(linha).toContainText("50mg (2 comp.)");
    await expect(linha).toContainText("de 12 em 12 h");
    expect(chamadasCriar(api)[0].corpo).toMatchObject({ quantidade_dose: 2, intervalo_minutos: 720, quantidade_abastecida: 14 });
  });

  for (const [ct, valor, aceito] of [["CT18a", "0", false], ["CT18b", "1", true], ["CT18c", "20", true], ["CT18d", "21", false]]) {
    test(`${ct} - comprimidos por dose = ${valor} (${aceito ? "aceito" : "recusado"})`, async ({ painel: page, api }) => {
      await abrirCadastro(page);
      await preencher(page, { porDose: valor });
      await salvar(page);
      if (aceito) {
        await expect(toast(page)).toContainText("cadastrado na Gaveta #1!");
        expect(chamadasCriar(api)[0].corpo.quantidade_dose).toBe(Number(valor));
      } else {
        const campo = modal(page).getByLabel("Comprimidos por dose");
        expect(await campo.evaluate(el => el.validity.valid)).toBe(false);
        expect(chamadasCriar(api)).toHaveLength(0);
      }
    });
  }

  for (const [ct, valor, aceito] of [["CT19a", "0", false], ["CT19b", "1", true], ["CT19c", "1000", true], ["CT19d", "1001", false]]) {
    test(`${ct} - comprimidos colocados na gaveta = ${valor} (${aceito ? "aceito" : "recusado"})`, async ({ painel: page, api }) => {
      await abrirCadastro(page);
      await preencher(page, { naGaveta: valor });
      await salvar(page);
      if (aceito) {
        await expect(toast(page)).toContainText("cadastrado na Gaveta #1!");
        expect(chamadasCriar(api)[0].corpo.quantidade_abastecida).toBe(Number(valor));
      } else {
        const campo = modal(page).getByLabel("Comprimidos colocados na gaveta");
        expect(await campo.evaluate(el => el.validity.valid)).toBe(false);
        expect(chamadasCriar(api)).toHaveLength(0);
      }
    });
  }

  test("CT20 - nome do medicamento vazio é recusado", async ({ painel: page, api }) => {
    await abrirCadastro(page);
    await preencher(page, { nome: "" });
    await salvar(page);
    expect(await modal(page).getByLabel("Nome do Medicamento").evaluate(el => el.validity.valueMissing)).toBe(true);
    expect(chamadasCriar(api)).toHaveLength(0);
  });

  test("CT21 - gaveta ocupada aparece desabilitada e 'colocar depois' cria sem gaveta", async ({ painel: page, api }) => {
    await abrirCadastro(page);
    const select = modal(page).getByLabel(/Gaveta do Dispensador/);
    const opcao = select.locator("option", { hasText: "Gaveta #2" });
    await expect(opcao).toHaveText("Gaveta #2 (ocupada: Metformina)");
    expect(await opcao.evaluate(o => o.disabled)).toBe(true);

    await preencher(page, { nome: "Vitamina D", gaveta: "" });
    await expect(modal(page).getByLabel("Comprimidos colocados na gaveta")).toHaveCount(0);
    await salvar(page);

    await expect(toast(page)).toContainText("Vitamina D cadastrado!");
    expect(chamadasCriar(api)[0].corpo).toMatchObject({ id_compartimento: null, quantidade_abastecida: null });
    await expect(page.locator(".cs-presc-card", { hasText: "Vitamina D" })).toContainText("AINDA NÃO ESTÁ EM UMA GAVETA");
  });

  test("CT22 - editar prescrição altera dose e intervalo", async ({ painel: page }) => {
    const cartao = page.locator(".cs-presc-card", { hasText: "Metformina" });
    await cartao.getByRole("button", { name: /Editar/ }).click();
    await expect(modal(page)).toContainText("Editar Prescrição");
    await expect(modal(page).getByLabel("Nome do Medicamento")).toHaveValue("Metformina");

    await modal(page).getByLabel("Comprimidos por dose").fill("2");
    await modal(page).getByLabel("Intervalo entre doses").selectOption({ label: "1 vez ao dia" });
    await salvar(page);

    await expect(toast(page)).toContainText("Prescrição atualizada com sucesso!");
    await expect(cartao).toContainText("2 comprimido(s) • 1 vez ao dia");
  });

  test("CT23 - excluir prescrição pede confirmação; cancelar mantém, confirmar remove", async ({ painel: page, api }) => {
    const cartao = page.locator(".cs-presc-card", { hasText: "Metformina" });

    page.once("dialog", d => d.dismiss());
    await cartao.getByRole("button", { name: /Excluir/ }).click();
    await expect(cartao).toBeVisible();
    expect(api.requisicoes.filter(r => r.metodo === "DELETE")).toHaveLength(0);

    page.once("dialog", d => {
      expect(d.message()).toContain("Excluir Metformina?");
      d.accept();
    });
    await cartao.getByRole("button", { name: /Excluir/ }).click();
    await expect(toast(page)).toContainText("Metformina removido da gaveta.");
    await expect(cartao).toHaveCount(0);
    await expect(page.getByText("Nenhum medicamento cadastrado ainda.")).toBeVisible();
  });
});
