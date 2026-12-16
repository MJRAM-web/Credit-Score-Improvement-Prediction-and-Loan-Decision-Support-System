FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts --no-audit
COPY tsconfig.json styles.d.ts *.js *.jsx *.tsx *.html *.css openapi.json ./
COPY lib lib
COPY models/models.json models/models.json
COPY reports reports
COPY studio/web/main.tsx studio/web/style.css studio/web/
COPY tests/calculations.js tests/pdf.js tests/
RUN npm run typecheck && node build.js && node tests/calculations.js && node tests/pdf.js

FROM python:3.12-slim-bookworm
WORKDIR /app
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY studio/requirements.txt studio/
RUN pip install --no-cache-dir -r studio/requirements.txt && node --version
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/index.html /app/client.js /app/server.js ./
COPY lib lib
COPY models/models.json models/models.json
COPY reports reports
COPY studio/api.py studio/examples.json studio/
COPY research/M05/results/validation_best.csv research/M05/results/
COPY research/M06/results/validation.csv research/M06/results/
COPY start.sh ./
ENV CREDIT_PYTHON=1 CREDIT_HOSTED=1 FIREBASE_MODE=cloud PORT=10000
EXPOSE 10000
USER 10001
CMD ["bash","start.sh"]
