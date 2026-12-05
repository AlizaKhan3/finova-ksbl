# Spec coverage

Audit of `main` against the condensed SRS (snapshot 12:40 PM). Status is against the code after the compliance pass.

| Item | Status | Where |
| --- | --- | --- |
| DC-01 Health shows Mongo and the scoring service | Done | `server/src/index.js` `GET /api/health`; `scripts/smoke.mjs` |
| DC-02 One-click sign-in for borrower, officer, admin | Done | `client/src/pages/Login.jsx` |
| DC-03 Apply, then score, band, and factors | Done | `client/src/pages/Apply.jsx`, `server/src/workflow.js`, `ai-service/app/model.py` |
| DC-04 English and Urdu explanation | Done | `ai-service/app/explain.py`, `client/src/pages/ApplicationDetail.jsx` (`dir="rtl"`) |
| DC-05 Path to approval with at least one before/after move | Done | `ai-service/app/counterfactual.py`. FIN-1006 moves 696 → 818. A very strong file can have no move of 4+ points |
| DC-06 What-if sliders, debounced under 500ms, reset to filed values, diff from filed score | Fixed now | `client/src/pages/WhatIf.jsx` (220ms). `POST /api/what-if` does not write a record |
| DC-07 Officer approves and disburses a Medium/Review file with a note | Done | FIN-1006 Imran Ali, waiting, 696 Medium Review. `server/src/workflow.js` `decideApplication` |
| DC-08 Schedule and installment 1 can be On time | Done | `server/src/schedule.js`, `client/src/pages/LoanDetail.jsx`, `scripts/smoke.mjs` |
| DC-09 Verify intact, tamper, tampered, restore, intact | Done | `server/src/audit.js`, `server/scripts/demo-tamper.js`, Audit page |
| DC-11 Public `/verify` without login for FIN-1002, hash-only notice | Done | `client/src/pages/PublicVerify.jsx`, `server/src/routes/public.js` |
| DC-12 Portfolio PKR totals and at least two charts | Done | `client/src/pages/Portfolio.jsx` (risk and installment charts). PAR30 tile added |
| DC-13 Fairness gap 0 and a human decides | Done | `ai-service/app/fairness.py`, `client/src/pages/Fairness.jsx` |
| DC-14 Landing links to Sign in and Verify | Done | `client/src/pages/Landing.jsx` |
| DC-15 PWA bottom tabs | Done | `client/src/components/Layout.jsx`, `client/vite.config.js` |
| DC-16 No Gemini key, scoring service down, or no Solana key still finishes the flow | Done | `ai-service/app/explain.py` template; `server/src/scoring.js` points fallback; `server/src/audit.js` mock anchor |
| DC-17 `npm run smoke` covers what-if, public verify, evidence, warnings, fairness | Fixed now | `scripts/smoke.mjs` |
| DC-18 No secrets committed | Done | `.gitignore` (`node_modules`, `.venv`, `.env`, `dist`, `dev-dist`, `server/secrets`) |
| Fixed demo references, Medium file kept, seed wipes only its database, reseed under a minute | Fixed now | `server/src/seed.js` passes `reference`. README demo-file table |
| Explanation source (LLM vs template) next to the score | Fixed now | `client/src/components/Visuals.jsx` `ScoreNote` |
| Model version and “trained on synthetic data” next to every score | Fixed now | `ScoreNote`, What-if score caption |
| “Scores support a decision, they do not make one” in the shell and explanations | Fixed now | `client/src/components/Layout.jsx`, `ai-service/app/explain.py` |
| Consent captured before scoring (`consentAt`) | Fixed now | `client/src/pages/Apply.jsx`, `server/src/workflow.js`, `server/src/models.js` |
| Warning when business age is under 6 months | Fixed now | `Apply.jsx`, `ApplicationDetail.jsx`. Submission is still allowed |
| Explicit override reason to approve Decline or Further verification required | Fixed now | `server/src/workflow.js`, officer form on `ApplicationDetail.jsx` |
| Rescore button for staff on a waiting file | Fixed now | `POST /api/applications/:id/rescore`, button on the decision card |
| Login rate limit | Fixed now | `server/src/routes/auth.js` (20 attempts per IP per minute) |
| CORS limited to `CLIENT_ORIGIN`, open if unset | Fixed now | `server/src/index.js`, `server/.env.example` |
| Urdu RTL with an Arabic font | Fixed now | `dir="rtl"` on explanation blocks; Noto Naskh Arabic in `client/index.html` and `[dir=rtl]` in `index.css` |
| README: setup, mermaid, env table, demo script, demo files, fallbacks, judge Q&A | Done | `README.md` |
| Protected attributes never enter the model, the LLM prompt, or the audit memo | Fixed now | `ai-service/app/model.py` drops them. `explain.py` sends factors only. `submittedPayload` no longer includes city. Memo is `FINOVA\|v1\|<eventType>\|<entityId>\|<hash>` in `audit.js` |
| LLM does not invent the score | Done | Prompt forbids new numbers. Template fills path scores from `counterfactual.py` |
| Canonical JSON: sorted keys, no extra whitespace, ISO dates, undefined dropped | Done | `canonical()` in `server/src/audit.js` |
| What-if is never saved or anchored | Done | `server/src/routes/whatif.js` |
| 401 vs 403 | Done | `requireAuth` is 401, `requireRole` is 403. Smoke checks what-if without a token and borrower fairness |
| Errors are `{ error }` and name the field | Done | `server/src/http.js`, validation messages such as `consentAt` and `overrideReason` |
| Public verify returns no personal or financial fields | Done | `server/src/routes/public.js` |
| `evidence_verified` is anchored | Done | `verifyEvidence` in `workflow.js`. Smoke verifies the hash |
| PAR30 tile | Fixed now | `server/src/routes/portfolio.js`, `client/src/pages/Portfolio.jsx` |
| Acknowledge an alert with a note | Fixed now | `POST /api/warnings/:loanId/ack`, Acknowledge on the officer desk |
| Re-anchor a mock event once a wallet is funded | Fixed now | `POST /api/audit/:id/reanchor`. With no key it stays a local anchor |

