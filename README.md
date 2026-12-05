# FINOVA

AI-assisted microfinance desk for Pakistani lenders and the borrowers banks usually cannot score. A borrower files a loan with cash-flow and alternative data. A logistic regression returns a 300–900 score, a risk band, and the factors behind it. Gemini (or a template, if no key is set) explains that score in English and Urdu. A loan officer approves or rejects, a repayment schedule is created, and every important event is hashed. The hash can be written to Solana devnet, or kept locally when no wallet is configured. Verify recomputes the hash from the live database record.

Synthetic borrowers only. The model is decision support, not a credit bureau and not a final decision.

## Architecture

```mermaid
flowchart LR
  client[React client<br/>Vite :4317]
  api[Express API<br/>JWT roles :4318]
  mongo[(MongoDB<br/>local or Atlas)]
  ai[FastAPI<br/>logistic regression :4319]
  llm[Gemini by default<br/>template if no key]
  sol[Solana devnet memo<br/>or local hash]

  client -->|VITE_API_URL| api
  api -->|MONGO_URI or MONGODB_URI| mongo
  api -->|AI_SERVICE_URL| ai
  ai -->|GEMINI_API_KEY| llm
  api -->|SOLANA_SECRET_KEY| sol
```

| Path | Role |
| --- | --- |
| `client/` | React + Vite + Tailwind desk |
| `server/` | Express, Mongoose, JWT, schedules, audit |
| `ai-service/` | FastAPI scoring, explanations |
| `docs/` | Booth script |
| `docker-compose.yml` | Mongo, API, scoring, and the client |

Roles are `borrower`, `loan_officer`, and `admin`. Public registration always creates a borrower.

## Demo accounts

| Role | Email | Password | Person |
| --- | --- | --- | --- |
| Borrower | `borrower@finova.pk` | `Borrower@123` | Ayesha Khan, tailoring, Karachi |
| Borrower | `tariq@finova.pk` | `Borrower@123` | Tariq Mehmood, chips shop, Rawalpindi |
| Loan officer | `officer@finova.pk` | `Officer@123` | Bilal Hussain, Lahore |
| Admin | `admin@finova.pk` | `Admin@123` | Sana Qureshi |

Other seeded borrowers use `Borrower@123`: `imran@finova.pk`, `fatima@finova.pk`, `usman@finova.pk`, `hina@finova.pk`, `zainab@finova.pk`.

Seeded book, after `npm run seed`:

`npm run seed` deletes every user, application, loan, and audit event in the database named by `MONGO_URI`. Give each person their own database, for example `mongodb://127.0.0.1:27017/finova_ayesha`, so one seed does not wipe a teammate. A full reseed finishes in well under a minute.

References are fixed. Scores below are from model `finova-lr-2` (they moved when DSCR became a feature; the old spec’s 885 / 651 were `finova-lr-1`).

| Ref | Borrower | Role in the demo |
| --- | --- | --- |
| FIN-1001 | Usman Raza | Clean disbursed retail loan, payments on time |
| FIN-1002 | Ayesha Khan | Borrower login. Low risk (about 894). Urdu explanation, path, and a medium early warning (one installment overdue) |
| FIN-1003 | Zainab Gul | Early warning, high: several overdue installments and reported revenue down. Approved with an override reason |
| FIN-1004 | Fatima Bibi | Rejected application |
| FIN-1005 | Hina Shah | Approved, not yet disbursed |
| FIN-1006 | Imran Ali | Waiting Medium / Review file for live approve-and-disburse, and for the tamper demo |
| FIN-1007 | Tariq Mehmood | Chips-shop expansion: DSCR, data confidence, feasibility, further verification |

CNICs in the seed are fictional. `auditGender` is stored for the admin fairness report only. It is not a model input.

## Three-minute demo

