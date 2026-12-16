#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
(cd studio/web && npm ci --ignore-scripts && npm run build)
node studio/examples.cjs | cmp - studio/examples.json
python -m studio.test_api
python -m uvicorn studio.api:app --host 127.0.0.1 --port 8000 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
python - <<'PY'
import time, urllib.request
for _ in range(50):
    try:
        urllib.request.urlopen('http://127.0.0.1:8000/api/metrics', timeout=1).close()
        break
    except OSError:
        time.sleep(.2)
else:
    raise SystemExit('Service did not start')
PY
kill -0 "$pid"
python studio/smoke.py
