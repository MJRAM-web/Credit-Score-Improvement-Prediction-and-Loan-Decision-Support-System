FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY studio/web/package*.json ./
RUN npm ci --ignore-scripts
COPY studio/web/main.tsx studio/web/tsconfig.json studio/web/index.html studio/web/style.css ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY studio/requirements.txt ./studio/
RUN pip install --no-cache-dir -r studio/requirements.txt
COPY lib/assets/models.json lib/assets/
COPY research/M05/results/validation_best.csv research/M05/results/
COPY research/M06/results/validation.csv research/M06/results/
COPY studio/api.py studio/examples.json studio/
COPY --from=web /web/dist studio/web/dist
USER 10001
EXPOSE 8000
CMD ["python","-m","uvicorn","studio.api:app","--host","0.0.0.0","--port","8000"]
