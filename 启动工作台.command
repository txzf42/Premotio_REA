#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if curl -fsS http://127.0.0.1:5180/ 2>/dev/null | grep -q 'premotio · Local studio'; then
  open 'http://127.0.0.1:5180/'
  exit 0
fi
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci || exit 1
fi
npm run dev -- --host 127.0.0.1 --port 5180 --strictPort --open
