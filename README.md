# Care Sync - Sistema de Controle e Monitoramento de Medicação

> Aplicação web/mobile (PWA) integrada a um dispensador inteligente (ESP32) para gerenciar horários, liberar doses, confirmar a retirada e controlar o prazo de armazenamento dos medicamentos.

---

### Sobre o projeto

Projeto desenvolvido de forma integrada para as disciplinas de **Engenharia de Software** e **Banco de Dados II** no **IFRJ - Campus Niterói**. O sistema conecta uma interface web/mobile a um dispensador físico, englobando a arquitetura da solução, a modelagem e a integridade dos dados (relacional e NoSQL) e a comunicação entre o aplicativo e o hardware.

---

### Objetivo da solução

Acidentes e limitações decorrentes da idade elevam o risco de esquecimento, duplicação ou uso indevido de medicamentos. O **Care Sync** facilita a rotina de quem administra medicações diárias (em casa, em asilos ou em hospitais), dando mais segurança e autonomia ao paciente e tranquilidade ao cuidador.

Os remédios ficam em gavetas individuais, fora da embalagem original, e o sistema controla o tempo de permanência de cada um no dispensador (limite de **7 dias**). O aplicativo agenda as doses, manda o ESP32 abrir a gaveta no horário certo, confirma a retirada pelo sensor de presença (IR) e avisa o cuidador quando uma dose não é retirada.

---

### Arquitetura

```mermaid
flowchart LR
    APP["📱 App<br/>React (PWA)"] -- HTTPS --> API["⚙️ API<br/>FastAPI"]
    API -- SQL --> PG[("PostgreSQL<br/>Supabase")]
    PG -. sincroniza .-> MONGO[("MongoDB<br/>Atlas")]
    API <-- MQTT --> BROKER{{"Broker<br/>EMQX"}}
    BROKER <-- MQTT --> ESP["💊 ESP32<br/>dispensador"]
```

- O **app** fala só com a **API**, que concentra as regras (doses, prazo de 7 dias, alertas).
- O **ESP32** não acessa o banco: troca mensagens com a API pelo broker MQTT e é identificado pelo seu MAC.
- O **PostgreSQL** é a base principal; o **MongoDB** guarda uma cópia em documentos (prontuário, histórico e telemetria).

---

### Telas do Site:
<table>
  <tr>
    <th align="center" width="50%">Login</th>
    <th align="center" width="50%">Seleção do dispensador</th>
  </tr>
  <tr>
    <td align="center"><a href="prints/01-login.png"><img src="prints/01-login.png" width="420" alt="Login"></a></td>
    <td align="center"><a href="prints/02-selecao-dispensador.png"><img src="prints/02-selecao-dispensador.png" width="420" alt="Seleção do dispensador"></a></td>
  </tr>
  <tr>
    <th align="center" width="50%">Outros dispensadores</th>
    <th align="center" width="50%">Visão geral</th>
  </tr>
  <tr>
    <td align="center"><a href="prints/03-outros-dispensadores.png"><img src="prints/03-outros-dispensadores.png" width="420" alt="Outros dispensadores"></a></td>
    <td align="center"><a href="prints/04-visao-geral.png"><img src="prints/04-visao-geral.png" width="420" alt="Visão geral"></a></td>
  </tr>
  <tr>
    <th align="center" width="50%">Prescrições ativas</th>
    <th align="center" width="50%">Medicamentos</th>
  </tr>
  <tr>
    <td align="center"><a href="prints/05-visao-geral-prescricoes.png"><img src="prints/05-visao-geral-prescricoes.png" width="420" alt="Prescrições ativas"></a></td>
    <td align="center"><a href="prints/06-medicamentos.png"><img src="prints/06-medicamentos.png" width="420" alt="Medicamentos"></a></td>
  </tr>
  <tr>
    <th align="center" width="50%">Histórico</th>
    <th align="center" width="50%">Dispositivo</th>
  </tr>
  <tr>
    <td align="center"><a href="prints/07-historico.png"><img src="prints/07-historico.png" width="420" alt="Histórico"></a></td>
    <td align="center"><a href="prints/08-dispositivo.png"><img src="prints/08-dispositivo.png" width="420" alt="Dispositivo"></a></td>
  </tr>
  <tr>
    <th align="center" width="50%" colspan="2">Hardware e acessos</th>
  </tr>
  <tr>
    <td align="center" colspan="2"><a href="prints/09-dispositivo-hardware.png"><img src="prints/09-dispositivo-hardware.png" width="420" alt="Hardware e acessos"></a></td>
  </tr>
</table>

<sub>Clique em um print para ver em tamanho real.</sub>

---

### Funcionalidades

