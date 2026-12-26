# AI Healthcare Workshops

Website for live online AI healthcare workshops. Visitors read about a workshop, register and pay by UPI.

| Part | Technology |
|---|---|
| Database | PostgreSQL |
| API (`backend/`) | Python, FastAPI |
| Website and admin pages (`frontend/`) | Angular 22 with SSR |

[Run with Docker](#run-with-docker) · [Run without Docker](#run-without-docker) · [Put it online](#put-the-website-online) · [Tests](#tests) · [Settings](#settings) · [What visitors see](#what-visitors-see) · [Admin pages](#admin-pages) · [Rules in the code](#rules-in-the-code)

## Run with Docker

```bash
cp .env.example .env
```

In `.env`, change the database password (in both places), and choose your login: `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Then:

```bash
docker compose up --build -d
```

The first start creates the tables, the first workshop and your login.

Open <http://localhost:4000/admin>, log in, and go to "Settings": fill in your UPI ID, your UPI name and the contact email. They are saved in the database, not in the code. Until the UPI ID is set, people can register, but they cannot pay.

Open <http://localhost:4000> for the website, and <http://localhost:8000/api/docs> to try the API (only when `APP_ENV=development`).

## Run without Docker

You need Python 3.12 or newer, Node 22.22, 24.15 or 26 (or newer), and PostgreSQL. Create `.env` as above.

**1. API**, in `backend/`:

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
```

```bash
.venv/bin/alembic upgrade head
```

```bash
.venv/bin/python -m app.cli setup
```

```bash
.venv/bin/uvicorn app.main:app --reload
```

**2. Website**, in `frontend/`:

```bash
npm ci
```

```bash
npm start
```

Open <http://localhost:4200>, and <http://localhost:4200/admin> for the admin pages.

## Put the website online

You need a domain name, for example `example.com`, and one of these two:

### A. A hosting service, for example Railway

Create three parts in one project, all in the same region:

| Part | Made from | Public | Settings |
|---|---|---|---|
| Database | PostgreSQL 16 or newer | no | |
| API | Folder `backend/`, it has a `Dockerfile` | no | `DATABASE_URL`: the private address of the database<br>`ADMIN_EMAIL`, `ADMIN_PASSWORD`: your login<br>`TRUSTED_PROXY_HOPS`: `2` |
| Website | Folder `frontend/`, it has a `Dockerfile` | yes | `SITE_URL`: the public address, `https://www.example.com`<br>`API_URL`: the private address of the API with its port |

- Address for the health check: `/api/health` for the API and `/healthz` for the website.
- Run only one copy of the API. 512 MB of memory is enough for each part.
- Without your own domain, use the address that the hosting service gives you as `SITE_URL`.

### B. Your own server with Docker

It needs 2 GB of memory or more, the open ports 80 and 443, and [Docker](https://docs.docker.com/engine/install/).

1. At the company where you bought the domain, let `example.com` and `www.example.com` lead to the IP address of the server.
2. On the server, copy this project (`git clone`), and create `.env` as in "Run with Docker".
3. In `.env`, also set `SITE_URL`, and remove the `#` before `COMPOSE_FILE` and `DOMAINS`.
4. Start it:

```bash
docker compose up --build -d
```

This adds [Caddy](https://caddyserver.com), which gets the HTTPS certificate by itself, and a backup every day.

### After the first start

1. Open `/admin`, log in, and fill in "Settings": UPI ID, UPI name and contact email.
2. Look at the log of the API: "Admin login from 49.36.1.2: ok". This must be the internet address of your own phone or computer. If not, change `TRUSTED_PROXY_HOPS` by one. Without this, the server counts all visitors as one person, and stops everybody after 20 forms in 10 minutes.
3. Register once yourself, scan the QR code, and then delete the test person on the page "People".
4. Send the link of your website to yourself on WhatsApp, and look at the preview. Apps keep a preview for some time, so a change can show later.
5. Open [Google Search Console](https://search.google.com/search-console), add your domain, and add the sitemap: `https://www.example.com/sitemap.xml`.
6. In `frontend/src/app/layout/privacy.ts`, add the hosting company to "Who can see it". With your own server, also write that backups are deleted after 30 days.

### Updates

- **A:** the hosting service builds the website again when the code on GitHub changes.
- **B:** `git pull`, and then `docker compose up --build -d`. The database stays.

### Backup

- **A:** turn on the backups of the hosting service for the database, and check that your plan has them (Railway: not in the Hobby plan). Without backups, download the CSV file on the page "People" often.
- **B:** the folder `backups/` gets one file every day and keeps it for 30 days. Copy it to another place, because a broken server can lose both. It has the names and numbers of people, so keep it private.

To go back to a backup (B). **This replaces everything in the database:**

```bash
docker compose stop api
```

```bash
sudo cat backups/2027-01-17.dump | docker compose exec -T db pg_restore --clean --if-exists -U workshops -d workshops
```

```bash
docker compose start api
```

## Tests

| Tests | Folder | Command |
|---|---|---|
| Backend: unit and integration (API + database) | `backend/` | `TEST_DATABASE_URL=... .venv/bin/pytest` |
| Website: unit | `frontend/` | `npm test` |
| Website: end to end (browser + website + API + database) | `frontend/` | `E2E_DATABASE_URL=... npm run e2e` |

The first and the last need a PostgreSQL database with `test` in its name. **They delete all data in it.** The address looks like this: `postgresql+psycopg://USER:PASSWORD@localhost:5432/workshops_test`.

Before the first end-to-end run, install the test browser:

```bash
npx playwright install chromium
```

## Settings

All settings are environment variables. `.env.example` explains them. The website server uses these:

| Name | Default | Meaning |
|---|---|---|
| `API_URL` | `http://localhost:8000` | Where the website server finds the API |
| `SITE_URL` | empty | The public address of the website, for example `https://www.example.com`. Without it, only `localhost` works. |
| `PORT` | `4000` | Port of the website server |

The browser never calls the API directly. The website server passes `/api` on to it, so both have the same address.

## What visitors see

| Situation | Home page |
|---|---|
| A workshop is upcoming | The nearest one with all details, "Register now", and a badge: "Only 20 seats. Hurry up!" |
| Half of its seats or fewer are free | The badge and the form show the real number: "7 seats left" |
| It is full | The button is "Join the waiting list" |
| More are upcoming | "More workshops" with cards |
| Its date is over | It moves to "Past workshops" |
| Nothing is upcoming | "Next workshop coming soon" and the "Notify me" form |
| A list is empty (agenda, FAQs...) | Its section is hidden |
| The API is down | A friendly page with "Try again" (status 503) |

After the registration, the payment screen (`/payment/...`) shows:

| Situation | Payment screen |
|---|---|
| Not paid | Fee, UPI QR code, "Copy UPI ID", "Download QR", a field for the 12-digit UTR, and the refund promise |
| UTR sent | "We will check your payment and confirm your seat on WhatsApp within 24 hours." and the refund promise. The number can be corrected. |
| The admin marked it as paid | "Your seat is confirmed." |
| All seats were taken before the person paid | "This workshop is full." and the waiting list |
| The workshop is over, or hidden | "Registration is closed." |
| The UPI ID is not set | "You cannot pay here yet." |

## Admin pages

Open `/admin` and log in. A change shows on the website at the next page load.

| Page | What you can do there |
|---|---|
| Workshops | Add, edit, duplicate and hide workshops. See how many seats are taken, and how many payments you must check. |
| Edit a workshop | Change everything that visitors read: date, fee, agenda, FAQs... "Preview" shows the page before you save. |
| People | Check the transaction numbers and "Mark as paid". Open a WhatsApp chat with a ready text. Download the list (CSV). Delete the data of a person who asks for it. See which ad brought the most people. |
| Notify me | People who want a message when the next workshop opens |
| Settings | UPI ID, UPI name, contact email, refund rule. A QR code to test the UPI ID. |

**The next workshop:** tap "Duplicate", change the date, set the status to "Open", and save. A copy is a draft first, so only you can see it.

**Ads:** the page "People" shows the link for your ad. Give each ad its own name at the end of the link (`utm_campaign=ad-1`, `utm_campaign=ad-2`). "Which ad worked?" then counts the people of each ad.

**A new password:** change `ADMIN_PASSWORD` and start the API again. This ends all sessions. Without these settings, use `python -m app.cli create-admin`.

## Rules in the code

- **One address:** visitors who open another address of the website (`example.com`, or the address of the hosting service) get to `SITE_URL`. The ad values stay in the link.
- **Google and link previews:** the texts are in `frontend/src/app/layout/page-head.ts`. `/sitemap.xml` lists all public workshops. Payment, "Continue my payment" and admin pages are not for Google.
- **Picture for links:** the API draws it from the database (`backend/app/link_picture.py`). When the hook, date, time, fee or status changes, the picture gets a new address, so apps load the new one. `base.png` in `backend/app/picture/` is a picture of `base.svg` with 1200 x 630 pixels.
- **Only our own scripts run:** every page gets a new secret number, see `frontend/src/server/security.ts`. If you add a tool from another company, for example Google Analytics, you must also allow it there.
- **Many visitors at the same time:** 10 requests use the database at once, and the others wait for a moment. See `backend/app/db.py`.
- **Workshop text:** comes only from the database. A change shows on the next page load.
- **Yellow:** at most two places on one screen: the key words at the end of the hook, and the dot in the logo.
- **Colours:** change them at the top of `frontend/src/styles.css`.
- **Seat:** taken when the person sends a UTR or the admin marks them as paid. When all seats are taken, the workshop is full.
- **Free seats:** the API sends `seatsLeft` only when half of the seats or fewer are free, so a new workshop does not look empty.
- **Fees:** one fee needs no label, and the form asks for no choice. With two or more fees, each one needs a label, and people choose.
- **Agenda:** every topic is a card with a tube, and the tubes get fuller from the first to the last topic. A time is optional. When there is one, it shows above the topic.
- **Refund promise:** "If we cannot confirm your seat, we will refund your payment and send a screenshot of the refund to your WhatsApp number." The organiser does this by hand. The text is in `frontend/src/app/payment/payment-page.html`.
- **Past:** a workshop is past after midnight at the end of its date, in its own timezone.
- **UTR:** 12 digits, and each number can be used once. It is saved even if the last seat was just taken, because the person may have sent money already. The page "People" then says that you have more people than seats.
- **Payment link:** uses a secret token. The registration code alone opens nothing.
- **Continue my payment** (`/continue-payment`): opens the payment screen with the WhatsApp number and the registration code together. After 10 tries in one hour with the same number, it stops.
- **Second try:** when the answer to a registration gets lost on a bad connection, the next try opens the same registration. The browser sends the same secret token again.
- **Same number twice:** one WhatsApp number can register once for each workshop.
- **QR code:** a black and white PNG picture, made in the browser. Many UPI apps accept a saved QR picture only up to ₹2,000. For higher fees, people can scan the code from another screen or use the UPI ID.
- **Privacy page:** the text is in `frontend/src/app/layout/privacy.ts`. Change it when a form saves something new.
- **UPI ID:** returned only for the payment screen of a registered person who has not paid.
- **Ad values:** `utm_source`, `utm_medium` and `utm_campaign` stay in the page address, so no cookies are needed.
- **Seed:** safe to run again. It never overwrites edits.
- **Admin login:** one account. The session is in an httpOnly cookie and ends after 12 hours. An open form then asks for the login, and saves what the admin typed. With `APP_ENV=production` the login needs `https://`.
- **Admin code:** loaded only for `/admin`, so visitors do not download it. The website server never sees the data of people: only the browser builds these pages.
- **WhatsApp:** the buttons open a chat with a ready text. Nothing is sent automatically. The texts are in `frontend/src/app/admin/chat.ts`.
- **Web address of a workshop:** made from the name and the date, until the workshop is public. Then only the admin changes it, because the link can be in an ad.
- **Rate limit:** counters are in memory, so run one API process. Set `TRUSTED_PROXY_HOPS` to the number of servers between the visitor and the API.
