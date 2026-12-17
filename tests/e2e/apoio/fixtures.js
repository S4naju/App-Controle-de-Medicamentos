// Fixtures compartilhadas pelos testes E2E.
import { test as base, expect } from "@playwright/test";
import { USUARIO_PADRAO, criarEstado, ligarApiFalsa } from "./api-falsa.js";

export const test = base.extend({
  // Cenário (estado inicial da API falsa). Cada arquivo/teste pode trocar com test.use({ cenario }).
  cenario: [{}, { option: true }],

  api: async ({ page, cenario }, use) => {
    await use(await ligarApiFalsa(page, criarEstado(cenario)));
  },

  // Página já logada e com o dispensador escolhido: abre direto o painel do paciente.
  painel: async ({ page, api }, use) => {
    await page.addInitScript(() => {
      localStorage.setItem("caresync.sessao", JSON.stringify({ access_token: "token-usr-1", refresh_token: "refresh" }));
      localStorage.setItem("caresync.dispositivo", "dev-1");
    });
    api.estado.logado = api.estado.usuarios[0];
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
    await use(page);
  },
});

export { expect, USUARIO_PADRAO };

// Toast de sucesso/erro exibido pelo app.
export const toast = page => page.locator(".cs-toast");
export const toastDeErro = page => page.locator(".cs-toast.erro");

// Confere a validação nativa do HTML5 (o navegador bloqueia o envio do formulário).
export async function mensagemDeValidacao(campo) {
  return campo.evaluate(el => el.validationMessage);
}
