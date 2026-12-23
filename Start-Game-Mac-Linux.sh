#!/usr/bin/env sh
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 26 LTS or newer is required. Install Node.js, then run this file again."
  exit 1
fi
if [ ! -d node_modules/express ]; then npm install; fi
npm start
