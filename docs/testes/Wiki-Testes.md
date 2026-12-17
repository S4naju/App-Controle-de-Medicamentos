# Testes

Atividade de testes de sistema (End-to-End) com o **Playwright**, aplicando classes de equivalência e análise de valores-limite.
Os artefatos estão no repositório; esta página resume e aponta para cada um.

> Artefatos entregues no [PR #45](https://github.com/S4naju/App-Controle-de-Medicamentos/pull/45). Os links abaixo apontam para a branch `main` e funcionam depois do merge.

## Resumo da última execução

| Item | Valor |
|---|---|
| Ferramenta | Playwright 1.63 (Chromium) |
| Ambientes | Desktop (1280×720) e celular (Pixel 7) |
| Casos de teste automatizados | 43 (88 execuções nos dois ambientes) |
| Aprovadas | 84 |
| Reprovadas por defeito do sistema | 4 (2 defeitos: DEF-01 e DEF-02) |
| Testes unitários (backend, pytest) | 73 aprovados (29 novos de valores-limite) |

## Funcionalidades e suítes

| Suíte | Funcionalidade | HU / requisito | Script |
|---|---|---|---|
| S01 | Cadastro e login de usuário | HU01 | [F01-autenticacao.spec.js](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/tests/e2e/F01-autenticacao.spec.js) |
| S02 | Cadastro de dispensador e paciente | HU07, HU03 (RF05) | [F02-cadastro-dispensador.spec.js](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/tests/e2e/F02-cadastro-dispensador.spec.js) |
| S03 | Cadastro, edição e exclusão de prescrições | HU08 (RF01, RN01), HU02 | [F03-prescricoes.spec.js](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/tests/e2e/F03-prescricoes.spec.js) |
| S04 | Controle do prazo de 7 dias | HU06 | [F04-prazo-7-dias.spec.js](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/tests/e2e/F04-prazo-7-dias.spec.js) |
| S05 | Histórico de doses e alertas | HU04 (RN03), RF07 | [F05-historico-alertas.spec.js](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/tests/e2e/F05-historico-alertas.spec.js) |

## Artefatos

| Artefato | Link |
|---|---|
| Plano, casos de teste, classes de equivalência e valores-limite | [casos-de-teste.md](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/docs/testes/casos-de-teste.md) |
| Suítes de teste | [casos-de-teste.md, seção 2](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/docs/testes/casos-de-teste.md#2-funcionalidades-selecionadas-e-suítes) |
| Procedimentos de teste | [casos-de-teste.md, seção 5](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/docs/testes/casos-de-teste.md#5-procedimentos-de-teste) |
| Testes automatizados (Playwright) | [tests/e2e/](https://github.com/S4naju/App-Controle-de-Medicamentos/tree/main/tests/e2e) |
| Relatório de execução (esperado × obtido, aprovados e reprovados) | [relatorio-execucao.md](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/docs/testes/relatorio-execucao.md) |
| Evidências (captura de tela de cada caso) | [docs/testes/evidencias/](https://github.com/S4naju/App-Controle-de-Medicamentos/tree/main/docs/testes/evidencias) |
| Defeitos encontrados | [casos-de-teste.md, seção 6](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/docs/testes/casos-de-teste.md#6-defeitos-encontrados) |
| Matriz de rastreabilidade | [casos-de-teste.md, seção 7](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/docs/testes/casos-de-teste.md#7-matriz-de-rastreabilidade) |
| Testes unitários (opcional) | [test_valores_limite.py](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/backend/tests/test_valores_limite.py) e [saída do pytest](https://github.com/S4naju/App-Controle-de-Medicamentos/blob/main/docs/testes/relatorio-unitarios.txt) |

## Defeitos encontrados

| ID | Severidade | Descrição |
|---|---|---|
| DEF-01 | Média | No cadastro de dispensador com "+ Novo paciente", se o dispensador falhar (ex.: MAC já cadastrado), o paciente fica criado sem dispensador, e cada nova tentativa cria outro paciente igual. |
| DEF-02 | Baixa | E-mail como `ana@caresync` passa no navegador, mas a API recusa e o app mostra a mensagem técnica em inglês ("value is not a valid email address"). |

## Como executar

```bash
npm install
npx playwright install chromium
npm run test:e2e                 # executa os testes
npm run test:e2e:relatorio       # atualiza o relatório e as evidências
npx playwright show-report tests/e2e/relatorio-html
cd backend && pytest             # testes unitários
```