## Spec corrections

Update the SRS so it matches the code. These are intentional.

1. **Scores moved.** Model id is `finova-lr-2` because DSCR is now a feature. Ayesha (FIN-1002) is about **894 Low**, not 885. Imran (FIN-1006) is about **696 Medium / Review**, not 651. The 651 → 716 path figure is obsolete. His first path card is about **696 → 818**.
2. **FIN-1006 is Imran, not Tariq.** Tariq’s chips shop is **FIN-1007**. References are assigned in `server/src/seed.js`, not implied by insert order.
3. **Desk recommendation is not always the model recommendation.** Affordability and data confidence can set the label to Review, Decline, or Further verification required. The 300–900 score is still the model’s. Both labels are shown.
4. **DSCR definition.** Cash flow available for debt is revenue minus business expenses minus household expenses, before debt service. Total loan payments are existing monthly installments plus the proposed EMI. Thresholds default to 1.2 and 1.5 and are env-configured.
5. **City is stored on the application and is not a model input, not sent to the LLM, and not in the audit payload.** Older drafts that hashed city should drop it.
6. **Gender (`auditGender`) is audit-only.** It is not a feature. The paired check gap is 0. The small demo book can still show different average scores by gender because the files differ.
7. **Business age under 6 months warns and does not block.**
8. **A strong file can have no path card.** Moves under 4 points are omitted. What-if on Ayesha can leave the integer score unchanged until utility bills are near zero.
9. **Solana without a key is a local anchor**, not a failed request. `/verify` says so. `reanchor` writes a devnet memo only after `SOLANA_SECRET_KEY` can pay a fee.
10. **`npm run seed` wipes that database.** Use a per-person `MONGO_URI` (`finova_yourname`).
11. **iOS Add to Home Screen does not run the Workbox worker the way Chrome does.** The install steps in the README describe that.
12. **Gemini is the default phrasing provider.** With no key the badge says Template. The model still produced the numbers.

## Master spec decisions

The later master specification disagreed with this repo in a few places. Those choices are listed in `docs/MASTER_SPEC_STATUS.md`. Short version: keep the stronger DSCR and the 60% verification gate, keep FIN-1002 and FIN-1006, show the spec’s confidence weights as a breakdown, and skip Gemini document extraction.
