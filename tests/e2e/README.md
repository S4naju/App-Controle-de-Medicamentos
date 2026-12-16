# Testes E2E (Playwright)

Testes de sistema do Care Sync. A especificação (casos, técnicas, procedimentos e matriz de rastreabilidade)
está em [docs/testes/casos-de-teste.md](../../docs/testes/casos-de-teste.md) e o resultado da última execução em
[docs/testes/relatorio-execucao.md](../../docs/testes/relatorio-execucao.md).

| Arquivo | Conteúdo |
|---|---|
| `F01-autenticacao.spec.js` | S01: cadastro e login de usuário |
| `F02-cadastro-dispensador.spec.js` | S02: cadastro de dispensador e paciente |
| `F03-prescricoes.spec.js` | S03: cadastro, edição e exclusão de prescrições |
| `F04-prazo-7-dias.spec.js` | S04: controle do prazo de 7 dias e reposição |
| `F05-historico-alertas.spec.js` | S05: histórico de doses e alertas |
| `apoio/api-falsa.js` | API simulada do backend (mesmo contrato e mesmas validações) |
| `apoio/fixtures.js` | Fixtures `api` (liga a API simulada) e `painel` (abre o app já logado) |
| `gerar-relatorio.mjs` | Gera o relatório em Markdown e copia as evidências |

```bash
npm install
npx playwright install chromium
npm run test:e2e
npm run test:e2e:relatorio
```
