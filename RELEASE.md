# Credit Lab integrated application

[Open the hosted workspace](https://credit-lab-integrated.onrender.com/)

The release branch uses the root Dockerfile. The separate studio Dockerfile is for local research only. Render runs the root image in Singapore. Keep its Node gateway as the only public port. The standalone demo and previous account URL remain separate builds.

## Request flow

React renders the application screens, including the dashboard, analysis forms and results, charts, navigation, account history and model studio. Existing controllers handle navigation, calculations and Firebase operations. The research library embeds the original study reports in sandboxed frames. Firebase Authentication handles email verification. Firestore uses client access subject to the deployed owner and schema rules.

The Node gateway validates the Firebase token, verified email and application schema. All six authenticated prediction routes in the integrated image call the loopback FastAPI service. Node maps class probabilities to the study labels and thresholds. The other calculator and explanation routes retain their JavaScript implementations. Model studio uses the verified gateway for Python predictions and grouped SHAP. Its counters cover studio requests within one process only.

## Build and verify

From the repository root with Docker installed run

    docker build -t credit-lab-integrated .

The Docker smoke workflow builds the root image and starts the gateway and FastAPI with a fictional Firebase configuration. It verifies the gateway health response and integrated configuration without signing into Firebase.

On Render use the Docker runtime, the repository root, health check /healthz and FIREBASE_WEB_CONFIG containing the four public Firebase web app fields in web-config.example.json. Render supplies RENDER_EXTERNAL_HOSTNAME and PORT. Never provide a service account key to the web client. The health check reads the model identifier from the internal Python service.

For local testing install the dependencies from the repository README, studio/requirements.txt and httpx. In a shell at the repository root run

    npm ci
    npm run build
    python -m uvicorn studio.api:app --host 127.0.0.1 --port 8000

In a second shell with Java 21, Firebase CLI 15.40.0, Playwright Chromium and pypdf installed run

    CREDIT_PYTHON=1 firebase emulators:exec --project demo-credit-lab --only auth,firestore "bash tests/run.sh"

The integrated test uses an emulator user, opens the model studio, checks the FastAPI response header, saves a fictional prediction, signs out, signs back in and reads the saved record. Cross-language comparisons tolerate probability rounding below 1e-12 and require exact labels and threshold flags.

## Live acceptance check

Use a verified test account and fictional values. Open Loan review, save the example, sign out and sign in again in the same tab. Open My account and confirm that the last saved prediction was retrieved from Firestore. The browser retains only the last document ID for this check in session storage. The values come from a fresh Firestore read. The check does not migrate or delete prior records.
