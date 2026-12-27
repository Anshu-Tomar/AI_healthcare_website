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

Open <http://localhost:4000> for the website, and <http://localhost:4000/api/docs> to try the API (only when `APP_ENV=development`).

## Run without Docker

You need Python 3.12 or newer, Node 22.22, 24.15 or 26 (or newer), and PostgreSQL. Create `.env` as above.

**1. API**, in `backend/`:

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
```

```bash
.venv/bin/python -m app.cli start
```

This creates the tables, the first workshop and your login, and starts the API. While you change the code, `.venv/bin/uvicorn app.main:app --reload` is better: it starts again after every change.

**2. Website**, in `frontend/`:

```bash
npm ci
```

```bash
npm start
```

Open <http://localhost:4200>, and <http://localhost:4200/admin> for the admin pages.

## Put the website online

One `Dockerfile` builds everything: the website and the API run in one container, and they need a PostgreSQL database.

### A. Railway

You do not need a server or a domain name: Railway gives you a free address like `something.up.railway.app`. The names on Railway's pages can change a little.

1. Open [railway.com](https://railway.com) and log in with GitHub. A new account gets a trial: $5 for 30 days, without a card.
2. In the workspace settings, choose **Singapore** as the preferred region. It is the nearest one to India.
3. **New Project** → **Deploy from GitHub repo** → choose this repository → **Add Variables** (not "Deploy Now"). The first time, GitHub asks what Railway may see. This one repository is enough.
4. Go back to the project page. **Create** → **Database** → **PostgreSQL**. Its name must be `Postgres`.
5. **Create** → **Bucket**. Choose Singapore, and change the name to `Backup`.
6. Open the website part → **Variables** → **Raw Editor**, and paste this. Fill in your login. The password needs 12 or more characters: use letters, numbers and `-`. Railway finds the database and the bucket by their names. If a name was wrong, correct it, delete the variables, and paste them again.

```
ADMIN_EMAIL=
ADMIN_PASSWORD=
PORT=4000
DATABASE_URL=${{Postgres.DATABASE_URL}}
AWS_ENDPOINT_URL=${{Backup.ENDPOINT}}
AWS_S3_BUCKET_NAME=${{Backup.BUCKET}}
AWS_ACCESS_KEY_ID=${{Backup.ACCESS_KEY_ID}}
AWS_SECRET_ACCESS_KEY=${{Backup.SECRET_ACCESS_KEY}}
AWS_DEFAULT_REGION=${{Backup.REGION}}
```

7. **Settings** → **Networking** → **Generate Domain**. If it asks for a port, type `4000`. You can also do this after step 9.
8. **Settings** → **Deploy** → **Healthcheck Path**: `/api/health`. A new version then goes online only when it works.
9. Click **Deploy** at the top of the project page. After some minutes, open your address. Then see [After the first start](#after-the-first-start).

**After the trial** (30 days, or when the $5 are used) Railway stops the website. Choose a plan on Railway's page "Plans". Do not wait: 30 days later, Railway deletes the data.

| Plan | What you get |
|---|---|
| Free | Turn on "Serverless" for the website **and** the database (**Settings** → **Deploy**), or Railway does not start them. Then click **Deploy** at the top. When nobody visits for some minutes, they sleep. The next visitor waits some seconds. No own domain name. |
| Hobby, $5 a month | The website is always awake. You can use your own domain name. |

If a part does not start by itself, open it → **Deployments** → **⋮** → **Redeploy**. Start the database first.

**Your own domain name** (Hobby plan): add it in **Settings** → **Networking**. Then add the variable `SITE_URL=https://www.example.com`, and click **Deploy** at the top.

### B. Your own server with Docker

