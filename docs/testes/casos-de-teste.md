# Testes de sistema (E2E) do Care Sync

Planejamento, especificação, procedimentos e rastreabilidade dos testes End-to-End feitos com o Playwright.
Resultado da última execução: [relatorio-execucao.md](relatorio-execucao.md).

## 1. Plano de teste (resumo)

| Item | Descrição |
|---|---|
| Objetivo | Verificar, pela interface web/PWA, o comportamento de 5 funcionalidades do Care Sync, aplicando classes de equivalência e análise de valores-limite, e registrar as falhas encontradas. |
| Nível / tipo | Teste de sistema, caixa-preta, funcional, automatizado (E2E). Complemento: testes unitários de valores-limite no backend (pytest). |
| Ferramenta | Playwright Test 1.63 (JavaScript), navegador Chromium. |
| Ambientes | `desktop-chromium` (Desktop Chrome 1280×720) e `celular-chromium` (Pixel 7). Cada caso roda nos dois. |
| Aplicação testada | Front-end React (Vite) rodando localmente em `http://localhost:5173`, iniciado automaticamente pelo Playwright. |
| Dados de teste | API simulada em memória (`tests/e2e/apoio/api-falsa.js`), recriada do zero a cada teste. |
| Critério de aprovação | Todas as verificações (`expect`) do caso passam nos dois ambientes. |
| Fora do escopo | Hardware ESP32 (buzzer, servo, sensores), MQTT, políticas RLS do Supabase e envio por WhatsApp. |

### Por que a API é simulada

O backend real (FastAPI) depende do Supabase Auth e do Postgres com RLS na nuvem. Rodar os testes contra ele exigiria
credenciais, internet e criaria dados reais a cada execução, e os resultados mudariam de um dia para o outro.
Por isso o Playwright intercepta as chamadas do front para `http://localhost:8000` e responde com uma API falsa que segue
o mesmo contrato do backend: mesmas rotas e formatos de resposta, mesmos limites de validação do Pydantic
(`backend/app/schemas`) e a mesma regra dos 7 dias (`backend/app/regras.py`). Os limites do backend são conferidos
separadamente nos testes unitários (`backend/tests/test_valores_limite.py`), que rodam o código real.

## 2. Funcionalidades selecionadas e suítes

| Suíte | Funcionalidade | História / requisito (doc. de Eng. de Software) | Script |
|---|---|---|---|
| S01 | F01 - Cadastro e login de usuário | HU01 (RNF10, RNF11) | `tests/e2e/F01-autenticacao.spec.js` |
| S02 | F02 - Cadastro de dispensador e paciente | HU07, HU03 (RF05: senha de vínculo) | `tests/e2e/F02-cadastro-dispensador.spec.js` |
| S03 | F03 - Cadastro, edição e exclusão de prescrições | HU08 (RF01, RN01), HU02 | `tests/e2e/F03-prescricoes.spec.js` |
| S04 | F04 - Controle do prazo de 7 dias no dispensador | HU06 | `tests/e2e/F04-prazo-7-dias.spec.js` |
| S05 | F05 - Histórico de doses e alertas | HU04 (RN03), RF07 | `tests/e2e/F05-historico-alertas.spec.js` |

## 3. Classes de equivalência e valores-limite

