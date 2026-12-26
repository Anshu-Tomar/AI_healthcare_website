FROM python:3.13-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd -r app
USER app
EXPOSE 8000
# One worker on purpose: the rate limiter keeps its counters in memory.
# An empty host means IPv4 and IPv6. The private network of some hosting services has only IPv6.
# No access log: the addresses of payment screens are secret.
CMD ["sh", "-c", "alembic upgrade head && python -m app.cli setup && exec uvicorn app.main:app --host '' --port ${PORT:-8000} --no-access-log"]
