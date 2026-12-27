# The website and the API in one container. start.sh starts both.
FROM node:24-slim AS website
WORKDIR /srv
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
# These two settings save memory: the build needs 900 MB, and without them 1100 MB.
RUN NG_BUILD_MAX_WORKERS=1 NODE_OPTIONS=--max-semi-space-size=2 npm run build

FROM python:3.13-slim
WORKDIR /srv
# The built website contains everything it needs, except the program "node".
COPY --from=website /usr/local/bin/node /usr/local/bin/
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
COPY --from=website /srv/dist/frontend website/
COPY start.sh .
RUN useradd -r app
USER app
# PYTHONPATH: "python -m app.cli" then works in every folder, also over "railway ssh".
ENV NODE_ENV=production PYTHONUNBUFFERED=1 PYTHONPATH=/srv
EXPOSE 4000
CMD ["./start.sh"]