| Campo / regra | Classes válidas | Classes inválidas | Valores-limite testados | Casos |
|---|---|---|---|---|
| Senha do cadastro (8 a 72) | 8 a 72 caracteres | menos de 8 | 7 ✗, 8 ✓ (E2E); 72 ✓, 73 ✗ (unitário) | CT04, CT05, UT |
| Nome do usuário (mín. 2) | 2 ou mais | 0 ou 1 | 1 ✗, 2 ✓ | CT05, CT06 |
| E-mail | formato nome@dominio.tld | sem @; sem ponto no domínio; já cadastrado | `ana.caresync.com` ✗, `ana@caresync` ✗, existente ✗ | CT03, CT07, CT07b |
| Credenciais do login | e-mail e senha corretos | senha errada | — | CT01, CT02 |
| Sessão | token válido | token inválido/expirado | — | CT08, CT08b |
| Gavetas do dispensador (1 a 32) | 1 a 32 | ≤ 0; ≥ 33 | 0 ✗, 1 ✓, 32 ✓, 33 ✗ | CT09 a CT12 |
| MAC do ESP32 | 12 dígitos hexadecimais, com `:`/`-` ou sem separador | menos de 12 dígitos; letra fora de A-F; já cadastrado | `a4cf123b9e02` ✓, `A4:CF:12:3B:9E` ✗, `G4:…` ✗ | CT09, CT13, CT14, CT16 |
| Senha de vínculo (mín. 6) | 6 ou mais | menos de 6 | 5 ✗, 6 ✓ | CT09, CT15 |
| Comprimidos por dose (1 a 20) | 1 a 20 | ≤ 0; ≥ 21 | 0 ✗, 1 ✓, 20 ✓, 21 ✗ | CT18a a CT18d |
| Comprimidos colocados na gaveta (1 a 1000) | 1 a 1000 | ≤ 0; ≥ 1001 | 0 ✗, 1 ✓, 1000 ✓, 1001 ✗ | CT19a a CT19d |
| Nome do medicamento | preenchido | vazio | — | CT17, CT20 |
| Gaveta escolhida | livre; "colocar depois" | ocupada | — | CT17, CT21 |
| Tempo no dispensador (limite 7 dias) | OK: falta > 1 dia; ATENÇÃO: falta ≤ 1 dia | VENCIDO: falta ≤ 0 | 0; 5,9 (OK); 6,1 e 6,9 (ATENÇÃO); 7,1 (VENCIDO). Exatos 6 d e 7 d no unitário | CT24a a CT24e, UT |
| Quantidade na reposição | ≥ 1 | 0 | 0 ✗, 20 ✓ | CT25, CT26 |
| Status da dose no histórico | RETIRADA, RETIRADA_COM_ATRASO, ATRASADA, FALHA | PROGRAMADA (futura, não entra) | — | CT27 |
| Período do relatório | semanal (7 d), mensal (30 d) | fora do período | 6,9 ✓ / 7,1 ✗ (semanal); 29,9 ✓ / 30,1 ✗ (mensal) | CT28, CT29 |

✓ = deve ser aceito, ✗ = deve ser recusado. UT = teste unitário em `backend/tests/test_valores_limite.py`.

## 4. Casos de teste

Pré-condição comum: front aberto em `http://localhost:5173` com a API simulada. Usuário cadastrado:
`ana@caresync.com` / `Senha@123` (Ana Almeida). Paciente: Maria Almeida. Dispensador `A4:CF:12:3B:9E:01` com 2 gavetas
(exceto na S02, que começa sem dispensador). Resultados obtidos e evidências: [relatorio-execucao.md](relatorio-execucao.md).

### S01 - Cadastro e login de usuário (HU01)

| ID | Técnica | Entrada | Resultado esperado | Status |
|---|---|---|---|---|
| CT01 | CE válida | Login `ana@caresync.com` / `Senha@123` | Abre "Selecione o dispensador para acessar", mostra "Olá, Ana Almeida" e o aviso "Bem-vindo(a)!"; sessão salva | Aprovado |
| CT02 | CE inválida | Login com senha `SenhaErrada1` | Aviso "E-mail ou senha invalidos."; continua no login; sessão não salva | Aprovado |
| CT03 | CE inválida | Login com e-mail `ana.caresync.com` | Navegador bloqueia o envio; nenhuma chamada a `/auth/login` | Aprovado |
| CT04 | VL (mín − 1) | Cadastro com senha `1234567` (7) | Campo inválido (`tooShort`); nenhuma chamada a `/auth/register` | Aprovado |
| CT05 | VL (mín) | Cadastro nome `Lu` (2), senha `12345678` (8) | Conta criada; abre a escolha de dispensador com "Olá, Lu" | Aprovado |
| CT06 | VL (mín − 1) | Cadastro com nome `L` (1) | Campo inválido; nenhuma chamada à API | Aprovado |
| CT07 | CE inválida | Cadastro com e-mail já existente | Aviso "Este e-mail ja esta cadastrado"; continua na tela | Aprovado |
| CT07b | CE inválida | Cadastro com e-mail `ana@caresync` | Mensagem clara em português (ex.: "E-mail inválido") | **Reprovado (DEF-02)** |
| CT08 | Fluxo | Login e depois "Sair da conta" | Volta ao login; sessão apagada | Aprovado |
| CT08b | CE inválida | Abrir o app com sessão expirada/adulterada | API recusa (401), app tenta renovar, apaga a sessão e volta ao login sem mostrar dados | Aprovado |

### S02 - Cadastro de dispensador (HU07, HU03)

