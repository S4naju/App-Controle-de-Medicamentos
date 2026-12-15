/*
  Care Sync - firmware do dispensador (ESP32) falando MQTT com o backend.
  Contrato dos topicos: docs/integracao-mqtt-esp32.md

  Bibliotecas (Arduino IDE > Gerenciar bibliotecas):
    PubSubClient (Nick O'Leary), ArduinoJson 7 (Benoit Blanchon), ESP32Servo (Kevin Harrington),
    HX711 Arduino Library (Bogdan Necula), DHT sensor library (Adafruit)
  Placa: "ESP32 Dev Module" (pacote esp32 da Espressif).

  O que ja esta pronto: Wi-Fi, relogio (NTP), MQTT com TLS e last will, pedido de doses a cada 30 s,
  liberacao do compartimento, fila de eventos gravada na flash com reenvio ate o servidor confirmar,
  deteccao de retirada pelo peso, telemetria e comando TESTAR_ALARME.
  Procure por "TODO" para o que depende da montagem fisica.
*/
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <ESP32Servo.h>
#include <HX711.h>
#include <DHT.h>
#include <time.h>

#include "config.h"
#include "certificado.h"

WiFiClientSecure rede;
PubSubClient mqtt(rede);
Preferences nvs;
HX711 balanca;
DHT dht(PINO_DHT, DHT22);
Servo servos[NUM_COMPARTIMENTOS];

void tratarComando(JsonObject c);  // definida mais abaixo

// MAC do ESP32 so com os 12 digitos (ex.: A4CF123B9E01). E a identidade do dispensador:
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

void bip(int ms) { digitalWrite(PINO_BUZZER, HIGH); delay(ms); digitalWrite(PINO_BUZZER, LOW); }

