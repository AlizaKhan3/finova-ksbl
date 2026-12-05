# FINOVA booth script

Six minutes. The desk is already seeded. Open http://127.0.0.1:4317.

Say this, then do the click.

1. **Borrower.** "Ayesha runs a tailoring shop in Karachi. She does not have a salary slip. She has income, bills, and a wallet history." Click **Enter as borrower**. Point at the overdue banner on FIN-1002.

2. **Score.** Open FIN-1002. "The score is about 885 out of 900, low risk. The bars are why. Green supported her. This is advice for the officer, not a yes by itself." Click **اردو**. "The same explanation is on the file in Urdu."

3. **New file.** **New application.** Purpose: "A steam iron and lining for wedding orders." **Submit and score.** "No Gemini key is set, so this paragraph is the template. Drop `GEMINI_API_KEY` in and the same screen calls Gemini. If the call fails, the template comes back."

4. **Officer.** Sign out. **Enter as loan officer.** Open Imran Ali, FIN-1006. "About 650, medium, review. He wants an engine overhaul. The model is asking for a person to look." Add a note: "Mechanic's quote matches the request." **Approve and disburse.**

5. **Schedule.** Open the loan. "Twelve installments, declining balance, 24% APR. Due dates start next month." Record today's payment on installment 1. "Paid inside the three-day grace, so it is on time."

6. **Anchor.** **Audit trail.** **Verify** the new submitted event. "Intact. We hashed the canonical JSON and stored it. Solana is local until we set a devnet key. The check still runs." **Tamper test.** "That adds 500 rupees to the application and does not touch the hash." **Verify** again. "Tampered." **Restore record.** **Verify.** "Intact."

7. **Override.** Open Zainab, FIN-1003. "High risk, recommendation decline, and the branch still approved a smaller seasonal loan. The note says it was a committee override. The score does not veto."

8. **Book.** Sign out. **Enter as admin.** Portfolio. "Disbursed, outstanding principal, share of due installments collected, and the mix of low, medium, and high."

If a judge asks for the chain: `cd server && npm run solana:setup`, paste `SOLANA_SECRET_KEY`, restart the API, submit one more application, and the new row has a devnet explorer link.
