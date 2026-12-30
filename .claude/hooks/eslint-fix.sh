#!/usr/bin/env bash
# PostToolUse hook: ejecuta `eslint --fix` sobre el fichero escrito
# si es un fichero JS/TS. Extrae la ruta del JSON recibido por stdin.

input=$(cat)

file=$(printf '%s' "$input" | /usr/bin/python3 -c "import sys, json; print(json.load(sys.stdin).get('tool_input', {}).get('file_path', ''))" 2>/dev/null)

case "$file" in
  *.js|*.jsx|*.ts|*.tsx) npx eslint --fix "$file" 2>&1 || true ;;
esac

exit 0
