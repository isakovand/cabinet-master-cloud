#!/bin/zsh
set -eu

app_dir="${0:A:h}"
port="${CABINET_MASTER_PORT:-8080}"
url="http://127.0.0.1:${port}/"

cd "$app_dir"
/usr/bin/python3 -m http.server "$port" --bind 127.0.0.1 &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT INT TERM

sleep 0.5
if ! kill -0 "$server_pid" 2>/dev/null; then
  echo "Не удалось запустить Cabinet Master на порту ${port}."
  echo "Закройте программу, которая использует этот порт, или запустите: CABINET_MASTER_PORT=8081 $0"
  read -r "?Нажмите Enter для выхода..."
  exit 1
fi

open "$url"
echo "Cabinet Master открыт: $url"
echo "Не закрывайте это окно, пока работаете. Для остановки нажмите Control-C."
wait "$server_pid"
