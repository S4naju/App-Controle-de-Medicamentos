# Relatório de execução dos testes E2E

> Gerado automaticamente por `tests/e2e/gerar-relatorio.mjs` a partir do resultado do Playwright.

| Item | Valor |
|---|---|
| Data da execução | 16/12/2026, 17:22:54 (horário de Brasília) |
| Ferramenta | Playwright 1.63.0 |
| Navegadores / dispositivos | desktop-chromium, celular-chromium |
| Casos de teste (scripts) | 44 |
| Execuções (casos × dispositivos) | 88 |
| Aprovadas | 84 |
| Reprovadas por defeito do sistema (registrado) | 4 |
| Reprovadas por outro motivo | 0 |
| Tempo total | 53.0 s |

## Resultado por caso de teste

### F01 - Cadastro e login de usuário

| Caso | Desktop (Chromium) | Celular (Pixel 7) | Evidência |
|---|---|---|---|
| CT01 - login com credenciais válidas abre a escolha de dispensador | ✅ Aprovado (1.1 s) | ✅ Aprovado (1.2 s) | [CT01.png](evidencias/CT01.png) |
| CT02 - login com senha incorreta mostra erro e continua na tela de login | ✅ Aprovado (1.0 s) | ✅ Aprovado (0.9 s) | [CT02.png](evidencias/CT02.png) |
| CT03 - login com e-mail mal formatado é bloqueado antes de chamar a API | ✅ Aprovado (0.9 s) | ✅ Aprovado (0.9 s) | [CT03.png](evidencias/CT03.png) |
| CT04 - cadastro com senha de 7 caracteres (limite inferior - 1) é recusado | ✅ Aprovado (0.9 s) | ✅ Aprovado (1.0 s) | [CT04.png](evidencias/CT04.png) |
| CT05 - cadastro com senha de 8 caracteres e nome de 2 letras (limites mínimos) é aceito | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.0 s) | [CT05.png](evidencias/CT05.png) |
| CT06 - cadastro com nome de 1 letra (limite inferior - 1) é recusado | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.0 s) | [CT06.png](evidencias/CT06.png) |
| CT07 - cadastro com e-mail já existente mostra o erro da API | ✅ Aprovado (0.8 s) | ✅ Aprovado (1.1 s) | [CT07.png](evidencias/CT07.png) |
| CT08 - sair da conta encerra a sessão e volta ao login | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.0 s) | [CT08.png](evidencias/CT08.png) |
| CT08b - sessão inválida/expirada bloqueia os dados privados e volta ao login | ✅ Aprovado (1.2 s) | ✅ Aprovado (1.1 s) | [CT08b.png](evidencias/CT08b.png) |
| CT07b - e-mail sem domínio completo deve mostrar mensagem clara em português | 🐞 Reprovado (defeito) (2.8 s) | 🐞 Reprovado (defeito) (2.9 s) | [CT07b.png](evidencias/CT07b.png) |

### F02 - Cadastro de dispensador

| Caso | Desktop (Chromium) | Celular (Pixel 7) | Evidência |
|---|---|---|---|
| CT09 - cadastro válido (1 gaveta, senha de 6, MAC sem separador) normaliza o MAC e mostra o token | ✅ Aprovado (0.9 s) | ✅ Aprovado (0.9 s) | [CT09.png](evidencias/CT09.png) |
| CT10 - 32 gavetas (limite superior) é aceito | ✅ Aprovado (0.7 s) | ✅ Aprovado (0.7 s) | [CT10.png](evidencias/CT10.png) |
| CT11 - 0 gavetas (fora do intervalo 1 a 32) é recusado | ✅ Aprovado (0.8 s) | ✅ Aprovado (1.1 s) | [CT11.png](evidencias/CT11.png) |
| CT12 - 33 gavetas (fora do intervalo 1 a 32) é recusado | ✅ Aprovado (1.1 s) | ✅ Aprovado (1.1 s) | [CT12.png](evidencias/CT12.png) |
| CT13 - MAC inválido "A4:CF:12:3B:9E" é recusado | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.2 s) | [CT13.png](evidencias/CT13.png) |
| CT14 - MAC inválido "G4:CF:12:3B:9E:01" é recusado | ✅ Aprovado (0.9 s) | ✅ Aprovado (1.1 s) | [CT14.png](evidencias/CT14.png) |
| CT15 - senha de vínculo com 5 caracteres (limite inferior - 1) é recusada | ✅ Aprovado (1.1 s) | ✅ Aprovado (1.1 s) | [CT15.png](evidencias/CT15.png) |
| CT16 - MAC já cadastrado mostra o erro da API e mantém o formulário aberto | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.0 s) | [CT16.png](evidencias/CT16.png) |
| CT16b - falha no cadastro do dispensador não deve deixar paciente novo criado | 🐞 Reprovado (defeito) (1.2 s) | 🐞 Reprovado (defeito) (1.3 s) | [CT16b.png](evidencias/CT16b.png) |

