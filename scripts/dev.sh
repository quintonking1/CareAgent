#!/bin/sh
# `npm run dev` always runs on Node 24 (from .nvmrc): better-sqlite3's native build doesn't load on
# other versions, and the agent then shows as offline. Uses nvm when the current Node isn't 24.
cd "$(dirname "$0")/.."
want=$(cat .nvmrc)
have=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null)
if [ "$have" != "$want" ]; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    . "$NVM_DIR/nvm.sh"
    bin=$(nvm which "$want" 2>/dev/null)
    [ -x "$bin" ] && exec "$bin" node_modules/next/dist/bin/next dev "$@"
    echo "Node $want isn't installed. Run: nvm install $want" >&2
    exit 1
  fi
  echo "CareAgent needs Node $want (you have ${have:-none}). Install nvm or Node $want." >&2
  exit 1
fi
exec node node_modules/next/dist/bin/next dev "$@"
