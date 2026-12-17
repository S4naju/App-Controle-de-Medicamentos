// F04 / HU04 (RN do projeto): Como cuidador, quero ver há quanto tempo cada remédio está fora do blister
// e ser avisado antes de passar de 7 dias, para trocar a gaveta a tempo.
// Regra (backend/app/regras.py): restante = 7 dias - tempo no dispensador
//   restante > 1 dia  -> OK (verde, "PROTEGIDO")
//   0 < restante <= 1 -> ATENÇÃO (amarelo)
//   restante <= 0     -> VENCIDO (vermelho, "PRAZO VENCIDO: TROCAR")
// Técnicas: classes de equivalência (OK / ATENÇÃO / VENCIDO) e valores-limite em torno de 6 e 7 dias.
import { test, expect, toast } from "./apoio/fixtures.js";

const casos = [
  // [CT, dias no dispensador, rótulo esperado, cor]
  ["CT24a", 0, "PROTEGIDO (7 dia(s) restantes)", "green"],
  ["CT24b", 5.9, "PROTEGIDO (2 dia(s) restantes)", "green"],
  ["CT24c", 6.1, "ATENÇÃO (menos de 1 dia)", "amber"],
  ["CT24d", 6.9, "ATENÇÃO (menos de 1 dia)", "amber"],
  ["CT24e", 7.1, "PRAZO VENCIDO: TROCAR", "danger"],
];

test.describe("F04 - Controle do prazo de 7 dias no dispensador", () => {
  for (const [ct, dias, rotulo, cor] of casos) {
    test.describe(() => {
      test.use({ cenario: { medicamentos: [{ nome: "Losartana", gaveta: 1, diasNoDispensador: dias }] } });

      test(`${ct} - ${dias} dias no dispensador mostra "${rotulo}"`, async ({ painel: page }) => {
        const cartao = page.locator(".cs-presc-card", { hasText: "Losartana" });
        const selo = cartao.locator(".cs-timer-footer .cs-status-pill");
        await expect(selo).toHaveText(rotulo);
        await expect(selo).toHaveClass(new RegExp(cor));
        await expect(cartao.locator(".cs-timer-labels")).toContainText(`${dias.toFixed(1)} / 7 dias`);
        // Cartão ganha borda de aviso fora da situação OK.
        if (cor === "green") await expect(cartao).not.toHaveClass(/warning-border/);
        else await expect(cartao).toHaveClass(/warning-border/);
        // KPI "Alertas de armazenamento" conta só o que não está OK.
        await expect(page.locator(".cs-kpi-card", { hasText: "Alertas de armazenamento" }).locator("h2"))
          .toHaveText(cor === "green" ? "0" : "1");
      });
    });
  }

  test.describe(() => {
    test.use({ cenario: { medicamentos: [{ nome: "Losartana", gaveta: 1, diasNoDispensador: 7.5, quantidade: 3 }] } });

    test("CT25 - repor gaveta vencida reinicia o prazo de 7 dias", async ({ painel: page, api }) => {
      const cartao = page.locator(".cs-presc-card", { hasText: "Losartana" });
      await expect(cartao).toContainText("PRAZO VENCIDO: TROCAR");

      page.once("dialog", d => {
        expect(d.message()).toContain("Quantos comprimidos de Losartana");
        d.accept("20");
      });
      await cartao.getByRole("button", { name: /Repor gaveta/ }).click();

      await expect(toast(page)).toContainText("Gaveta reposta: prazo de 7 dias de Losartana reiniciado.");
      await expect(cartao.locator(".cs-timer-footer .cs-status-pill")).toHaveText("PROTEGIDO (7 dia(s) restantes)");
      await expect(cartao).toContainText("Estoque na gaveta: 20/20 comprimidos");
      expect(api.requisicoes.find(r => r.caminho === "/abastecimentos").corpo).toEqual({
        id_medicamento: expect.any(String), id_compartimento: "dev-1-g1", quantidade: 20,
      });
    });

    test("CT26 - repor com quantidade 0 (inválida) não chama a API", async ({ painel: page, api }) => {
      const cartao = page.locator(".cs-presc-card", { hasText: "Losartana" });
      page.once("dialog", d => d.accept("0"));
      await cartao.getByRole("button", { name: /Repor gaveta/ }).click();
      await page.waitForTimeout(300);

      expect(api.requisicoes.filter(r => r.caminho === "/abastecimentos")).toHaveLength(0);
      await expect(cartao).toContainText("PRAZO VENCIDO: TROCAR");
    });
  });
});
