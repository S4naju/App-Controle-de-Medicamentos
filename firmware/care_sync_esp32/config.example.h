// Copie este arquivo para config.h e preencha. NAO envie o config.h para o GitHub.
#pragma once

// ---------- Wi-Fi ----------
#define WIFI_SSID "nome-da-rede"
#define WIFI_SENHA "senha-da-rede"

// ---------- Broker MQTT (EMQX Cloud > deployment > Overview / Access Control > Authentication) ----------
#define MQTT_HOST "xxxxxxxx.aka.eu-central-1.emqxsl.com"
#define MQTT_PORTA 8883                   // TLS; o certificado raiz esta em certificado.h
#define MQTT_USUARIO "usuario-do-emqx"
#define MQTT_SENHA "senha-do-emqx"

// ---------- Identidade no Care Sync ----------
// O dispensador e identificado pelo MAC do proprio ESP32 (lido sozinho no setup, nao precisa configurar).
// O prototipo atual tem MAC B8:BB:11:5B:29:60 -> topicos caresync/B8BB115B2960/...
// O token aparece no app depois de cadastrar o dispensador (tela Dispositivo > Mostrar token).
#define DISP_TOKEN "cole-aqui-o-token-de-64-caracteres"

// ---------- Pinos (montagem do prototipo 4.0) ----------
#define BOTAO1 18
#define BOTAO2 19
#define SENSOR_IR 27
#define LED_ESPERA 25                     // aceso enquanto nao ha alerta
#define LED 26                            // LED da notificacao
#define BUZINA 23
#define NUM_COMPARTIMENTOS 2
static const int PINOS_SERVO[NUM_COMPARTIMENTOS] = {13, 14};  // gaveta 1, gaveta 2

// ---------- Ajustes ----------
#define SERVO_FECHADO 0
#define SERVO_ABERTO 180
#define TEMPO_ABERTO_MS 4000              // a gaveta volta sozinha depois disso
#define PULSO_MIN 500                     // se o servo forcar ou zumbir no fim do curso, use 544 e 2400
#define PULSO_MAX 2500
#define IR_ATIVO LOW                      // nivel do sensor quando ve a mao; troque para HIGH se for invertido
#define LEITURAS_PRESENCA 3               // leituras seguidas (a cada 50 ms) para valer a presenca
#define FREQ_BUZINA 1000
