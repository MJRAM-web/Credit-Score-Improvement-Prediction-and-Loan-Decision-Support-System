#!/bin/bash
set -eu
python -m uvicorn studio.api:app --host 127.0.0.1 --port 8000 --no-access-log &
api=$!
node server.js &
gateway=$!
trap 'kill "$api" "$gateway" 2>/dev/null || true' EXIT
trap 'exit 0' TERM INT
wait -n "$api" "$gateway"
