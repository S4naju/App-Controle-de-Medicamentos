// Configuração dos testes E2E (Playwright). Veja tests/e2e/README.md.
import { defineConfig, devices } from "@playwright/test";

const PORTA = 5173;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ["list"],
    ["html", { outputFolder: "tests/e2e/relatorio-html", open: "never" }],
    ["json", { outputFile: "tests/e2e/resultados/resultados.json" }],
  ],
  outputDir: "tests/e2e/resultados/artefatos",
  use: {
    baseURL: `http://localhost:${PORTA}`,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    screenshot: { mode: "on", fullPage: true },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "celular-chromium", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // Front em modo dev; a API (http://localhost:8000) é simulada dentro de cada teste.
    command: `npx vite --port ${PORTA} --strictPort`,
    url: `http://localhost:${PORTA}`,
    reuseExistingServer: !process.env.CI,
    env: { VITE_API_URL: "http://localhost:8000" },
  },
});
