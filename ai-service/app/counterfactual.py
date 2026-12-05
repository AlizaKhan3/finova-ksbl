"""Path to approval.

Every suggestion is a real second call to the trained model. Only one or two
inputs change. The score delta is whatever logistic regression returns.
"""

from __future__ import annotations

from app.model import score_application

TENURES = [3, 6, 9, 12, 18, 24]
BAND_RANK = {"High": 0, "Medium": 1, "Low": 2}


def path_to_approval(raw: dict, baseline: dict | None = None) -> dict:
    base = baseline or score_application(raw)
    candidates: list[dict] = []

    def consider(move_id: str, title: str, title_urdu: str, assumption: str, updates: dict) -> None:
        changed = {key: value for key, value in updates.items() if _differs(raw.get(key), value)}
        if not changed:
            return
        scored = score_application({**raw, **changed})
        delta = int(scored["score"]) - int(base["score"])
        if delta < 4:
            return
        candidates.append(
            {
                "id": move_id,
                "title": title,
                "titleUrdu": title_urdu,
                "assumption": assumption,
                "fromScore": int(base["score"]),
                "toScore": int(scored["score"]),
                "fromBand": base["riskBand"],
                "toBand": scored["riskBand"],
                "delta": delta,
                "crossesBand": BAND_RANK.get(scored["riskBand"], 0) > BAND_RANK.get(base["riskBand"], 0),
                "changes": [
                    {
                        "field": key,
                        "from": _plain(raw.get(key)),
                        "to": _plain(value),
                    }
                    for key, value in changed.items()
                ],
            }
        )

    utility = float(raw.get("utilityOnTimeRate") or 0)
    consider(
        "utility_3m",
        "Pay utility bills on time for 3 more months",
        "تین مزید مہینے بل وقت پر ادا کریں",
        "The on-time rate is treated as a 12-month window, so three more on-time months add 25 points, capped at 100.",
        {"utilityOnTimeRate": min(100, round(utility + 25))},
    )
    if utility < 98:
        consider(
            "utility_full",
            "Bring utility bills to fully on time",
            "تمام بل وقت پر ادا کریں",
            "Sets the on-time rate to 100 and leaves every other input unchanged.",
            {"utilityOnTimeRate": 100},
        )

    stability = float(raw.get("incomeStability") or 0)
    consider(
        "stability_quarter",
        "Keep monthly income this steady for another quarter",
        "ایک اور سہ ماہی آمدن اتنی ہی مستحکم رکھیں",
        "Adds 20 points of income stability, capped at 100.",
        {"incomeStability": min(100, round(stability + 20))},
    )

    past = float(raw.get("pastRepaymentScore") or 0)
    consider(
        "repayment_history",
        "Add 20 points of on-time repayment history",
        "بروقت ادائیگی کا 20 نمبر اور بنائیں",
        "Raises the past-repayment score by 20, capped at 100.",
        {"pastRepaymentScore": min(100, round(past + 20))},
    )

    expenses = float(raw.get("monthlyExpenses") or 0)
    if expenses > 1000:
        consider(
            "spend_15",
            "Lower monthly spending by 15%",
            "ماہانہ اخراجات 15 فیصد کم کریں",
            "Multiplies monthly expenses by 0.85. Income and the loan request stay the same.",
            {"monthlyExpenses": round(expenses * 0.85)},
        )

    debt = float(raw.get("existingDebt") or 0)
    if debt >= 2000:
        consider(
            "debt_half",
            "Pay down half of the existing debt",
            "موجودہ قرض کا آدھا ادا کریں",
            "Cuts existing debt by half before rescoring.",
            {"existingDebt": round(debt * 0.5)},
        )

    loan = float(raw.get("loanAmount") or 0)
    smaller = max(5000, round(loan * 0.8))
    consider(
        "smaller_loan",
        "Ask for 20% less",
        "20 فیصد کم رقم مانگیں",
        "Lowers the requested principal by 20%, with a floor of PKR 5,000.",
        {"loanAmount": smaller},
    )

    tenure = int(raw.get("tenureMonths") or 12)
    shorter = [item for item in TENURES if item < tenure]
    if shorter:
        nxt = shorter[-1]
        consider(
            "shorter_tenure",
            f"Shorten the loan to {nxt} months",
            f"قرض کی مدت {nxt} مہینے کریں",
            "Uses the next shorter tenure the desk offers. The amount stays the same.",
            {"tenureMonths": nxt},
        )

    wallet = float(raw.get("mobileWalletTransactions") or 0)
    consider(
        "wallet_activity",
        "Show about 10 more wallet transfers a month",
        "ہر مہینے تقریباً 10 مزید والیٹ ٹرانسفر دکھائیں",
        "Adds 10 monthly transfers, capped at 80.",
        {"mobileWalletTransactions": min(80, round(wallet + 10))},
    )

    age = float(raw.get("businessAgeMonths") or 0)
    consider(
        "six_more_months",
        "Keep the business going for 6 more months",
        "کاروبار مزید 6 مہینے چلائیں",
        "Adds 6 months to time in business and changes nothing else.",
        {"businessAgeMonths": round(age + 6)},
    )

    singles = sorted(candidates, key=lambda row: row["delta"], reverse=True)
    pair = _best_pair(raw, base, singles[:4])
    if pair:
        candidates.append(pair)

    ordered = sorted(
        candidates,
        key=lambda row: (row["crossesBand"], row["delta"]),
        reverse=True,
    )
    # Drop a pair if an identical single is already stronger, and keep ids unique.
    seen = set()
    moves = []
    for row in ordered:
        if row["id"] in seen:
            continue
        seen.add(row["id"])
        moves.append(row)
        if len(moves) == 4:
            break

    target = 700 if base["score"] < 700 else 900
    if base["score"] < 540:
        target = 540
    headline = "No small change the model rewards"
    if moves:
        lead = moves[0]
        headline = f"{lead['title']}: {lead['fromScore']} -> {lead['toScore']}"

    return {
        "currentScore": int(base["score"]),
        "currentBand": base["riskBand"],
        "targetScore": target,
        "moves": moves,
        "headline": headline,
        "method": "Each move is the trained logistic regression rescored with only the listed inputs changed.",
    }


