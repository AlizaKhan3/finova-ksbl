# Judge questions

**Is this trained on real borrowers?**
No. `finova-lr-2` is a logistic regression trained on synthetic applications. The score card says so. Holdout AUC is about 0.81 on those synthetic labels.

**Does the language model decide?**
No. Gemini, or the template when there is no key, only writes sentences around numbers the scorer already computed. If the call fails, the template is used and the badge says Template. The score does not change.

**What is on Solana?**
Only `FINOVA|v1|<event>|<id>|<sha256>`. Name, CNIC, phone, city, and amounts stay in MongoDB. `/verify` shows hashes. The public devnet faucet currently returns 410, so this demo anchors locally until someone funds a wallet at faucet.solana.com and presses Re-anchor mock events.

**How do you catch an edit?**
Verify rebuilds the canonical JSON from the live row and compares the hash with the anchor. Tamper test adds Rs 500 to the loan amount and does not update the hash, so the check turns tampered. Restore puts the amount back.

**Why not just use a bureau or a wallet lender?**
A bureau score and a wallet score are a number. They do not show the factors, a path (FIN-1006 moves about 696 → 818), DSCR, or a hash a donor can recompute. Open-source core-banking systems already do products, groups, PAR, and SMS reminders. They still leave the reason in the officer’s head.