void alarme(int vezes) {  // RF02: aviso sonoro e visual
  for (int i = 0; i < vezes; i++) {
    digitalWrite(PINO_LED, HIGH); bip(200);
    digitalWrite(PINO_LED, LOW); delay(200);
  }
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

// Resposta do servidor em caresync/SERIE/eventos/resultado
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
// Copo de coleta + sensor de peso (RF03)
// ======================================================================
const int MAX_COPO = 8;
String noCopo[MAX_COPO];  // id_dispensacao liberados e ainda nao retirados
int qtdCopo = 0;
bool copoComPeso = false;
unsigned long copoVazioDesde = 0;

void adicionarNoCopo(const String& id) {
  for (int i = 0; i < qtdCopo; i++) if (noCopo[i] == id) return;
  if (qtdCopo < MAX_COPO) noCopo[qtdCopo++] = id;
}

void verificarRetirada() {
  static unsigned long ultimaLeitura = 0, ultimaLeituraOk = 0, ultimaFalha = 0;
  if (millis() - ultimaLeitura < 250) return;
  ultimaLeitura = millis();
  if (!balanca.is_ready()) {
    // O HX711 fica "ocupado" entre conversoes; so e falha se passar 5 s sem nenhuma leitura.
    if (millis() - ultimaLeituraOk > 5000UL && (ultimaFalha == 0 || millis() - ultimaFalha > 600000UL)) {  // no maximo 1 alerta a cada 10 min
      novoEvento("FALHA_SENSOR", qtdCopo ? noCopo[0].c_str() : nullptr, "HX711 sem leitura");
      ultimaFalha = millis();
    }
    return;
  }
  ultimaLeituraOk = millis();
  float peso = balanca.get_units(3);
  if (peso >= LIMIAR_PESO_G) { copoComPeso = true; copoVazioDesde = 0; return; }
  // Copo vazio: so conta como retirada se o remedio chegou a cair no copo e ficou vazio por 2 s.
  if (!copoComPeso || qtdCopo == 0) return;
  if (copoVazioDesde == 0) { copoVazioDesde = millis(); return; }
  if (millis() - copoVazioDesde < 2000) return;
  for (int i = 0; i < qtdCopo; i++) novoEvento("RETIRADA", noCopo[i].c_str());
  qtdCopo = 0;
  copoComPeso = false;
  copoVazioDesde = 0;
  digitalWrite(PINO_LED, LOW);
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

// TODO: se tiver chave de fim de curso ou sensor na gaveta, retorne false quando nao abrir.
bool abrirCompartimento(int numero) {
  if (numero < 1 || numero > NUM_COMPARTIMENTOS) return false;
  Servo& s = servos[numero - 1];
  s.write(SERVO_ABERTO);
  delay(TEMPO_ABERTO_MS);
  s.write(SERVO_FECHADO);
  return true;
}

void liberarDose(const String& id, int compartimento) {
  if (foiLiberada(id)) return;
  jaLiberadas[posLiberadas] = id;
  posLiberadas = (posLiberadas + 1) % MAX_LIBERADAS;
  alarme(5);
  if (abrirCompartimento(compartimento)) {
    novoEvento("LIBERACAO", id.c_str());
    adicionarNoCopo(id);
    digitalWrite(PINO_LED, HIGH);  // fica aceso ate a retirada
  } else {
    novoEvento("FALHA_DISPENSACAO", id.c_str(), "Compartimento nao abriu");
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
  // Depois de reiniciar, o servidor lembra o que ainda esta no copo.
  for (JsonObject a : doc["aguardando_retirada"].as<JsonArray>()) {
    const char* id = a["id_dispensacao"] | "";
    if (*id && !filaTemRetirada(id)) adicionarNoCopo(String(id));
  }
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
  if (strcmp(tipo, "TESTAR_ALARME") == 0) {
    alarme(6);  // TODO: se tiver um LED por gaveta, pisque o de c["numero_compartimento"]
  }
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
// Telemetria (UV, umidade, temperatura)
// ======================================================================
void enviarTelemetria() {
  JsonDocument doc;
  doc["token"] = DISP_TOKEN;
  float u = dht.readHumidity(), t = dht.readTemperature();
  if (!isnan(u)) doc["umidade"] = u;
  if (!isnan(t)) doc["temperatura"] = t;
  // TODO: conversao depende do sensor. GUVA-S12SD: indice UV ~= tensao(V) / 0.1
  float tensao = analogReadMilliVolts(PINO_UV) / 1000.0f;
  doc["uv_index"] = tensao / 0.1f;
  String s;
  serializeJson(doc, s);
  mqtt.publish(topico("telemetria").c_str(), s.c_str());
}

// ======================================================================
void setup() {
  Serial.begin(115200);
  pinMode(PINO_BUZZER, OUTPUT);
  pinMode(PINO_LED, OUTPUT);
  for (int i = 0; i < NUM_COMPARTIMENTOS; i++) { servos[i].attach(PINOS_SERVO[i]); servos[i].write(SERVO_FECHADO); }
  balanca.begin(PINO_HX711_DT, PINO_HX711_SCK);
  balanca.set_scale(ESCALA_HX711);
  balanca.tare();  // ligue com o copo vazio
  dht.begin();

  nvs.begin("caresync", false);
  carregarFila();

  WiFi.mode(WIFI_STA);
  macId = WiFi.macAddress();  // "A4:CF:12:3B:9E:01"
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
}

void loop() {
  static unsigned long ultimoPedido = 0, ultimaTelemetria = 0;
  static unsigned long ultimaReconexaoWifi = 0;
  if (WiFi.status() != WL_CONNECTED && millis() - ultimaReconexaoWifi > 10000UL) {
    WiFi.reconnect();
    ultimaReconexaoWifi = millis();
  }
  conectarMqtt();
  mqtt.loop();

  if (mqtt.connected()) {
    if (millis() - ultimoPedido > 30000UL) { pedirDoses(); ultimoPedido = millis(); }
    if (millis() - ultimaTelemetria > 60000UL) { enviarTelemetria(); ultimaTelemetria = millis(); }
    if (fila.as<JsonArray>().size() > 0 && millis() - ultimoEnvioFila > 15000UL) enviarFila();  // reenvio
  }
  verificarRetirada();
  liberarDosesSemInternet();
}