**Aplicativo (site e celular)**
- Cadastro e login de cuidadores, com o primeiro paciente criado no cadastro; tela de entrada centralizada no computador.
- Página inicial com saudação, cartão **Meu dispenser** (conectado/desconectado, último contato, paciente e estado de cada gaveta) e **Agenda do dia** com a linha do tempo das doses.
- Cadastro de medicamentos (receitas) com roda de **primeiro horário**, **frequência** (a cada 4h, 6h, 8h, 12h ou 1 vez ao dia), prévia dos horários diários e escolha automática da próxima **gaveta** livre.
- Alerta **"Hora do Remédio"** quando a dose chega (com bip e vibração no celular), com os botões "Confirmar que tomei" e "Adiar 10 minutos".
- **Histórico de doses em cards** agrupados por dia, com status Tomado, Tomado com atraso, Não tomado, Falha na liberação e Pendente, além de relatórios semanal e mensal.
- Tela do **dispositivo**: status de conexão, gavetas, reabastecimento, sensor de presença, token do ESP32 e troca de dispensador.
- Controle do prazo de **7 dias** fora da embalagem, com alerta antes de vencer.
- Alertas de atraso, prazo, dispensador offline e falha do sensor.
- Menu inferior no celular (Home, Histórico, Medicamentos, Configurações) e menu lateral no computador.
- PWA instalável, com ícone próprio na aba e na tela inicial do celular.
- Pacientes de exemplo para demonstração.

**Dispensador (ESP32, protótipo 4.0)**
- 2 gavetas acionadas por servos, sensor de presença IR, 2 botões, LEDs de espera e de notificação e buzzer.
- Abre a gaveta quando o app manda a dose, avisa com LED e buzzer e confirma a retirada pelo sensor IR.
- Comunicação por MQTT com TLS (EMQX Cloud).

---

### Tecnologias

| Parte | Tecnologias |
|---|---|
| Front-end | React 18, Vite 5, JavaScript/JSX, CSS, Material Symbols, PWA (manifest + service worker) |
| Back-end | Python 3.12, FastAPI, Uvicorn, pytest |
| Banco relacional | PostgreSQL no Supabase (tabelas, perfis, políticas RLS, procedures e regras de negócio) |
| Banco NoSQL | MongoDB (Atlas): prontuários, dispensações e telemetria, sincronizados com o PostgreSQL |
| IoT | ESP32 em C++ (Arduino), MQTT com TLS no EMQX Cloud (PubSubClient, ArduinoJson, ESP32Servo) |
| Testes | Playwright (E2E, desktop e celular) e pytest (back-end) |
| Publicação | Vercel (front), Render (API), Supabase (banco) |
| Gestão | Git, GitHub (Projects, Issues e Wiki) |

---

### Organização do repositório

| Pasta | Conteúdo |
|---|---|
| `src/app/` | Aplicação React: telas (`telas/`), alerta de remédio, agenda do dia, cadastro de receitas e cliente da API (`api.js`) |
| `public/` | Ícones, `manifest.webmanifest` e `sw.js` do PWA |
| `backend/` | API REST em FastAPI e ponte MQTT (veja [`backend/README.md`](backend/README.md)) |
| `database/` | Scripts SQL: criação das tabelas, dados, perfis, políticas de segurança, regras de negócio e migração para MAC |
| `database/nosql/` | Banco NoSQL em MongoDB: coleções, carga, CRUD, sincronização e evidências (veja [`database/nosql/README.md`](database/nosql/README.md)) |
| `firmware/care_sync_esp32/` | Firmware do ESP32 (`config.example.h` como modelo do `config.h`) |
| `tests/e2e/` | Testes E2E com Playwright (veja [`tests/e2e/README.md`](tests/e2e/README.md)) |
| `docs/` | Documentação de Engenharia de Software e de BD II (PDF) |
| `docs/testes/` | Casos de teste, relatório de execução, testes unitários e evidências |
| `models/` | Diagramas da arquitetura e do modelo de dados |

---

### Documentação

- [Wiki do projeto](https://github.com/S4naju/App-Controle-de-Medicamentos/wiki)
- [Wiki: Testes](https://github.com/S4naju/App-Controle-de-Medicamentos/wiki/Testes)
- [Wiki: Dívidas Técnicas](https://github.com/S4naju/App-Controle-de-Medicamentos/wiki/D%C3%ADvidas-T%C3%A9cnicas)
- [Testes: casos, procedimentos, relatório e evidências](docs/testes/)
- [Testes E2E com Playwright](tests/e2e/README.md)
- [Banco NoSQL (MongoDB)](database/nosql/README.md)
- [API: variáveis de ambiente e rotas](backend/README.md)

---

### Links do projeto

- **Repositório:** https://github.com/S4naju/App-Controle-de-Medicamentos
- **Wiki:** https://github.com/S4naju/App-Controle-de-Medicamentos/wiki
- **Quadro Kanban:** https://github.com/users/S4naju/projects/8/views/1

---

### Observações

Este repositório é o MVP do **Care Sync**, integrando engenharia de software, banco de dados e automação com ESP32. O desenvolvimento é colaborativo, feito pela equipe *Care Sync Team*, formada por estudantes da Graduação em Engenharia de Computação e do Curso Técnico.

---

### Integrantes da equipe (Care Sync Team)

*Graduação:*
- Ana Julia Sampaio
- Maycon Junior
- Raimundo Guilherme

*Ensino Técnico:*
- Hugo Lopes
- Michel Campos
- Murilo Ribeiro

Disciplinas: **Engenharia de Software** e **Banco de Dados II**
Instituto Federal do Rio de Janeiro – **Campus Niterói**
