set -eu
FIREBASE_MODE=emulator node server.js &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 1
node tests/access.js
python tests/recovery.py
python tests/browser.py live
if [ "${CREDIT_PYTHON:-}" = 1 ]; then python tests/integration.py; fi
