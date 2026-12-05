"""Data confidence: share of model weight sitting on verified inputs.

Evidence values are 'verified' or 'self_declared'. A factor counts as verified
only when every field it reads is verified. Loan size, tenure, dependents, and
business type are the request itself, not evidence, so they are left out.
"""

from __future__ import annotations

import os

FEATURE_FIELDS = {
    "monthly_income": ["monthlyRevenue"],
    "expense_ratio": ["businessExpenses", "householdExpenses"],
    "wallet_transactions": ["mobileWalletTransactions"],
    "wallet_volume_log": ["mobileWalletVolume"],
    "utility_on_time": ["utilityOnTimeRate"],
    "debt_to_income": ["existingDebt", "existingMonthlyInstallments"],
    "past_repayment": ["pastRepaymentScore"],
    "business_age_months": ["businessAgeMonths"],
    "dscr": ["monthlyRevenue", "businessExpenses", "householdExpenses", "existingMonthlyInstallments"],
}


def _status(evidence: dict, field: str) -> str:
    value = evidence.get(field)
    if isinstance(value, dict):
        value = value.get("status")
    if value == "verified":
        return "verified"
    return "self_declared"


def confidence_report(factors: list[dict], evidence: dict | None) -> dict:
    evidence = evidence or {}
    rows = []
    verified_weight = 0.0
    total_weight = 0.0
    for factor in factors:
        fields = FEATURE_FIELDS.get(factor.get("key"))
        if not fields:
            continue
        weight = abs(float(factor.get("contribution") or 0))
        verified = all(_status(evidence, field) == "verified" for field in fields)
        total_weight += weight
        if verified:
            verified_weight += weight
        rows.append(
            {
                "key": factor.get("key"),
                "label": factor.get("label"),
                "verified": verified,
                "fields": fields,
                "weight": round(weight, 4),
            }
        )
    percent = 0.0 if total_weight == 0 else round(100 * verified_weight / total_weight, 1)
    try:
        minimum = float(os.getenv("CONFIDENCE_MIN", "60"))
    except ValueError:
        minimum = 60.0
    unverified = [row["label"] for row in rows if not row["verified"]]
    return {
        "percent": percent,
        "minimum": minimum,
        "verifiedWeight": round(verified_weight, 4),
        "totalWeight": round(total_weight, 4),
        "factors": rows,
        "unverified": unverified,
        "sufficient": percent >= minimum,
    }