| ID | Técnica | Entrada | Resultado esperado | Status |
|---|---|---|---|---|
| CT09 | VL (mín) + CE | Paciente novo "José Pereira", MAC `a4cf123b9e02`, 1 gaveta, senha `abc123` | "Dispensador cadastrado!", MAC normalizado `A4:CF:12:3B:9E:02`, token exibido; painel abre com José Pereira | Aprovado |
| CT10 | VL (máx) | 32 gavetas | Cadastro aceito com 32 gavetas | Aprovado |
| CT11 | VL (mín − 1) | 0 gavetas | Campo inválido (`rangeUnderflow`); nenhuma chamada | Aprovado |
| CT12 | VL (máx + 1) | 33 gavetas | Campo inválido (`rangeOverflow`); nenhuma chamada | Aprovado |
| CT13 | CE inválida | MAC `A4:CF:12:3B:9E` (10 dígitos) | Campo inválido (`patternMismatch`) | Aprovado |
| CT14 | CE inválida | MAC `G4:CF:12:3B:9E:01` | Campo inválido (`patternMismatch`) | Aprovado |
| CT15 | VL (mín − 1) | Senha de vínculo `abc12` (5) | Campo inválido; nenhuma chamada | Aprovado |
| CT16 | CE inválida | MAC já cadastrado (em minúsculas) | Aviso "Este MAC ja esta cadastrado"; formulário continua aberto | Aprovado |
| CT16b | CE inválida | Paciente novo + MAC já cadastrado, tentando 2 vezes | Nenhum paciente extra criado | **Reprovado (DEF-01)** |

### S03 - Prescrições (HU08, HU02, RF01)

| ID | Técnica | Entrada | Resultado esperado | Status |
|---|---|---|---|---|
| CT17 | CE válida | Losartana 50mg, 2 por dose, 12 em 12 h, 14 comprimidos, gaveta sugerida | Gaveta #1 já sugerida; aviso "Losartana cadastrado na Gaveta #1!"; tabela mostra `#1`, `50mg (2 comp.)`, `de 12 em 12 h` | Aprovado |
| CT18a/b/c/d | VL | Comprimidos por dose 0 / 1 / 20 / 21 | 1 e 20 aceitos; 0 e 21 bloqueados sem chamar a API | Aprovado |
| CT19a/b/c/d | VL | Comprimidos na gaveta 0 / 1 / 1000 / 1001 | 1 e 1000 aceitos; 0 e 1001 bloqueados | Aprovado |
| CT20 | CE inválida | Nome do medicamento vazio | Campo obrigatório; nenhuma chamada | Aprovado |
| CT21 | CE | Gaveta #2 ocupada; escolher "Colocar na gaveta depois" | Opção "Gaveta #2 (ocupada: Metformina)" desabilitada; medicamento criado sem gaveta ("AINDA NÃO ESTÁ EM UMA GAVETA") | Aprovado |
| CT22 | Fluxo | Editar Metformina: 2 por dose, 1 vez ao dia | Aviso "Prescrição atualizada com sucesso!"; cartão mostra "2 comprimido(s) • 1 vez ao dia" | Aprovado |
| CT23 | Fluxo | Excluir: cancelar e depois confirmar | Cancelar não chama a API; confirmar remove o cartão e mostra "Metformina removido da gaveta." | Aprovado |

### S04 - Prazo de 7 dias (HU06)

| ID | Técnica | Dias no dispensador | Resultado esperado | Status |
|---|---|---|---|---|
| CT24a | CE OK | 0 | "PROTEGIDO (7 dia(s) restantes)", verde, KPI de alertas = 0 | Aprovado |
| CT24b | VL (OK) | 5,9 | "PROTEGIDO (2 dia(s) restantes)", verde | Aprovado |
| CT24c | VL (ATENÇÃO) | 6,1 | "ATENÇÃO (menos de 1 dia)", amarelo, borda de aviso, KPI = 1 | Aprovado |
| CT24d | VL (ATENÇÃO) | 6,9 | "ATENÇÃO (menos de 1 dia)" | Aprovado |
| CT24e | VL (VENCIDO) | 7,1 | "PRAZO VENCIDO: TROCAR", vermelho, KPI = 1 | Aprovado |
| CT25 | Fluxo | Repor gaveta vencida com 20 comprimidos | Aviso "prazo de 7 dias de Losartana reiniciado"; volta a "PROTEGIDO (7 dia(s) restantes)"; estoque 20/20 | Aprovado |
| CT26 | CE inválida | Repor com quantidade 0 | Nenhuma chamada a `/abastecimentos`; continua vencido | Aprovado |

