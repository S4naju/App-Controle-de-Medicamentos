/*
  Care Sync - firmware do dispensador (ESP32), prototipo 4.0 ligado ao backend por MQTT.
  Contrato dos topicos: docs/integracao-mqtt-esp32.md

  Hardware do prototipo 4.0:
    2 gavetas com servo (pinos 13 e 14), sensor de presenca IR no copo (pino 27),
    2 botoes (18 e 19), LED de espera (25), LED de notificacao (26) e buzzer (23).
    Pinos e ajustes ficam no config.h.

  Bibliotecas (Arduino IDE > Gerenciar bibliotecas):
    PubSubClient (Nick O'Leary), ArduinoJson 7 (Benoit Blanchon), ESP32Servo (Kevin Harrington)
  Placa: "ESP32 Dev Module" (pacote esp32 da Espressif).

  Comportamento:
    - Dose do app com liberar_agora -> LED de notificacao + buzzer continuo + abre a gaveta por 4 s
      + evento LIBERACAO.
    - Sensor IR: depois de ficar livre, 3 leituras seguidas com presenca = paciente pegou o remedio
      -> desliga o alerta + evento RETIRADA.
    - Botao 1 / botao 2: abre a gaveta 1 / 2 na hora e liga o alerta, como no prototipo.
      E uma abertura manual: nao gera evento no servidor (nao baixa estoque).
    - Sem internet: libera pelo horario guardado da ultima lista de doses.
    - Fila de eventos gravada na flash, reenviada ate o servidor confirmar.
*/
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <ESP32Servo.h>
#include <time.h>

#include "config.h"
#include "certificado.h"

WiFiClientSecure rede;
PubSubClient mqtt(rede);
Preferences nvs;
Servo servos[NUM_COMPARTIMENTOS];

void tratarComando(JsonObject c);  // definida mais abaixo

// MAC do ESP32 so com os 12 digitos (ex.: B8BB115B2960). E a identidade do dispensador:
// vai nos topicos MQTT e o backend reconhece o aparelho por ele. Preenchido no setup().
String macId;

// ======================================================================
// Utilidades
// ======================================================================
String topico(const char* sufixo) { return String("caresync/") + macId + "/" + sufixo; }

bool relogioOk() { return time(nullptr) > 1700000000; }  // NTP ja sincronizou

String agoraISO() {
  time_t t = time(nullptr);
  struct tm u;
  gmtime_r(&t, &u);
  char b[25];
  strftime(b, sizeof b, "%Y-%m-%dT%H:%M:%SZ", &u);
  return String(b);
}

// Converte "2026-12-14T11:00:00+00:00" ou "...Z" (com ou sem fracao) para time_t UTC.
time_t isoParaEpoch(const char* s) {
  int a, mes, d, h, mi, se;
  if (!s || strlen(s) < 19 || sscanf(s, "%d-%d-%dT%d:%d:%d", &a, &mes, &d, &h, &mi, &se) != 6) return 0;
  // dias desde 1970-01-01 (algoritmo days_from_civil)
  a -= mes <= 2;
  long era = (a >= 0 ? a : a - 399) / 400;
  unsigned yoe = (unsigned)(a - era * 400);
  unsigned doy = (153 * (mes + (mes > 2 ? -3 : 9)) + 2) / 5 + d - 1;
  unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  long dias = era * 146097 + (long)doe - 719468;
  time_t t = dias * 86400L + h * 3600L + mi * 60L + se;
  const char* fuso = strpbrk(s + 19, "+-");  // deslocamento opcional depois dos segundos
  if (fuso) {
    int fh = 0, fm = 0;
    sscanf(fuso + 1, "%d:%d", &fh, &fm);
    long off = fh * 3600L + fm * 60L;
    t += (*fuso == '+') ? -off : off;
  }
  return t;
}

// ======================================================================
// Fila de eventos (HU05 / RNF03): gravada na flash, reenviada ate o servidor responder
// ======================================================================
JsonDocument fila;  // array de eventos pendentes
uint32_t contador = 0;
unsigned long ultimoEnvioFila = 0;

void carregarFila() {
  String s = nvs.getString("fila", "[]");
  if (deserializeJson(fila, s) || !fila.is<JsonArray>()) fila.to<JsonArray>();
  contador = nvs.getUInt("contador", 0);
}

