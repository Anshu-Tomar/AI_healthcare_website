# AI Healthcare Workshops

Website for live online AI healthcare workshops. Visitors read about a workshop, register and pay by UPI.

| Part | Technology | Status |
|---|---|---|
| Database | PostgreSQL | Step 1: ready |
| Backend (`backend/`) | Python, FastAPI, REST API | Step 1: ready |
| Website (`frontend/`): home and workshop pages | Angular 22 with SSR | Step 2: ready |
| Website: registration form, payment, privacy page | Angular | Step 3: ready |
| Admin pages (`/admin`) | Angular | Step 4: ready |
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
.venv/bin/python -m app.cli seed
```

```bash
.venv/bin/python -m app.cli create-admin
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
| `NG_ALLOWED_HOSTS` | empty | Public addresses of the website, for example `www.example.com,example.com`. Any other address gets error 400. `localhost` always works. |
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

**A new password:** run `create-admin` again. This ends all sessions.

## Rules in the code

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
- **Privacy page:** the text is in `frontend/src/app/layout/privacy.ts`. Change it when a form saves something new. When you choose a hosting company, add it to "Who can see it".
- **UPI ID:** returned only for the payment screen of a registered person who has not paid.
- **Ad values:** `utm_source`, `utm_medium` and `utm_campaign` stay in the page address, so no cookies are needed.
- **Seed:** safe to run again. It never overwrites edits.
- **Admin login:** one account. The session is in an httpOnly cookie and ends after 12 hours. An open form then asks for the login, and saves what the admin typed. With `APP_ENV=production` the login needs `https://`.
- **Admin code:** loaded only for `/admin`, so visitors do not download it. The website server never sees the data of people: only the browser builds these pages.
- **WhatsApp:** the buttons open a chat with a ready text. Nothing is sent automatically. The texts are in `frontend/src/app/admin/chat.ts`.
- **Web address of a workshop:** made from the name and the date, until the workshop is public. Then only the admin changes it, because the link can be in an ad.
- **Rate limit:** counters are in memory, so run one API process. Set `TRUSTED_PROXY_HOPS` to the number of servers between the visitor and the API.
