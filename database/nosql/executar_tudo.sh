#!/usr/bin/env bash
# Executa os scripts da APD4 em ordem e grava a saida de cada um em evidencias/.
# Uso: ./executar_tudo.sh "mongodb+srv://usuario:senha@cluster.mongodb.net"   (ou mongodb://127.0.0.1:27017)
set -euo pipefail
URI="${1:-${MONGODB_URI:-mongodb://127.0.0.1:27017}}"
cd "$(dirname "$0")"
mkdir -p evidencias
cabecalho() {
  echo "# Care Sync - APD4 | $1"
  echo "# Executado em: $(date -u '+%Y-%m-%d %H:%M:%S UTC')"
  echo "# MongoDB: $(mongosh --quiet "$URI" --eval 'db.version()')"
  echo
}
for s in 01_criacao_colecoes 02_insercao_dados 03_operacoes_crud; do
  { cabecalho "$s.js"; mongosh --quiet "$URI" --file "$s.js"; } > "evidencias/$s.txt" 2>&1
  echo "ok: $s.js -> evidencias/$s.txt"
done