You need a domain name, for example `example.com`, and a server with 2 GB of memory or more, the open ports 80 and 443, and [Docker](https://docs.docker.com/engine/install/).

1. At the company where you bought the domain, let `example.com` and `www.example.com` lead to the IP address of the server.
2. On the server, copy this project (`git clone`), and create `.env` as in "Run with Docker".
3. In `.env`, also set `SITE_URL`, and remove the `#` before `COMPOSE_FILE` and `DOMAINS`.
4. Start it:

```bash
docker compose up --build -d
```

This adds [Caddy](https://caddyserver.com), which gets the HTTPS certificate by itself, and a backup every day.

### C. Another hosting service

It must build a `Dockerfile` and have PostgreSQL 16 or newer. The build needs 900 MB of memory, and the website 512 MB. Only one copy of the website may run. Set `DATABASE_URL`, `SITE_URL`, `REAL_IP_HEADER`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`, and for the backup the five `AWS_` settings. `.env.example` explains them. The address for the health check is `/api/health`.

### After the first start

1. Open `/admin`, log in, and fill in "Settings": UPI ID, UPI name and contact email.
2. On the same page, look at "Backup". It shows the time of the first copy, or what is wrong. (With your own server, the copies are in the folder `backups/`, and this page does not know about them.)
3. Look at the log of the website: "Admin login from 49.36.1.2: ok". This must be the internet address of your own phone or computer. If not, `REAL_IP_HEADER` is wrong. Then the server counts all visitors as one person, and stops everybody after 20 forms in 10 minutes.
4. Register once yourself, scan the QR code, and then delete the test person on the page "People".
5. Send the link of your website to yourself on WhatsApp, and look at the preview. Apps keep a preview for some time, so a change can show later.
6. With your own domain name: open [Google Search Console](https://search.google.com/search-console), add your domain, and add the sitemap: `https://www.example.com/sitemap.xml`.

### Updates

- **Railway:** builds the website again when the branch `main` on GitHub changes. Visitors see no break.
- **Your own server:** `git pull`, and then `docker compose up --build -d`. The database stays.

### Backup

**Railway:** the website saves a copy of the whole database in the bucket every day, and keeps the newest 30. To go back to a copy, you need a computer with [Node](https://nodejs.org) and an SSH key (`ssh-keygen` creates one). Install [Railway's program](https://docs.railway.com/cli), and log in:

```bash
npm install -g @railway/cli
```

```bash
railway login
```

On the project page, click the website part with the right mouse button → **Copy SSH Command**. Paste this command into your terminal. Now you are on the server. Type:

```bash
python -m app.cli restore
```

It shows a list of all copies, and you type the number of one. **The copy replaces everything in the database.** The data of now is saved as a new copy first, so you can also go back to it. People who asked you to delete their data after that day are there again: delete them once more.

You can also move to another server this way: set the same five `AWS_` settings there, and start "restore".

**Your own server:** the folder `backups/` gets one file every day and keeps it for 30 days. Copy it to another place, because a broken server can lose both. It has the names and numbers of people, so keep it private. To go back to a copy (**it replaces everything in the database**):

```bash
docker compose stop app
```

```bash
sudo cat backups/2027-01-17.dump | docker compose exec -T db pg_restore --clean --if-exists -U workshops -d workshops
```

```bash
docker compose start app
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

All settings are environment variables. `.env.example` explains them. The website server also knows these two:

| Name | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | Port of the website server |
| `API_URL` | `http://localhost:8000` | Where the website server finds the API. In the container, both run together. |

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
| Settings | UPI ID, UPI name, contact email, refund rule. A QR code to test the UPI ID. The time of the last backup. |

**The next workshop:** tap "Duplicate", change the date, set the status to "Open", and save. A copy is a draft first, so only you can see it.

**Ads:** the page "People" shows the link for your ad. Give each ad its own name at the end of the link (`utm_campaign=ad-1`, `utm_campaign=ad-2`). "Which ad worked?" then counts the people of each ad.

**A new password:** change `ADMIN_PASSWORD` and start the website again. This ends all sessions. Without these settings, use `python -m app.cli create-admin`.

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
- **Rate limit:** counters are in memory, so only one copy of the container may run. The website server writes the address of the visitor into `X-Forwarded-For`, and the API accepts it only from the same computer.
- **One container:** `start.sh` starts the API and the website. When one of them stops, the container stops, and the hosting service starts it again.
- **After a start:** visitors wait until the API and the database answer (some seconds), and do not see an error. See `frontend/src/server/visits.ts` and `backend/app/db.py`.
- **Logins:** the server checks one password at a time, because each check needs 64 MB of memory.
- **Backup:** `backend/app/backup.py`. The copy has everything except open logins. It does not depend on the version of PostgreSQL.
