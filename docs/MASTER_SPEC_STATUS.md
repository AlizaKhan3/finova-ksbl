# Master spec status

Mapped from Aliza’s master technical specification onto `main` after `fdfd333` and the flag commit that follows it. Status tags in the spec were treated as stale. Everything already on `62ca65f` was kept.

| Section | Status | What landed |
| --- | --- | --- |
| 1 Principles | Built | Still enforced. Maker-checker copy says a person decides. |
| 2 Architecture | Built | Same three services. New modules are `server/src/approvals.js` and `server/src/documents.js`, not a new folder layout. |
| 3 Roles | Built | `manager` added. `manager@finova.pk` / `Manager@123`. |
| 4 Module table | Partial | Path, what-if, verify, fairness, DSCR, confidence, expansion, warnings, PWA were already built and were not rewritten. |
| 5 Data model | Partial | Approval, security event, document, registry, and blocklist collections exist. Alerts stay roadmap. |
| 6 Validation | Partial | Existing ranges kept. Blank past repayment becomes 50. `scripts/edge.mjs` covers the main rejects. |
| 7 Maker-checker | Built minimum | Flag `MAKER_CHECKER_ENABLED`. State machine, PKR 100,000 tier, R1–R12 as far as the demo needs. Executors call the existing decision and disburse functions. |
| 8 Documents | Built minimum | Flag `DOC_VERIFICATION_ENABLED`. Magic bytes, 5 MB, SHA-256, HMAC blocklist, simulated registry, risk score `40×critical + 15×warn`. Gemini extraction not built. |
| 9 Scoring | Built | Unchanged model. LLM still does not set numbers. |
| 10 Credit logic | Partial | Existing DSCR (real installments and household costs) kept. Spec names are env aliases. Triangulation and pillars are display-only. Spec confidence weights are shown beside the existing gate. Below 60% still means further verification. |
| 11 Workflows | Partial | Flag off matches the old one-step decision. Flag on: officer proposes, checker executes. |
| 12 Alerts | Partial | Early warnings now use Info (due within 3 days), Warning (overdue 1–14 days, partial, late, score drop of 50+), and Critical (overdue beyond 14 days, rescored DSCR under the high-risk threshold). Acknowledge is unchanged. |
| 13 Ledger | Roadmap | Not built. A simulated wallet link (demo) stores provider, masked last four, and an HMAC, then rescores. No real wallet API and no money movement. |
| 14 Fairness | Built | Unchanged. Document outcomes by group not built. |
| 15 Screens | Partial | Approvals queue and detail, document upload on the file, manager sign-in. `/documents/:id` reviews a file. `/admin/security` lists denied attempts and blocklist HMAC prefixes. |
| 16 API | Partial | Approval, document, wallet-link, and `GET /api/security-events` routes exist. `PATCH /api/auth/me` and `/extract-document` do not. |
| 17 Edge cases | Partial | `npm run test:edge`, plus smoke in both flag modes. Not every repayment and chain case has a new test. |
| 18 Build order | Done for this pass | P0 was already in the repo. M1, D1, TRI landed. D2 Gemini extraction skipped. |
| 19 Agent rules | Built | No secrets committed. Simulated registry is labelled. Records are not deleted. |

## Decisions where the spec and the repo disagreed

Logged here instead of stopping.

1. Keep the stronger DSCR: cash flow is revenue minus business and household costs, and debt service is existing installments plus the new EMI. The spec’s `existingDebt / 12` is not used. The scoring service and the API both read `DSCR_HIGH_RISK_BELOW` / `DSCR_COMFORTABLE_ABOVE` first and `DSCR_HIGH_RISK` / `DSCR_COMFORTABLE` when the spec name is unset.
2. Data confidence below 60% still forces “Further verification required”. The displayed breakdown uses the spec weights (25/15/15/15/10/10/10) and does not replace that gate.
3. Seeded files FIN-1002 and FIN-1006 stay on their references. With document checks on, seeded files are marked verified so the demo can still propose them. A new application starts incomplete.
4. Gemini document extraction is skipped. Uploads are flagged `LOW_OCR_CONFIDENCE` with source `none`.
5. Status tags that said path, what-if, fairness, landing, and public verify were still to build were ignored. Those screens already exist.