def _best_pair(raw: dict, base: dict, singles: list[dict]) -> dict | None:
    best = None
    for i, left in enumerate(singles):
        for right in singles[i + 1 :]:
            fields = {change["field"] for change in left["changes"]} & {change["field"] for change in right["changes"]}
            if fields:
                continue
            updates = {}
            for change in left["changes"] + right["changes"]:
                updates[change["field"]] = change["to"]
            scored = score_application({**raw, **updates})
            delta = int(scored["score"]) - int(base["score"])
            if delta < max(left["delta"], right["delta"]) + 8:
                continue
            move = {
                "id": f"both_{left['id']}_{right['id']}",
                "title": f"{left['title']}, and {right['title'][:1].lower()}{right['title'][1:]}",
                "titleUrdu": f"{left['titleUrdu']}، اور {right['titleUrdu']}",
                "assumption": "Both changes are applied together. Every other input stays as filed.",
                "fromScore": int(base["score"]),
                "toScore": int(scored["score"]),
                "fromBand": base["riskBand"],
                "toBand": scored["riskBand"],
                "delta": delta,
                "crossesBand": BAND_RANK.get(scored["riskBand"], 0) > BAND_RANK.get(base["riskBand"], 0),
                "changes": left["changes"] + right["changes"],
            }
            if best is None or move["delta"] > best["delta"]:
                best = move
    return best


def _differs(current, proposed) -> bool:
    if isinstance(proposed, float) or isinstance(current, float):
        return abs(float(current or 0) - float(proposed)) >= 0.5
    return current != proposed


def _plain(value):
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, float):
        return round(value, 2)
    return value
