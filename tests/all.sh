set -eu
cd "$(dirname "$0")/.."
node build.js
node tests/calculations.js
node tests/pdf.js
python tests/browser.py
python tests/navigation.py
npx --yes firebase-tools@15.40.0 emulators:exec --project demo-credit-lab --only auth,firestore "bash tests/run.sh"
python tests/report.py