1. Open the site. The landing page is the product: the problem (a rejection with no reason, a spreadsheet anyone can edit), the three pillars, and **Sign in**.
2. **Enter as borrower.** Open FIN-1002. Switch the explanation to **اردو**. She is already low risk, so the path underneath only lists small lifts the model still pays for.
3. Open **What-if**. Drag **Utility bills on time**, then **Reset to filed values**. The score is debounced (about 220ms) and nothing is saved. On Ayesha’s already-strong file the integer score may not move until the slider is near zero. Imran’s path card is the obvious before/after.
4. Sign out. **Enter as loan officer.** Open Imran Ali, FIN-1006 (about 696, Medium, Review). The path’s first move is a model rescore, about **696 → 818**.
5. **Audit trail.** On his submitted row, **Tamper test**, then **Verify**. Or from the repo: `npm run demo:tamper --prefix server -- FIN-1006`. Open `/verify`, paste `FIN-1006`, and the public page is red, with the stored hash and the recomputed hash. **Restore record**, or `npm run demo:tamper --prefix server -- FIN-1006 --restore`, and it is intact again. The page does not show his name or income. Those fields are not in the chain memo.
6. Optional: **Enter as admin**, open **Fairness**. The same file scored with a gender label attached does not move (gap 0). The officer still decides.

## Bank desk demo

Sign in as **officer@finova.pk** / `Officer@123` and open **Tariq Mehmood** (`tariq@finova.pk` / `Borrower@123` if you want his view). He runs a chips shop: revenue Rs 300,000, expenses Rs 220,000, asking Rs 500,000 to open a small restaurant.

The page calculates, it does not paste these sentences:

- **DSCR.** Cash flow before debt is Rs 80,000. The proposed EMI at 24% over 24 months is about Rs 26,436, so DSCR is about **2.32** and the comfortable line (1.5) affords about **Rs 45,333 a month**.
- **Data confidence.** Wallet and utility bills are marked verified. Revenue and expenses are self-declared, so confidence is about **22%** and the desk recommendation is **Further verification required** even though the model score is low-risk. Mark revenue verified via bank statement. Confidence rises, and a new evidence anchor appears under Anchors. Verify it: intact.
- **Expansion.** A 40% haircut on the restaurant projection leaves a surplus, break-even in about **16 months**. Blended DSCR keeps 75% of the weight on the chips shop’s proven cash flow (about **1.97**).
- **Early warnings.** The officer desk lists Zainab (several overdue installments) and Ayesha (one overdue). The reasons and the suggested call use the days past due from the schedule.

## Run it locally

Requirements: Node 20+, Python 3.11+ (`python3-venv` on Ubuntu), and MongoDB. If MongoDB is not running on `127.0.0.1:27017`, the API starts an embedded MongoDB and prints a warning. That data disappears when the API stops. Docker is optional.

```bash
# 1. Scoring service
cd ai-service
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 4319

# 2. API (new terminal, repo root)
cd server
npm install
cp .env.example .env
npm run dev                        # seeds on first boot

# 3. Client (new terminal)
cd client
npm install
cp .env.example .env
npm run dev
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). The client is an installable PWA. On a phone, a borrower gets a bottom tab bar (Desk, Apply, What-if, Files, Loans).

### Install the borrower app

`vite-plugin-pwa` writes the web app manifest and a Workbox service worker that precaches the app shell (HTML, JS, CSS, icons). API calls are not cached, so a saved home-screen icon still opens the desk when the network is briefly gone, and live scores need the API again. Icons live in `client/public/icon-192.png` and `icon-512.png`. iOS uses the apple-touch-icon and `apple-mobile-web-app-capable` tags in `client/index.html`.

On the same Wi-Fi, the dev server is bound to `0.0.0.0:4317`. Find this machine's address (`ipconfig` on Windows, `ip addr` or System Settings on macOS/Linux) and open `http://<that-address>:4317` on the phone. The phone must be able to reach the API too: set `VITE_API_URL` to `http://<that-address>:4318` and restart the client, and make sure the API is also bound to `0.0.0.0` (it is, by default).

**Android (Chrome).** Open that URL. Menu → **Install app** or **Add to Home screen**. A full install prompt needs a secure context, so `localhost` on the phone itself works, and a deployed `https://` URL works. Over plain `http://` on the LAN you can still add the page to the home screen from the menu; the icon opens the same shell.

**iPhone (Safari).** Open the URL. Share → **Add to Home Screen**. The icon is FINOVA, and it opens without Safari's toolbar. iOS does not use the Workbox worker the way Chrome does; the home-screen app still loads the shell and talks to the API when the phone is online.