### S05 - Histórico e alertas (HU04, RF07)

| ID | Técnica | Entrada | Resultado esperado | Status |
|---|---|---|---|---|
| CT27 | CE (status) | Doses RETIRADA, RETIRADA_COM_ATRASO, ATRASADA, FALHA e uma PROGRAMADA futura | Cada uma com a cor e o texto da legenda; a futura não aparece; contadores verde 2, amarelo 1, vermelho 2 | Aprovado |
| CT28 | VL (semanal) | Doses com 6,9 e 7,1 dias | Semanal mostra 6,9 e esconde 7,1 (5 registros) | Aprovado |
| CT29 | VL (mensal) | Doses com 29,9 e 30,1 dias | Mensal mostra 7,1 e 29,9, esconde 30,1 (7 registros) | Aprovado |
| CT30 | Fluxo | Alerta de atraso não lido e um já lido | Contador do menu = 1; aviso vermelho "Dose atrasada: Sinvastatina"; ao clicar "Lido" o aviso e o contador somem | Aprovado |
| CT31 | CE | Dose ATRASADA ainda não retirada | Aparece em "Avisos importantes" como "dose atrasada, ainda não retirada" | Aprovado |

## 5. Procedimentos de teste

Procedimento geral (vale para todos os casos, executado pelo próprio script):

1. O Playwright sobe o front (`npx vite --port 5173`).
2. Antes de abrir a página, liga a API simulada com o cenário do caso (fixture `api` em `tests/e2e/apoio/fixtures.js`).
3. Nos casos que começam logados (S03 a S05), grava a sessão e o dispensador escolhido no `localStorage` (fixture `painel`).
4. Executa as ações do caso como um usuário (preencher, clicar, aceitar/cancelar diálogos).
5. Confere a tela (textos, cores, contadores), a validação nativa dos campos (`validity`) e as chamadas feitas à API.
6. Tira a captura de tela da página inteira ao final (evidência) e grava o trace se o caso falhar.

Procedimentos específicos:

| Proc. | Casos | Passos |
|---|---|---|
| PT01 Login | CT01 a CT03, CT08 | Abrir `/` → preencher "Digite seu e-mail" e "Digite sua senha" no cartão "Login de Usuário" → "Confirmar" → conferir tela, aviso e `localStorage`. |
| PT02 Cadastro de usuário | CT04 a CT07b | Abrir `/` → preencher Nome, E-mail, Senha no cartão "Cadastro de Usuário" → "Confirmar" → conferir validação ou resultado. |
| PT03 Cadastro de dispensador | CT09 a CT16b | Logado e sem dispensador → "Cadastrar novo dispensador" → (opcional) "+ Novo paciente" e nome → MAC, gavetas, senha de vínculo → "Cadastrar dispensador". |
| PT04 Nova prescrição | CT17 a CT21 | No painel → "Cadastrar Medicamento" → gaveta, nome, dosagem, comprimidos por dose, intervalo, comprimidos na gaveta → "Salvar Prescrição". |
| PT05 Editar/excluir | CT22, CT23 | No cartão do medicamento → "Editar" (alterar e salvar) ou "Excluir" (cancelar/confirmar o diálogo). |
| PT06 Prazo e reposição | CT24 a CT26 | Cenário com medicamento abastecido há N dias → conferir o selo do cartão e o KPI → "Repor gaveta" e responder o diálogo com a quantidade. |
| PT07 Histórico e alertas | CT27 a CT31 | Cenário com doses e alertas → menu "Histórico" → alternar Semanal/Mensal; na Home, clicar "Lido" no alerta. |

## 6. Defeitos encontrados

| ID | Severidade | Caso | Descrição | Passos para reproduzir | Sugestão de correção |
|---|---|---|---|---|---|
| DEF-01 | Média | CT16b | Paciente "órfão": no cadastro de dispensador com "+ Novo paciente", o app cria o paciente antes do dispensador. Se o dispensador falhar (ex.: MAC já cadastrado), o paciente fica criado sem dispensador, e cada nova tentativa cria outro paciente igual. | Escolher "+ Novo paciente", informar um MAC já cadastrado e clicar "Cadastrar dispensador" duas vezes. Resultado: 2 pacientes novos sem dispensador. | Guardar o `id_paciente` criado no formulário para reaproveitar na nova tentativa, ou criar paciente e dispensador numa única rota/transação no backend. Arquivo: `src/app/telas/EscolhaDispensador.jsx` (função `enviar`). |
| DEF-02 | Baixa | CT07b | O campo `type="email"` do navegador aceita `ana@caresync` (sem ponto), mas a API recusa (422) e o app mostra a mensagem técnica do Pydantic em inglês: "email: value is not a valid email address". | Cadastrar com o e-mail `ana@caresync`. | Tratar `RequestValidationError` no backend (`backend/app/main.py`) devolvendo mensagens em português, ou validar o formato também no front (`pattern`). |