void salvarFila() {
  String s;
  serializeJson(fila, s);
  nvs.putString("fila", s);
}

bool filaTemRetirada(const char* idDispensacao) {
  for (JsonObject e : fila.as<JsonArray>())
    if (strcmp(e["tipo"] | "", "RETIRADA") == 0 && strcmp(e["id_dispensacao"] | "", idDispensacao) == 0) return true;
  return false;
}

void enviarFila() {
  JsonArray pendentes = fila.as<JsonArray>();
  if (pendentes.size() == 0 || !mqtt.connected()) return;
  JsonDocument doc;
  doc["token"] = DISP_TOKEN;
  JsonArray eventos = doc["eventos"].to<JsonArray>();
  int n = 0;
  for (JsonObject e : pendentes) {
    if (n++ >= 10) break;  // lotes pequenos cabem no buffer do MQTT
    eventos.add(e);
  }
  String s;
  serializeJson(doc, s);
  mqtt.publish(topico("eventos").c_str(), s.c_str());
  ultimoEnvioFila = millis();
}

// tipo: LIBERACAO, RETIRADA, FALHA_DISPENSACAO ou FALHA_SENSOR
void novoEvento(const char* tipo, const char* idDispensacao, const char* detalhe = nullptr) {
  contador++;
  nvs.putUInt("contador", contador);  // chave estavel mesmo depois de reiniciar
  char chave[48];
  snprintf(chave, sizeof chave, "%s-%06lu", macId.c_str(), (unsigned long)contador);
  JsonObject e = fila.as<JsonArray>().add<JsonObject>();
  e["chave_evento"] = chave;
  e["tipo"] = tipo;
  if (idDispensacao && *idDispensacao) e["id_dispensacao"] = idDispensacao;
  if (relogioOk()) e["ocorrido_em"] = agoraISO();
  if (detalhe) e["detalhe"] = detalhe;
  salvarFila();
  enviarFila();
}

// Resposta do servidor em caresync/MAC/eventos/resultado
void tratarResultadoEventos(JsonArray resultados) {
  bool mudou = false;
  for (JsonObject r : resultados) {
    const char* chave = r["chave_evento"] | "";
    const char* res = r["resultado"] | "";
    // PROCESSADO, DUPLICADO e REJEITADO saem da fila. REJEITADO nao deve ser reenviado.
    if (strcmp(res, "REJEITADO") == 0) Serial.printf("Evento %s rejeitado: %s\n", chave, (const char*)(r["motivo"] | ""));
    JsonArray arr = fila.as<JsonArray>();
    for (int i = (int)arr.size() - 1; i >= 0; i--)
      if (strcmp(arr[i]["chave_evento"] | "", chave) == 0) { arr.remove(i); mudou = true; }
  }
  if (mudou) { salvarFila(); carregarFila(); }  // regrava e recarrega para liberar memoria
}

// ======================================================================
// Botoes (com debounce), como no prototipo 4.0
// ======================================================================
struct Botao {
  byte pino;
  int estado;
  int ultimaLeitura;
  unsigned long ultimoDebounce;
};

Botao botoes[2] = {
  {BOTAO1, HIGH, HIGH, 0},
  {BOTAO2, HIGH, HIGH, 0}
};
const unsigned long tempoDebounce = 50;

// Retorna true uma unica vez quando o botao e pressionado
bool botaoPressionado(Botao &b) {
  bool pressionado = false;
  int leitura = digitalRead(b.pino);

  if (leitura != b.ultimaLeitura) {
    b.ultimoDebounce = millis();
  }

  if ((millis() - b.ultimoDebounce) > tempoDebounce && leitura != b.estado) {
    b.estado = leitura;
    pressionado = (b.estado == LOW);
  }

  b.ultimaLeitura = leitura;
  return pressionado;
}

// ======================================================================
// Gavetas (servos). Abrem e voltam sozinhas depois de TEMPO_ABERTO_MS, sem travar o loop.
// ======================================================================
bool servoAcionado[NUM_COMPARTIMENTOS] = {false};
unsigned long inicioServo[NUM_COMPARTIMENTOS] = {0};