After `npm run build` and `npm run preview` in `client/`, the production worker is the one in `dist/`. Dev mode also registers a worker so you can confirm it from Chrome's Application tab.

From the repo root, after the three installs, `npm run dev` starts all of them. `npm run seed` resets the demo book. `npm run smoke` walks the API (scoring, login, apply, approve, repay, verify, tamper, restore).

### Docker Compose

```bash
docker compose up --build
```

The client is published on port 4317 and calls `http://localhost:4318`. Put `GEMINI_API_KEY` in the shell environment before `docker compose up` if you want live explanations. Compose passes `MONGO_URI=mongodb://mongo:27017/finova` and `CLIENT_ORIGIN=http://localhost:4317`. A public host such as Render or Railway is not wired in this repo. Point the client build at the API with `VITE_API_URL`, and set the API `CLIENT_ORIGIN` to that site.

### Solana devnet

Leave `SOLANA_SECRET_KEY` empty for the demo. Hashes are still stored and Verify still works. It will say the anchor is local.

To write memos on devnet:

```bash
cd server
npm run solana:setup
```

The script writes `server/secrets/devnet-keypair.json` (gitignored), prints a `SOLANA_SECRET_KEY=...` line, and requests 1 devnet SOL. If the airdrop is rate-limited, use the public key at [https://faucet.solana.com](https://faucet.solana.com). Paste the secret into `server/.env`, restart the API, and new events will include an explorer link. If the wallet has no SOL, that event falls back to a local anchor and the demo keeps going.

## Environment variables

Copy each `.env.example`. Do not commit real keys. Empty means "use the default" unless the notes say the feature switches to a fallback.

### `server/.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4318` | API port |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/finova` | Preferred Mongo connection string. `mongodb://` and `mongodb+srv://` both work |
| `MONGODB_URI` | unset | Used only when `MONGO_URI` is empty. This is the name Atlas onboarding usually writes |
| `JWT_SECRET` | `dev-only-finova-change-me` | HMAC secret for access tokens. Set a real value before any shared deployment |
| `AI_SERVICE_URL` | `http://127.0.0.1:4319` | FastAPI base URL |
| `CLIENT_ORIGIN` | empty (any origin) | Comma-separated browser origins allowed by CORS. Set this in a shared deployment |
| `SOLANA_RPC_URL` | `https://api.devnet.solana.com` | RPC for memo transactions and verify |
| `SOLANA_SECRET_KEY` | empty | Base58 secret or a JSON byte array. Empty means local anchors |

If `MONGO_URI` is set, it wins over `MONGODB_URI`, including the local value in `.env.example`. For Atlas, replace `MONGO_URI` or leave it unset and set `MONGODB_URI`. URL-encode special characters in the password, and allow this machine's IP in Atlas.

If the URI has no database path (`mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority`), the API appends `/finova` so the app does not write into Mongo's default `test` database. A database name that is already in the URI is left alone.

### `ai-service/.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4319` | Uvicorn port when the process reads it. The npm dev script passes `--port 4319` |
| `LLM_PROVIDER` | `gemini` | `gemini` or `openai` (any OpenAI-compatible chat API) |
| `GEMINI_API_KEY` | empty | Google AI Studio key. Empty uses the template |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Gemini model id |
| `OPENAI_API_KEY` | empty | Used only when `LLM_PROVIDER=openai` |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible base URL, no trailing path beyond `/v1` |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model name sent to that base URL |
| `DSCR_HIGH_RISK` | `1.2` | DSCR below this is high risk |
| `DSCR_COMFORTABLE` | `1.5` | DSCR above this is comfortable. Between the two is review |
| `AFFORDABILITY_RATE` | `24` | Annual rate used to quote an EMI before the officer sets one |
| `EXPANSION_HAIRCUT` | `0.4` | Share removed from projected expansion revenue |
| `EXPANSION_PROVEN_WEIGHT` | `0.75` | Share of blended cash flow taken from proven takings |
| `CONFIDENCE_MIN` | `60` | Data confidence below this becomes “Further verification required” |

A failed model call falls back to the same template. The response field `explanation.source` is `llm`, `template`, or `template_fallback`.

### `client/.env`

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `http://127.0.0.1:4318` | Origin of the Express API. Baked in at `vite build` |

No other environment variables are read by the three services. `scripts/smoke.mjs` optionally reads `API` and `AI` to point at different base URLs.

## Demo walkthrough

About six minutes. Details for the person speaking are in [docs/demo-script.md](docs/demo-script.md).

1. Open the client and choose **Enter as borrower**. Ayesha's desk shows an overdue installment on FIN-1002.
2. Open that application. The score is in the high 800s, Low risk, recommendation Approve. Switch the borrower card to **اردو**. The factor bars are the model's contributions, not a second opinion.
3. **New application**. The form is prefilled. Set a purpose such as "A steam iron and lining for wedding orders." **Submit and score**. The new file shows a score, both explanations, and a local anchor. With no `GEMINI_API_KEY`, the badge says the text is a template.
4. Sign out. **Enter as loan officer**. Open Imran Ali, FIN-1006 (about 650, Medium, Review). Read the officer paragraph.
5. Add a note and choose **Approve and disburse**. Open the schedule. Record the first installment as paid today. It is marked on time (three-day grace).
6. Open **Audit trail**. **Verify** on the new `application_submitted` row. Status is intact. **Tamper test** adds PKR 500 to the stored loan amount and does not update the hash. Verify again: tampered. **Restore record**, then verify: intact. The disbursement anchor still matches, because it hashes the loan principal, not the edited application amount.
7. Optional contrast: FIN-1003 Zainab is High risk / Decline and was still approved, with the committee note on the file. FIN-1005 Hina is approved and waiting for **Disburse**.
8. Sign out. **Enter as admin**. Portfolio shows disbursed principal, outstanding principal, repayment rate, risk mix, and installment performance.

Reset the book anytime with `npm run seed` from the repo root.

## API

All JSON. Protected routes need `Authorization: Bearer <token>`.

### Auth

| Method | Path | Who | Body |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | public | `name`, `email`, `password`, `phone`, `city`. Role is always borrower |
| POST | `/api/auth/login` | public | `email`, `password` |
| GET | `/api/auth/me` | signed in | — |

### Applications

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/api/applications` | signed in | Borrowers see their own. `?status=` `?q=` `?sort=oldest` |
| POST | `/api/applications` | borrower | Scores immediately |
| GET | `/api/applications/meta` | signed in | Business types and tenures |
| GET | `/api/applications/:id` | owner or staff | Application, loan, audit events |
| POST | `/api/applications/:id/decision` | officer, admin | `outcome` `approved` or `rejected`, `notes`, `annualInterestRate`, `disburseNow` |
| POST | `/api/applications/:id/rescore` | officer, admin | Only while status is `submitted` |

Application fields: `businessType` (`tailoring`, `retail`, `food`, `transport`, `livestock`, `agriculture`, `services`, `other`), `businessAgeMonths`, `monthlyIncome`, `incomeStability` (0–100), `monthlyExpenses`, `mobileWalletTransactions`, `mobileWalletVolume`, `utilityOnTimeRate` (0–100), `existingDebt`, `pastRepaymentScore` (0–100), `dependents`, `loanAmount` (5,000–500,000), `tenureMonths` (`3`, `6`, `9`, `12`, `18`, `24`), `purpose`, `city`, `phone`, optional `cnic`.

### Loans

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/api/loans` | signed in | Own loans, or all for staff |
| GET | `/api/loans/:id` | owner or staff | Schedule and payments |
| POST | `/api/loans/:id/disburse` | officer, admin | Starts due dates from today |
| POST | `/api/loans/:id/repayments` | officer, admin | `installmentId`, `amount`, `paidAt` |

Interest is declining-balance. The seeded rate is 24% APR unless the officer sets another rate from 0 to 48. A payment within 3 days of the due date is `on_time`; later is `late`. Outstanding on the portfolio is remaining principal.

### Portfolio, audit, health

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/api/portfolio` | officer, admin | Totals, risk counts, installment counts, model card |
| GET | `/api/audit` | officer, admin | `?applicationId=` |
| GET | `/api/audit/:id` | owner or staff | One event |
| POST | `/api/audit/:id/verify` | owner or staff | Recomputes the hash from the live record |
| POST | `/api/audit/:id/demo-tamper` | officer, admin | Adds PKR 500 to the application amount. Submitted events only |
| POST | `/api/audit/:id/demo-restore` | officer, admin | Puts that amount back |
| POST | `/api/what-if` | signed in | Live rescore. Borrowers are scored from their own file. Nothing is saved |
| GET | `/api/fairness` | admin | Paired gender check (gap should be 0) and the demo book by audit gender |
| GET | `/api/public/verify?q=` | public | Reference, id, hash, or signature. Returns hashes and intact/tampered. No personal fields |
| GET | `/api/health` | public | Mongo, scoring service, Solana mode |

Scoring service: `GET /health`, `GET /model`, `POST /assess`, interactive docs at `GET /docs`.

The canonical string is JSON with sorted keys. The SHA-256 of that string is the anchor. The Solana memo is `FINOVA|v1|<event>|<entityId>|<hash>`.

## What is real, and what is a fallback

| Piece | In this demo |
| --- | --- |
| Login, roles, applications, schedules, repayments, portfolio | Running against MongoDB |
| Score | Logistic regression trained on 5,000 synthetic applications. Holdout AUC is printed at scoring startup and on `GET /health` (about 0.80 on this generator). Gender, religion, ethnicity, CNIC, and phone are not features |
| Explanation | Template until `GEMINI_API_KEY` is set. Gemini is the default provider. `LLM_PROVIDER=openai` uses `OPENAI_API_KEY` and `OPENAI_BASE_URL` |
| If the scoring process is down | The API uses a labeled points fallback so the desk still opens. `modelVersion` will contain `fallback` |
| Audit hash | Real SHA-256 of the live record |
| Solana | Local mock until `SOLANA_SECRET_KEY` is set and the wallet can pay a devnet fee |
| Embedded Mongo | Only if a local URI cannot be reached. Atlas and any non-local URI do not fall back silently |

## Suggested next steps

- Put a real `GEMINI_API_KEY` in `ai-service/.env` and restart scoring. Explanations switch from template to Gemini without a code change.
- Point `MONGO_URI` or `MONGODB_URI` at the team's Atlas cluster and allow the deploy IP.
- Fund the devnet wallet and turn on `SOLANA_SECRET_KEY` before the booth if a judge asks to see an explorer link.
- Replace the synthetic training set with consented repayment history before anyone treats a score as a lending input. Review it for proxy bias. Keep the "not a final decision" line.
- Branch assignment, cash collection by field officer, and an SMS reminder for the overdue installment on Ayesha's loan.
- Do not collect gender or religion into the model.

## Judge questions

- **Is the model real customer data?** No. It is a logistic regression trained on synthetic applications. The score card says so.
- **What goes on Solana?** Only `FINOVA|v1|<event>|<id>|<sha256>`. Names, CNIC, phone, city, and amounts stay in MongoDB. `/verify` shows hashes, not the person.
- **How do you know a record was edited?** Verify rebuilds the hash from the live database row and compares it with the stored anchor. Tamper test changes the loan amount without updating the hash, so the check turns tampered. Restore puts the amount back.
- **Does the language model decide?** No. Gemini or the template only phrases numbers the scorer already computed. If there is no API key, or the call fails, the template is used and the badge says Template.

## Push this to GitHub

The project is a normal git repo on branch `main`. From a clone of this project:

```bash
git remote add origin https://github.com/arhumjavaid/FINOVA.git
git push -u origin main
```

If `origin` already points somewhere else:

```bash
git remote rename origin previous
git remote add origin https://github.com/arhumjavaid/FINOVA.git
git push -u origin main
```

If GitHub created the repository with a README and the push is rejected:

```bash
git pull origin main --rebase --allow-unrelated-histories
git push -u origin main
```

That pull can open a merge editor. If the GitHub repo only has an initial README the team is happy to replace, `git push -u origin main --force` overwrites that history. Do that only on purpose.
