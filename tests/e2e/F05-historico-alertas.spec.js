// F05 / HU05 (RF07): Como cuidador, quero consultar o histórico de doses classificado por cor e receber
// alertas de atraso, para acompanhar a adesão ao tratamento.
// Técnicas: classes de equivalência (status RETIRADA / RETIRADA_COM_ATRASO / ATRASADA / FALHA /
// PROGRAMADA) e valores-limite do período do relatório (semanal = 7 dias, mensal = 30 dias).
import { test, expect } from "./apoio/fixtures.js";

const DIA = 86_400_000;
const atras = dias => new Date(Date.now() - dias * DIA).toISOString();
const dose = (id, nome, status, dias, retirada = true) => ({
  id_dispensacao: id, nome_medicamento: nome, dosagem: "50mg", status,
  data_hora_programada: atras(dias), data_hora_liberacao: atras(dias),
  prazo_retirada: new Date(Date.now() - dias * DIA + 30 * 60_000).toISOString(),
  data_hora_retirada: retirada ? atras(dias - 0.001) : null,
});

const historico = [
  dose("h1", "Losartana", "RETIRADA", 1),
  dose("h2", "Metformina", "RETIRADA_COM_ATRASO", 2),
  dose("h3", "Sinvastatina", "ATRASADA", 3, false),
  dose("h4", "Omeprazol", "FALHA", 4, false),
  dose("h5", "Futura", "PROGRAMADA", -1, false), // dose futura: não entra no relatório
  dose("h6", "Limite6.9", "RETIRADA", 6.9), // dentro da semana (limite - 0,1 dia)
  dose("h7", "Limite7.1", "RETIRADA", 7.1), // fora da semana (limite + 0,1 dia)
  dose("h8", "Limite29.9", "RETIRADA", 29.9), // dentro do mês
  dose("h9", "Limite30.1", "RETIRADA", 30.1), // fora do mês
];

const alertas = [
  { id_alerta: "a1", tipo: "ATRASO_RETIRADA", nome_medicamento: "Sinvastatina", visualizado: false,
    mensagem: "Dose não retirada 30 minutos após a liberação.", data_hora: atras(0.01) },
  { id_alerta: "a2", tipo: "PRAZO_ARMAZENAMENTO", nome_medicamento: "Losartana", visualizado: true,
    mensagem: "Já lido.", data_hora: atras(1) },
];

test.use({ cenario: { historico, alertas } });

const abrirHistorico = page => page.locator(".cs-nav-menu").getByRole("button", { name: /Histórico/ }).click();

test.describe("F05 - Histórico de doses e alertas", () => {
  test("CT27 - cada status aparece com a cor e o texto da legenda; dose futura fica de fora", async ({ painel: page }) => {
    await abrirHistorico(page);
    await expect(page.getByRole("heading", { name: "Histórico de doses" })).toBeVisible();

    const linha = nome => page.locator(".cs-history-row-card", { hasText: nome });
    await expect(linha("Losartana")).toHaveClass(/border-green/);
    await expect(linha("Losartana")).toContainText("Tomou no horário");
    await expect(linha("Metformina")).toHaveClass(/border-yellow/);
    await expect(linha("Metformina")).toContainText("Passou do horário e tomou");
    await expect(linha("Sinvastatina")).toHaveClass(/border-red/);
    await expect(linha("Sinvastatina")).toContainText("Retirada: Não registrada");
    await expect(linha("Omeprazol")).toContainText("Falha na liberação");
    await expect(linha("Futura")).toHaveCount(0);

    await expect(page.locator(".cs-legend-item.green")).toContainText("Tomou no horário (2)"); // h1 + h6
    await expect(page.locator(".cs-legend-item.yellow")).toContainText("(1)");
    await expect(page.locator(".cs-legend-item.red")).toContainText("(2)");
  });

  test("CT28 - relatório semanal inclui 6,9 dias e exclui 7,1 dias", async ({ painel: page }) => {
    await abrirHistorico(page);
    await expect(page.getByRole("button", { name: "Relatório Semanal" })).toHaveClass(/active/);
    await expect(page.locator(".cs-history-row-card", { hasText: "Limite6.9" })).toBeVisible();
    await expect(page.locator(".cs-history-row-card", { hasText: "Limite7.1" })).toHaveCount(0);
    await expect(page.locator(".cs-history-row-card")).toHaveCount(5);
  });

  test("CT29 - relatório mensal inclui 29,9 dias e exclui 30,1 dias", async ({ painel: page }) => {
    await abrirHistorico(page);
    await page.getByRole("button", { name: "Relatório Mensal" }).click();
    await expect(page.locator(".cs-history-row-card", { hasText: "Limite7.1" })).toBeVisible();
    await expect(page.locator(".cs-history-row-card", { hasText: "Limite29.9" })).toBeVisible();
    await expect(page.locator(".cs-history-row-card", { hasText: "Limite30.1" })).toHaveCount(0);
    await expect(page.locator(".cs-history-row-card")).toHaveCount(7);
  });

  test("CT30 - alerta não lido aparece na Home com contador; 'Lido' remove o aviso", async ({ painel: page, api }) => {
    const badge = page.locator(".cs-nav-menu .cs-nav-badge");
    await expect(badge).toHaveText("1"); // só o alerta não visualizado conta
    const aviso = page.locator(".cs-alert-box", { hasText: "Dose atrasada: Sinvastatina" });
    await expect(aviso).toHaveClass(/red/);
    await expect(aviso).toContainText("Dose não retirada 30 minutos após a liberação.");
    await expect(page.locator(".cs-alert-box", { hasText: "Já lido." })).toHaveCount(0);

    await aviso.getByRole("button", { name: /Lido/ }).click();

    await expect(aviso).toHaveCount(0);
    await expect(badge).toHaveCount(0);
    expect(api.requisicoes.some(r => r.metodo === "POST" && r.caminho === "/alertas/a1/visto")).toBe(true);
  });

  test("CT31 - dose atrasada e ainda não retirada aparece em 'Avisos importantes'", async ({ painel: page }) => {
    await expect(page.locator(".cs-alert-box.red", { hasText: "Sinvastatina: dose atrasada, ainda não retirada" })).toBeVisible();
  });
});