// TODO: se tiver chave de fim de curso na gaveta, retorne false quando nao abrir.
bool abrirCompartimento(int numero) {
  if (numero < 1 || numero > NUM_COMPARTIMENTOS) return false;
  int i = numero - 1;
  servos[i].write(SERVO_ABERTO);
  servoAcionado[i] = true;
  inicioServo[i] = millis();
  Serial.printf("Gaveta %d aberta\n", numero);
  return true;
}

void fecharGavetasNoTempo() {
  for (int i = 0; i < NUM_COMPARTIMENTOS; i++) {
    if (servoAcionado[i] && (millis() - inicioServo[i] >= TEMPO_ABERTO_MS)) {
      servos[i].write(SERVO_FECHADO);
      servoAcionado[i] = false;
    }
  }
}

// ======================================================================
// Alerta (RF02): LED de notificacao + buzzer continuo ate o sensor IR ver o paciente
// ======================================================================
bool alertaAtivo = false;
bool sensorArmado = false;   // so vale presenca depois do sensor ficar livre
int contadorPresenca = 0;
unsigned long alertaDesde = 0;
bool falhaSensorAvisada = false;

void ligarAlerta(bool comSom) {
  alertaAtivo = true;
  sensorArmado = false;
  contadorPresenca = 0;
  alertaDesde = millis();
  falhaSensorAvisada = false;
  digitalWrite(LED_ESPERA, LOW);
  digitalWrite(LED, HIGH);
  if (comSom) tone(BUZINA, FREQ_BUZINA);  // continua ate detectar presenca
}

void desligarAlerta() {
  alertaAtivo = false;
  contadorPresenca = 0;
  noTone(BUZINA);
  digitalWrite(LED, LOW);
  digitalWrite(LED_ESPERA, HIGH);
}

// Comando TESTAR_ALARME do app: 6 bipes curtos piscando o LED, depois volta ao estado anterior.
void testarAlarme() {
  for (int i = 0; i < 6; i++) {
    digitalWrite(LED, HIGH); tone(BUZINA, FREQ_BUZINA); delay(200);
    digitalWrite(LED, LOW);  noTone(BUZINA);            delay(200);
  }
  if (alertaAtivo) ligarAlerta(true);
}

// ======================================================================
// Copo de coleta + sensor de presenca IR (RF03)
// ======================================================================
const int MAX_COPO = 8;
String noCopo[MAX_COPO];  // id_dispensacao liberados e ainda nao retirados
int qtdCopo = 0;

void adicionarNoCopo(const String& id) {
  for (int i = 0; i < qtdCopo; i++) if (noCopo[i] == id) return;
  if (qtdCopo < MAX_COPO) noCopo[qtdCopo++] = id;
}

void verificarRetirada() {
  static unsigned long ultimaLeitura = 0;
  if (!alertaAtivo || millis() - ultimaLeitura < 50) return;
  ultimaLeitura = millis();

  bool presenca = (digitalRead(SENSOR_IR) == IR_ATIVO);
  if (!presenca) {
    sensorArmado = true;
    contadorPresenca = 0;
    return;
  }
  if (!sensorArmado) {
    // Sensor nunca ficou livre: algo tapando ou sensor com defeito. Avisa uma vez por alerta.
    if (!falhaSensorAvisada && qtdCopo > 0 && millis() - alertaDesde > 60000UL) {
      novoEvento("FALHA_SENSOR", noCopo[0].c_str(), "Sensor IR sempre com presenca (bloqueado ou com defeito)");
      falhaSensorAvisada = true;
    }
    return;
  }
  if (++contadorPresenca < LEITURAS_PRESENCA) return;

  Serial.println("PRESENCA DETECTADA! Aguardando novo acionamento...");
  for (int i = 0; i < qtdCopo; i++) novoEvento("RETIRADA", noCopo[i].c_str());
  qtdCopo = 0;
  desligarAlerta();
}

// ======================================================================
// Liberacao das doses (RF02 / RF04)
// ======================================================================
const int MAX_LIBERADAS = 16;
String jaLiberadas[MAX_LIBERADAS];  // evita liberar duas vezes a mesma dose
int posLiberadas = 0;

bool foiLiberada(const String& id) {
  for (int i = 0; i < MAX_LIBERADAS; i++) if (jaLiberadas[i] == id) return true;
  return false;
}