Os dois casos estão no código com `test.fail()`: eles descrevem o comportamento correto e aparecem como "falha esperada"
até a correção. Quando o defeito for corrigido, o Playwright avisa que o teste passou, e basta remover o `test.fail()`.

Observação (não é defeito, mas vale registrar): na S04, o cartão usa a mesma borda laranja para ATENÇÃO e VENCIDO;
só o selo diferencia as duas situações.

## 7. Matriz de rastreabilidade

| HU / requisito | Critério de aceitação | Casos | Procedimento | Script | Resultado |
|---|---|---|---|---|---|
| HU01 | Acesso válido | CT01, CT05 | PT01, PT02 | F01-autenticacao.spec.js | Aprovado |
| HU01 | Credenciais inválidas | CT02, CT03, CT04, CT06, CT07, CT07b | PT01, PT02 | F01-autenticacao.spec.js | Aprovado, exceto CT07b (DEF-02) |
| HU01 | Acesso não autenticado | CT08, CT08b | PT01 | F01-autenticacao.spec.js | Aprovado |
| HU07 | Cadastro válido de paciente | CT09 | PT03 | F02-cadastro-dispensador.spec.js | Aprovado |
| HU07 / HU03 (RF05) | Dados do dispensador e senha de vínculo | CT10 a CT16, CT16b | PT03 | F02-cadastro-dispensador.spec.js | Aprovado, exceto CT16b (DEF-01) |
| HU08 (RF01) | Cadastro válido de receita | CT17, CT18b, CT18c, CT19b, CT19c | PT04 | F03-prescricoes.spec.js | Aprovado |
| HU08 (RN01) | Dose e quantidade definidas e dentro dos limites | CT18a, CT18d, CT19a, CT19d, CT20 | PT04 | F03-prescricoes.spec.js | Aprovado |
| HU08 (RF01) | Edição e exclusão | CT22, CT23 | PT05 | F03-prescricoes.spec.js | Aprovado |
| HU02 | Compartimento ocupado / associação válida | CT17, CT21 | PT04 | F03-prescricoes.spec.js | Aprovado |
| HU06 | Limite atingido gera alerta | CT24a a CT24e | PT06 | F04-prazo-7-dias.spec.js | Aprovado |
| HU06 | Novo abastecimento atualiza o ativo | CT25, CT26 | PT06 | F04-prazo-7-dias.spec.js | Aprovado |
| HU04 (RN03) | Consulta do histórico | CT27, CT28, CT29 | PT07 | F05-historico-alertas.spec.js | Aprovado |
| RF07 | Alerta crítico de atraso | CT30, CT31 | PT07 | F05-historico-alertas.spec.js | Aprovado |
| HU06, HU08, RN | Limites exatos no backend | UT (29 casos) | — | backend/tests/test_valores_limite.py | Aprovado |

## 8. Testes unitários (opcional)

`backend/tests/test_valores_limite.py` (pytest) testa no código real do backend os limites exatos que a interface não
alcança com precisão: prazo de 7 dias no segundo exato (falta 1 dia + 1 s → OK; 1 dia → ATENÇÃO; 0 → VENCIDO),
dispensador offline após 5 min, senha 7/8/72/73, comprimidos por dose 0/1/20/21, intervalo 0/1/10080/10081 min,
quantidade abastecida 0/1/1000/1001, gavetas 0/1/32/33 e senha de vínculo 5/6. Junto com os testes que já existiam,
são 73 testes unitários, todos aprovados.

## 9. Como executar

```bash
npm install
npx playwright install chromium   # só na primeira vez
npm run test:e2e                  # roda os testes (desktop e celular)
npm run test:e2e:relatorio        # atualiza docs/testes/relatorio-execucao.md e as evidências
npx playwright show-report tests/e2e/relatorio-html   # abre o relatório HTML

cd backend && pytest              # testes unitários
```

Para ver o navegador durante os testes: `npm run test:e2e -- --headed`. Para gravar um teste novo clicando na tela:
`npx playwright codegen http://localhost:5173` (com o front rodando).
