# AI healthcare workshops

Website for live online AI healthcare workshops. Visitors read about a workshop, register and pay by UPI.

| Part | Technology | Status |
|---|---|---|
| Backend (`backend/`) | Python, FastAPI, REST API | Step 1: ready |
| Database | PostgreSQL | Step 1: ready |
| Website | Angular with SSR | Steps 2 and 3: not started |
| Admin pages | Angular | Step 4: not started (the admin API is ready) |
| SEO and deployment | Docker | Step 5: not started |

## Run with Docker

```bash
cp .env.example .env
```

Change the password in `.env` (in both places). Then:

```bash
docker compose up --build -d
```

```bash
docker compose exec api python -m app.cli seed
```

```bash
docker compose exec api python -m app.cli create-admin
```

Open <http://localhost:8000/api/docs> to try the API (only when `APP_ENV=development`).

## Run without Docker

You need Python 3.12 or newer and PostgreSQL. Create `.env` as above. In `backend/`:

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
```

```bash
.venv/bin/alembic upgrade head
```

```bash
.venv/bin/python -m app.cli seed
```

```bash
.venv/bin/uvicorn app.main:app --reload
```

## Tests

The integration tests need a separate, empty PostgreSQL database. **They delete all data in it.**

```bash
TEST_DATABASE_URL=postgresql+psycopg://USER:PASSWORD@localhost:5432/workshops_test .venv/bin/pytest
```

## Rules in the code

- **Seat:** taken when the person sends a UTR or the admin marks them as paid. When all seats are taken, the workshop is full.
- **Past:** a workshop is past after midnight at the end of its date, in its own timezone.
- **UTR:** 12 digits, and each number can be used once. It is saved even if the last seat was just taken, because the person may have sent money already. Check `seatsTaken` in admin.
- **Payment link:** uses a secret token. The registration code alone opens nothing.
- **UPI ID:** returned only for the payment screen of a registered person who has not paid.
- **Seed:** safe to run again. It never overwrites edits.
- **Admin:** one account. Run `create-admin` again to change the password. This ends all sessions.
- **Rate limit:** counters are in memory, so run one API process. If the API is behind a proxy, set `TRUSTED_PROXY_HOPS`.