void liberarDose(const String& id, int compartimento) {
  if (foiLiberada(id)) return;
  jaLiberadas[posLiberadas] = id;
  posLiberadas = (posLiberadas + 1) % MAX_LIBERADAS;
  if (abrirCompartimento(compartimento)) {
    ligarAlerta(true);
    adicionarNoCopo(id);
    novoEvento("LIBERACAO", id.c_str());
    Serial.printf("NOTIFICACAO ATIVADA! Gaveta %d\n", compartimento);
  } else {
    novoEvento("FALHA_DISPENSACAO", id.c_str(),
               compartimento > NUM_COMPARTIMENTOS ? "Gaveta nao existe neste dispensador" : "Compartimento nao abriu");
  }
}

// Copia local das proximas doses: se a internet cair, o ESP32 libera no horario mesmo assim.
struct DoseLocal { String id; int compartimento; time_t quando; };
const int MAX_DOSES = 8;
DoseLocal doses[MAX_DOSES];
int qtdDoses = 0;
unsigned long ultimaRespostaDoses = 0;

void tratarDoses(JsonDocument& doc) {
  ultimaRespostaDoses = millis();
  qtdDoses = 0;
  for (JsonObject d : doc["doses"].as<JsonArray>()) {
    String id = d["id_dispensacao"] | "";
    int comp = d["numero_compartimento"] | 0;
    if (d["liberar_agora"] | false) liberarDose(id, comp);
    else if (qtdDoses < MAX_DOSES) doses[qtdDoses++] = {id, comp, isoParaEpoch(d["data_hora_programada"] | "")};
  }
  // Depois de reiniciar, o servidor lembra o que ainda esta no copo: acende o LED (sem buzzer)
  // e volta a esperar o sensor IR.
  bool restaurou = false;
  for (JsonObject a : doc["aguardando_retirada"].as<JsonArray>()) {
    const char* id = a["id_dispensacao"] | "";
    if (*id && !filaTemRetirada(id) && !foiLiberada(String(id))) {
      adicionarNoCopo(String(id));
      jaLiberadas[posLiberadas] = id;
      posLiberadas = (posLiberadas + 1) % MAX_LIBERADAS;
      restaurou = true;
    }
  }
  if (restaurou && !alertaAtivo) ligarAlerta(false);
  for (JsonObject c : doc["comandos"].as<JsonArray>()) tratarComando(c);
}

void liberarDosesSemInternet() {
  // So entra em acao se o servidor nao responde ha mais de 2 minutos.
  if (millis() - ultimaRespostaDoses < 120000UL || !relogioOk()) return;
  time_t agora = time(nullptr);
  for (int i = 0; i < qtdDoses; i++)
    if (doses[i].quando && doses[i].quando <= agora) liberarDose(doses[i].id, doses[i].compartimento);
}

// ======================================================================
// Comandos do app
// ======================================================================
void tratarComando(JsonObject c) {
  const char* tipo = c["tipo"] | "";
  if (strcmp(tipo, "TESTAR_ALARME") == 0) testarAlarme();  // o prototipo tem um LED so, para as 2 gavetas
}

// ======================================================================
// MQTT
// ======================================================================
void aoReceber(char* t, byte* payload, unsigned int tamanho) {
  String nome(t);
  JsonDocument doc;
  if (deserializeJson(doc, payload, tamanho)) { Serial.println("JSON invalido em " + nome); return; }
  if (nome == topico("doses")) tratarDoses(doc);
  else if (nome == topico("eventos/resultado")) tratarResultadoEventos(doc.as<JsonArray>());
  else if (nome == topico("comandos")) { for (JsonObject c : doc["comandos"].as<JsonArray>()) tratarComando(c); }
  else if (nome == topico("erro")) Serial.println("Servidor recusou: " + String((const char*)(doc["detail"] | "")));
}

// Avisa o backend "estou ligado": o app mostra o aparelho na tela de cadastro e guarda o IP atual.
// Nao leva token, porque o aparelho pode ainda nao estar cadastrado.
void anunciar() {
  JsonDocument doc;
  doc["ip"] = WiFi.localIP().toString();
  String s;
  serializeJson(doc, s);
  mqtt.publish(topico("anuncio").c_str(), s.c_str());
}

