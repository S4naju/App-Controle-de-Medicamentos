// Gera docs/testes/relatorio-execucao.md a partir do resultado JSON do Playwright e copia
// a captura de tela final de cada caso (projeto desktop) para docs/testes/evidencias/.
// Uso: npm run test:e2e && npm run test:e2e:relatorio
import fs from "node:fs";
import path from "node:path";

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const JSON_RESULTADOS = path.join(RAIZ, "tests/e2e/resultados/resultados.json");
const DESTINO = path.join(RAIZ, "docs/testes");
const EVIDENCIAS = path.join(DESTINO, "evidencias");

const dados = JSON.parse(fs.readFileSync(JSON_RESULTADOS, "utf8"));
fs.rmSync(EVIDENCIAS, { recursive: true, force: true });
fs.mkdirSync(EVIDENCIAS, { recursive: true });

// Junta os specs de todos os níveis de describe.
const casos = new Map(); // título -> { arquivo, suite, por projeto }
function percorrer(suite, caminho = []) {
  for (const s of suite.suites || []) percorrer(s, s.title && !s.title.endsWith(".js") ? [...caminho, s.title] : caminho);
  for (const spec of suite.specs || []) {
    for (const t of spec.tests) {
      const r = t.results.at(-1);
      const chave = spec.title;
      const caso = casos.get(chave) || { titulo: spec.title, arquivo: spec.file, suite: caminho[0] || "", projetos: {} };
      const defeito = t.expectedStatus === "failed" ? (t.annotations.find(a => a.type === "fail")?.description || "defeito conhecido") : null;
      caso.projetos[t.projectName] = { status: defeito && r.status === "failed" ? "defeito" : r.status, defeito, duracao: r.duration, erro: r.error?.message, anexos: r.attachments };
      casos.set(chave, caso);
    }
  }
}
for (const s of dados.suites) percorrer(s);

const ICONE = { defeito: "🐞 Reprovado (defeito)", passed: "✅ Aprovado", failed: "❌ Reprovado", timedOut: "❌ Tempo esgotado", skipped: "⏭️ Não executado", interrupted: "⚠️ Interrompido" };
const st = p => (p ? ICONE[p.status] || p.status : "—");
const seg = p => (p ? `${(p.duracao / 1000).toFixed(1)} s` : "—");

const linhas = [];
let suiteAtual = null;
for (const c of casos.values()) {
  if (c.suite !== suiteAtual) {
    suiteAtual = c.suite;
    linhas.push("", `### ${suiteAtual}`, "", "| Caso | Desktop (Chromium) | Celular (Pixel 7) | Evidência |", "|---|---|---|---|");
  }
  const id = c.titulo.split(" - ")[0];
  const shot = c.projetos["desktop-chromium"]?.anexos?.find(a => a.name === "screenshot" && a.path);
  let evid = "—";
  if (shot && fs.existsSync(shot.path)) {
    fs.copyFileSync(shot.path, path.join(EVIDENCIAS, `${id}.png`));
    evid = `[${id}.png](evidencias/${id}.png)`;
  }
  const d = c.projetos["desktop-chromium"], m = c.projetos["celular-chromium"];
  linhas.push(`| ${c.titulo} | ${st(d)} (${seg(d)}) | ${st(m)} (${seg(m)}) | ${evid} |`);
}

const todos = [...casos.values()].flatMap(c => Object.values(c.projetos));
const semCor = t => (t || "").replace(/\u001b\[[0-9;]*m/g, "");
const aprovados = todos.filter(p => p.status === "passed").length;
const comDefeito = todos.filter(p => p.status === "defeito").length;
const defeitos = [...casos.values()].filter(c => c.projetos["desktop-chromium"]?.defeito).map(c => {
  const p = c.projetos["desktop-chromium"];
  return `- **${c.titulo}**: ${p.defeito}.\n  Resultado obtido: \`${semCor(p.erro).split("\n").filter(Boolean).slice(0, 4).join(" ").replace(/\s+/g, " ")}\``;
});
const falhas = [...casos.values()].flatMap(c =>
  Object.entries(c.projetos).filter(([, p]) => !["passed", "defeito"].includes(p.status)).map(([proj, p]) => `- **${c.titulo}** (${proj}): ${semCor(p.erro).split("\n")[0]}`));

const inicio = new Date(dados.stats.startTime);
const md = `# Relatório de execução dos testes E2E

> Gerado automaticamente por \`tests/e2e/gerar-relatorio.mjs\` a partir do resultado do Playwright.

| Item | Valor |
|---|---|
| Data da execução | ${inicio.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} (horário de Brasília) |
| Ferramenta | Playwright ${dados.config.version} |
| Navegadores / dispositivos | ${dados.config.projects.map(p => p.name).join(", ")} |
| Casos de teste (scripts) | ${casos.size} |
| Execuções (casos × dispositivos) | ${todos.length} |
| Aprovadas | ${aprovados} |
| Reprovadas por defeito do sistema (registrado) | ${comDefeito} |
| Reprovadas por outro motivo | ${todos.length - aprovados - comDefeito} |
| Tempo total | ${(dados.stats.duration / 1000).toFixed(1)} s |

## Resultado por caso de teste
${linhas.join("\n")}

## Defeitos encontrados

Os casos abaixo descrevem o comportamento correto e reprovam porque o sistema ainda tem o defeito.
No Playwright eles estão marcados com \`test.fail()\` ("falha esperada"), para a suíte continuar verde
até a correção. Detalhes em [casos-de-teste.md](casos-de-teste.md#defeitos-encontrados).

${defeitos.join("\n") || "Nenhum."}

## Outras falhas

${falhas.length ? falhas.join("\n") : "Nenhuma."}

## Relatório HTML do Playwright

O relatório completo (passo a passo, capturas de tela e trace de cada teste) fica em
\`tests/e2e/relatorio-html/\` depois de rodar \`npm run test:e2e\`. Para abrir: \`npx playwright show-report tests/e2e/relatorio-html\`.
`;
fs.writeFileSync(path.join(DESTINO, "relatorio-execucao.md"), md);
console.log(`Relatório: docs/testes/relatorio-execucao.md (${aprovados}/${todos.length} aprovadas)`);
