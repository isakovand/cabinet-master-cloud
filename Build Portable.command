#!/bin/zsh
set -eu

app_dir="${0:A:h}"
cd "$app_dir"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Для пересборки нужен Node.js (node + npm)."
  echo "Установите актуальную LTS-версию Node.js, затем повторно откройте этот файл."
  read -r "?Нажмите Enter для выхода..."
  exit 1
fi

if [[ ! -f node_modules/esbuild/package.json ]]; then
  echo "Первый запуск: устанавливаю build-зависимость esbuild..."
  npm install
fi

echo "Собираю portable-версию Cabinet Master..."
if npm run build:portable && npm run check:portable; then
  echo "Готово: откройте dist-portable/index.html двойным кликом."
else
  echo "Сборка завершилась с ошибкой. Текст выше поможет найти причину."
  read -r "?Нажмите Enter для выхода..."
  exit 1
fi

read -r "?Нажмите Enter для закрытия окна..."