### F03 - Cadastro, edição e exclusão de prescrições

| Caso | Desktop (Chromium) | Celular (Pixel 7) | Evidência |
|---|---|---|---|
| CT17 - cadastrar prescrição válida na primeira gaveta livre | ✅ Aprovado (1.4 s) | ✅ Aprovado (1.4 s) | [CT17.png](evidencias/CT17.png) |
| CT18a - comprimidos por dose = 0 (recusado) | ✅ Aprovado (1.4 s) | ✅ Aprovado (1.4 s) | [CT18a.png](evidencias/CT18a.png) |
| CT18b - comprimidos por dose = 1 (aceito) | ✅ Aprovado (1.2 s) | ✅ Aprovado (1.3 s) | [CT18b.png](evidencias/CT18b.png) |
| CT18c - comprimidos por dose = 20 (aceito) | ✅ Aprovado (1.4 s) | ✅ Aprovado (1.3 s) | [CT18c.png](evidencias/CT18c.png) |
| CT18d - comprimidos por dose = 21 (recusado) | ✅ Aprovado (1.2 s) | ✅ Aprovado (1.3 s) | [CT18d.png](evidencias/CT18d.png) |
| CT19a - comprimidos colocados na gaveta = 0 (recusado) | ✅ Aprovado (1.2 s) | ✅ Aprovado (1.4 s) | [CT19a.png](evidencias/CT19a.png) |
| CT19b - comprimidos colocados na gaveta = 1 (aceito) | ✅ Aprovado (1.2 s) | ✅ Aprovado (1.3 s) | [CT19b.png](evidencias/CT19b.png) |
| CT19c - comprimidos colocados na gaveta = 1000 (aceito) | ✅ Aprovado (1.1 s) | ✅ Aprovado (1.4 s) | [CT19c.png](evidencias/CT19c.png) |
| CT19d - comprimidos colocados na gaveta = 1001 (recusado) | ✅ Aprovado (1.2 s) | ✅ Aprovado (1.4 s) | [CT19d.png](evidencias/CT19d.png) |
| CT20 - nome do medicamento vazio é recusado | ✅ Aprovado (1.2 s) | ✅ Aprovado (1.4 s) | [CT20.png](evidencias/CT20.png) |
| CT21 - gaveta ocupada aparece desabilitada e 'colocar depois' cria sem gaveta | ✅ Aprovado (1.3 s) | ✅ Aprovado (1.5 s) | [CT21.png](evidencias/CT21.png) |
| CT22 - editar prescrição altera dose e intervalo | ✅ Aprovado (1.2 s) | ✅ Aprovado (1.2 s) | [CT22.png](evidencias/CT22.png) |
| CT23 - excluir prescrição pede confirmação; cancelar mantém, confirmar remove | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.0 s) | [CT23.png](evidencias/CT23.png) |

### F04 - Controle do prazo de 7 dias no dispensador