void pedirDoses() {
  JsonDocument doc;
  doc["token"] = DISP_TOKEN;
  doc["janela_minutos"] = 120;
  String s;
  serializeJson(doc, s);
  mqtt.publish(topico("doses/pedir").c_str(), s.c_str());
}

void conectarMqtt() {
  static unsigned long ultimaTentativa = 0;
  if (mqtt.connected() || millis() - ultimaTentativa < 5000) return;
  ultimaTentativa = millis();
  String status = topico("status");
  // Last will: se o ESP32 cair, o broker publica "offline" sozinho.
  if (!mqtt.connect(macId.c_str(), MQTT_USUARIO, MQTT_SENHA, status.c_str(), 1, true, "offline")) {
    Serial.printf("MQTT falhou, estado %d\n", mqtt.state());
    return;
  }
  mqtt.publish(status.c_str(), "online", true);
  mqtt.subscribe(topico("doses").c_str(), 1);
  mqtt.subscribe(topico("eventos/resultado").c_str(), 1);
  mqtt.subscribe(topico("comandos").c_str(), 1);
  mqtt.subscribe(topico("erro").c_str(), 1);
  Serial.println("MQTT conectado");
  anunciar();
  pedirDoses();
  enviarFila();
}

// ======================================================================
void setup() {
  Serial.begin(115200);

  // Servos nos timers 2 e 3, deixando o timer 0 livre para o buzzer
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);

  pinMode(BOTAO1, INPUT_PULLUP);
  pinMode(BOTAO2, INPUT_PULLUP);
  pinMode(SENSOR_IR, INPUT);
  pinMode(LED_ESPERA, OUTPUT);
  pinMode(LED, OUTPUT);
  pinMode(BUZINA, OUTPUT);

  for (int i = 0; i < NUM_COMPARTIMENTOS; i++) {
    servos[i].setPeriodHertz(50);
    servos[i].attach(PINOS_SERVO[i], PULSO_MIN, PULSO_MAX);
    servos[i].write(SERVO_FECHADO);
  }

  digitalWrite(LED_ESPERA, HIGH);
  digitalWrite(LED, LOW);

  nvs.begin("caresync", false);
  carregarFila();

  WiFi.mode(WIFI_STA);
  macId = WiFi.macAddress();  // "B8:BB:11:5B:29:60"
  macId.replace(":", "");
  Serial.println("MAC deste dispensador: " + WiFi.macAddress());
  WiFi.begin(WIFI_SSID, WIFI_SENHA);
  Serial.print("Conectando ao Wi-Fi");
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) { delay(500); Serial.print("."); }
  Serial.println();
  configTime(0, 0, "pool.ntp.org", "time.google.com");  // horario em UTC

  rede.setCACert(CERTIFICADO_RAIZ);  // para testar sem certificado: rede.setInsecure();
  mqtt.setServer(MQTT_HOST, MQTT_PORTA);
  mqtt.setBufferSize(4096);           // o padrao (256 bytes) nao cabe a resposta de doses
  mqtt.setKeepAlive(30);
  mqtt.setCallback(aoReceber);

  Serial.println("Sistema iniciado! Aguardando dose ou botao...");
}

void loop() {
  static unsigned long ultimoPedido = 0;
  static unsigned long ultimaReconexaoWifi = 0;
  if (WiFi.status() != WL_CONNECTED && millis() - ultimaReconexaoWifi > 10000UL) {
    WiFi.reconnect();
    ultimaReconexaoWifi = millis();
  }
  conectarMqtt();
  mqtt.loop();

  if (mqtt.connected()) {
    if (millis() - ultimoPedido > 30000UL) { pedirDoses(); ultimoPedido = millis(); }
    if (fila.as<JsonArray>().size() > 0 && millis() - ultimoEnvioFila > 15000UL) enviarFila();  // reenvio
  }

  // Cada botao abre a sua gaveta na hora (abertura manual, nao vai para o servidor)
  for (int i = 0; i < 2 && i < NUM_COMPARTIMENTOS; i++) {
    if (botaoPressionado(botoes[i])) {
      abrirCompartimento(i + 1);
      ligarAlerta(true);
      Serial.printf("NOTIFICACAO ATIVADA! Botao %d\n", i + 1);
    }
  }

  fecharGavetasNoTempo();
  verificarRetirada();
  liberarDosesSemInternet();
}
