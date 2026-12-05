# Prior art

A two-minute look at public microfinance software, mostly from GitHub topic searches around microfinance, SACCO, and group lending. Nothing here was copied. The gap is what FINOVA is for.

| Repo | What it already does well | What it does not do |
| --- | --- | --- |
| [apache/fineract](https://github.com/apache/fineract) (Apache-2.0), as used by [tfastdigital/tfast-sacco](https://github.com/tfastdigital/tfast-sacco) | Loan products, group cycles, PAR, accounting, SMS reminders, teller roles | A score the officer can argue with. No path to a better file. The audit log is a database table, not a hash a donor can check |
| [KuroStack/core-banking-platform](https://github.com/KuroStack/core-banking-platform) | Cooperative accounts, EMI schedules, overdue reminders, an audit trail with user and IP | Same core-banking shape. Reminders fire. They do not explain a decline or show which bill would move the score |
| [siddhantkore/Chit-Fund-Software](https://github.com/siddhantkore/Chit-Fund-Software) | Chit groups, auctions, loan tracking, payment-due notifications | Group operations, not an individual cash-flow file. No Urdu explanation, no DSCR, no public verifier |
| [m-falme/ChamaPay](https://github.com/m-falme/ChamaPay) (MIT) | USSD and SMS for a savings group, loan votes, reminders when the SMS key is missing it still logs them | Majority vote is the decision. There is no model, no feature contributions, and no tamper check |
| [imranbru99/microfinance-loan-management-system](https://github.com/imranbru99/microfinance-loan-management-system) | Groups, collections, field officers, Docker | Operations software. The decision is still whatever the officer typed |

Ideas worth borrowing later, not in this build: named loan products (declining vs flat, grace, penalty), group or center lending, and repayment reminders by SMS. Those are how an MFI runs the book after the decision. FINOVA is the decision file: why this score, what would change it, whether the cash flow can carry the EMI, and a hash that still matches after the spreadsheet is gone.