| Caso | Desktop (Chromium) | Celular (Pixel 7) | Evidência |
|---|---|---|---|
| CT24a - 0 dias no dispensador mostra "PROTEGIDO (7 dia(s) restantes)" | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.1 s) | [CT24a.png](evidencias/CT24a.png) |
| CT24b - 5.9 dias no dispensador mostra "PROTEGIDO (2 dia(s) restantes)" | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.0 s) | [CT24b.png](evidencias/CT24b.png) |
| CT24c - 6.1 dias no dispensador mostra "ATENÇÃO (menos de 1 dia)" | ✅ Aprovado (0.9 s) | ✅ Aprovado (1.0 s) | [CT24c.png](evidencias/CT24c.png) |
| CT24d - 6.9 dias no dispensador mostra "ATENÇÃO (menos de 1 dia)" | ✅ Aprovado (0.9 s) | ✅ Aprovado (1.0 s) | [CT24d.png](evidencias/CT24d.png) |
| CT24e - 7.1 dias no dispensador mostra "PRAZO VENCIDO: TROCAR" | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.0 s) | [CT24e.png](evidencias/CT24e.png) |
| CT25 - repor gaveta vencida reinicia o prazo de 7 dias | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.1 s) | [CT25.png](evidencias/CT25.png) |
| CT26 - repor com quantidade 0 (inválida) não chama a API | ✅ Aprovado (1.1 s) | ✅ Aprovado (1.3 s) | [CT26.png](evidencias/CT26.png) |

### F05 - Histórico de doses e alertas

| Caso | Desktop (Chromium) | Celular (Pixel 7) | Evidência |
|---|---|---|---|
| CT27 - cada status aparece com a cor e o texto da legenda; dose futura fica de fora | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.1 s) | [CT27.png](evidencias/CT27.png) |
| CT28 - relatório semanal inclui 6,9 dias e exclui 7,1 dias | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.1 s) | [CT28.png](evidencias/CT28.png) |
| CT29 - relatório mensal inclui 29,9 dias e exclui 30,1 dias | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.2 s) | [CT29.png](evidencias/CT29.png) |
| CT30 - alerta não lido aparece na Home com contador; 'Lido' remove o aviso | ✅ Aprovado (1.0 s) | ✅ Aprovado (1.2 s) | [CT30.png](evidencias/CT30.png) |
| CT31 - dose atrasada e ainda não retirada aparece em 'Avisos importantes' | ✅ Aprovado (0.9 s) | ✅ Aprovado (1.1 s) | [CT31.png](evidencias/CT31.png) |

## Defeitos encontrados

Os casos abaixo descrevem o comportamento correto e reprovam porque o sistema ainda tem o defeito.
No Playwright eles estão marcados com `test.fail()` ("falha esperada"), para a suíte continuar verde
até a correção. Detalhes em [casos-de-teste.md](casos-de-teste.md#defeitos-encontrados).

- **CT07b - e-mail sem domínio completo deve mostrar mensagem clara em português**: DEF-02: erro de validação da API aparece em inglês e com nome técnico do campo.
  Resultado obtido: `Error: expect(locator).toContainText(expected) failed Locator: locator('.cs-toast.erro') Expected substring: "E-mail inválido" Received string: "erroremail: value is not a valid email address"`
- **CT16b - falha no cadastro do dispensador não deve deixar paciente novo criado**: DEF-01: paciente órfão quando o cadastro do dispensador falha.
  Resultado obtido: `Error: expect(received).toHaveLength(expected) Expected length: 1 Received length: 3 Received array: [{"data_nascimento": "1948-05-10", "id_paciente": "pac-1", "nome": "Maria Almeida"}, {"data_nascimento": null, "id_paciente": "pac-n5", "nome": "Paciente Repetido"}, {"data_nascimento": null, "id_paciente": "pac-n6", "nome": "Paciente Repetido"}]`

## Outras falhas

Nenhuma.

## Relatório HTML do Playwright

O relatório completo (passo a passo, capturas de tela e trace de cada teste) fica em
`tests/e2e/relatorio-html/` depois de rodar `npm run test:e2e`. Para abrir: `npx playwright show-report tests/e2e/relatorio-html`.
