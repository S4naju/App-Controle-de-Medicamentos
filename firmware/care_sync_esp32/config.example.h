// Copie este arquivo para config.h e preencha. NAO envie o config.h para o GitHub.
#pragma once

// ---------- Wi-Fi ----------
#define WIFI_SSID "nome-da-rede"
#define WIFI_SENHA "senha-da-rede"

// ---------- Broker MQTT (HiveMQ Cloud > cluster > Overview / Access Management) ----------
#define MQTT_HOST "xxxxxxxxxxxx.s1.eu.hivemq.cloud"
#define MQTT_PORTA 8883
#define MQTT_USUARIO "dispensador-1"    // credencial criada so para este dispensador
#define MQTT_SENHA "senha-do-dispensador"

// ---------- Identidade no Care Sync ----------
// O dispensador e identificado pelo MAC do proprio ESP32 (lido sozinho no setup, nao precisa configurar).
// O token aparece no app depois de cadastrar o dispensador (tela Dispositivo > Mostrar token).
#define DISP_TOKEN "cole-aqui-o-token-de-64-caracteres"

// ---------- Pinos (ajuste para a sua montagem) ----------
#define PINO_BUZZER 25
#define PINO_LED 26
#define PINO_HX711_DT 16
#define PINO_HX711_SCK 4
#define PINO_DHT 27
#define PINO_UV 34                        // entrada analogica (ADC1)
#define NUM_COMPARTIMENTOS 4
static const int PINOS_SERVO[NUM_COMPARTIMENTOS] = {13, 12, 14, 15};  // compartimento 1, 2, 3, 4

// ---------- Ajustes ----------
#define ESCALA_HX711 420.0f               // calibre com um peso conhecido (ver guia, passo 6.4)
#define LIMIAR_PESO_G 0.15f               // acima disso = tem remedio no copo
#define SERVO_FECHADO 0
#define SERVO_ABERTO 90
#define TEMPO_ABERTO_MS 1500
