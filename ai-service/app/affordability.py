"""Cash-flow affordability for an existing earner.

DSCR = cash flow available for debt / total loan payments.
Cash flow available for debt is business revenue minus business expenses minus
household expenses, before debt service. Total loan payments are the existing
monthly installments plus the proposed EMI.

Thresholds (env). Spec names win when both a spec name and its alias are set:
  DSCR_HIGH_RISK_BELOW or DSCR_HIGH_RISK           below this is high risk (default 1.2)
  DSCR_COMFORTABLE_ABOVE or DSCR_COMFORTABLE       above this is comfortable (default 1.5)
  EXPANSION_HAIRCUT  share shaved off projected revenue (default 0.4)
  EXPANSION_PROVEN_WEIGHT  share of blended cash flow that must be proven (default 0.75)
"""

from __future__ import annotations

import os


def _num(raw: dict, *keys: str, default: float = 0.0) -> float:
    for key in keys:
        if raw.get(key) is not None and raw.get(key) != "":
            try:
                return float(raw.get(key))
            except (TypeError, ValueError):
                continue
    return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except ValueError:
        return default


def _env_float_first(names: tuple[str, ...], default: float) -> float:
    """First set name wins. Callers pass spec names before older aliases."""
    for name in names:
        raw = os.getenv(name)
        if raw is None or str(raw).strip() == "":
            continue
        try:
            return float(raw)
        except ValueError:
            continue
    return default


def thresholds() -> tuple[float, float]:
    high = _env_float_first(("DSCR_HIGH_RISK_BELOW", "DSCR_HIGH_RISK"), 1.2)
    comfort = _env_float_first(("DSCR_COMFORTABLE_ABOVE", "DSCR_COMFORTABLE"), 1.5)
    if comfort < high:
        comfort = high
    return high, comfort


def emi(principal: float, annual_rate: float, months: int) -> float:
    if principal <= 0 or months <= 0:
        return 0.0
    monthly = annual_rate / 100 / 12
    if monthly == 0:
        return principal / months
    growth = (1 + monthly) ** months
    return principal * monthly * growth / (growth - 1)


def loan_from_emi(installment: float, annual_rate: float, months: int) -> float:
    if installment <= 0 or months <= 0:
        return 0.0
    monthly = annual_rate / 100 / 12
    if monthly == 0:
        return installment * months
    growth = (1 + monthly) ** months
    return installment * (growth - 1) / (monthly * growth)


def parts(raw: dict) -> dict:
    revenue = max(_num(raw, "monthlyRevenue", "monthlyIncome"), 0.0)
    if raw.get("businessExpenses") is not None or raw.get("householdExpenses") is not None:
        business = max(_num(raw, "businessExpenses"), 0.0)
        household = max(_num(raw, "householdExpenses"), 0.0)
    else:
        combined = max(_num(raw, "monthlyExpenses"), 0.0)
        business = round(combined * 0.7, 2)
        household = round(combined - business, 2)
    existing = max(_num(raw, "existingMonthlyInstallments"), 0.0)
    rate = _num(raw, "annualInterestRate", default=_env_float("AFFORDABILITY_RATE", 24))
    principal = max(_num(raw, "loanAmount"), 0.0)
    months = int(_num(raw, "tenureMonths", default=12))
    proposed = emi(principal, rate, months)
    available = revenue - business - household
    total_payments = existing + proposed
    if total_payments <= 0:
        dscr = None
    else:
        dscr = available / total_payments
    return {
        "monthlyRevenue": round(revenue, 2),
        "businessExpenses": round(business, 2),
        "householdExpenses": round(household, 2),
        "existingMonthlyInstallments": round(existing, 2),
        "annualInterestRate": rate,
        "tenureMonths": months,
        "operatingCashFlow": round(available, 2),
        "netCashFlow": round(available - existing, 2),
        "proposedEmi": round(proposed, 2),
        "totalLoanPayments": round(total_payments, 2),
        "dscr": None if dscr is None else round(dscr, 2),
    }


def policy_for(dscr: float | None) -> tuple[str, str]:
    if dscr is None:
        return "review", "Review"
    high, comfort = thresholds()
    if dscr < high:
        # Low DSCR is about the loan, not the person: flag it and route to a human, never auto-decline.
        return "high_risk", "Review"
    if dscr <= comfort:
        return "review", "Review"
    return "comfortable", "Approve"


def affordability_report(raw: dict) -> dict:
    row = parts(raw)
    high, comfort = thresholds()
    dscr = row["dscr"]
    band, recommendation = policy_for(dscr)
    room = row["operatingCashFlow"] / comfort - row["existingMonthlyInstallments"] if comfort else 0
    max_emi = round(max(0.0, room), 2)
    max_loan = round(loan_from_emi(max_emi, row["annualInterestRate"], row["tenureMonths"]), 2)
    if dscr is None:
        headline = "DSCR is not defined because there is no loan payment to compare."
    else:
        headline = f"DSCR {dscr:.2f} — can afford Rs {max_emi:,.0f}/month"
    return {
        **row,
        "band": band,
        "recommendation": recommendation,
        "highRiskBelow": high,
        "comfortableAbove": comfort,
        "maxAffordableEmi": max_emi,
        "maxAffordableLoan": max_loan,
        "headline": headline,
        "flag": "DSCR_HIGH_RISK" if band == "high_risk" else None,
        "suggestion": (
            f"DSCR is below {high}. Consider a smaller loan (up to Rs {max_loan:,.0f} at this tenure) or a longer tenure."
            if band == "high_risk" else None
        ),
        "dscrForModel": 0.0 if dscr is None else float(min(4.0, max(0.0, dscr))),
    }


def expansion_report(raw: dict, afford: dict | None = None) -> dict | None:
    block = raw.get("expansion") or None
    if not block:
        return None
    if hasattr(block, "model_dump"):
        block = block.model_dump()
    projected = max(float(block.get("projectedMonthlyRevenue") or 0), 0)
    rent = max(float(block.get("rent") or 0), 0)
    salaries = max(float(block.get("salaries") or 0), 0)
    utilities = max(float(block.get("utilities") or 0), 0)
    setup = max(float(block.get("setupCost") or 0), 0)
    if projected == 0 and setup == 0 and rent == 0:
        return None
    base = afford or affordability_report(raw)
    haircut = _env_float("EXPANSION_HAIRCUT", 0.4)
    proven_weight = _env_float("EXPANSION_PROVEN_WEIGHT", 0.75)
    proven_weight = min(1.0, max(0.0, proven_weight))
    conservative = projected * (1 - haircut)
    expansion_costs = rent + salaries + utilities
    surplus = conservative - expansion_costs
    break_even = None if surplus <= 0 else round(setup / surplus, 1)
    blended = proven_weight * base["operatingCashFlow"] + (1 - proven_weight) * max(surplus, 0)
    payments = base["totalLoanPayments"]
    blended_dscr = None if payments <= 0 else round(blended / payments, 2)
    band, recommendation = policy_for(blended_dscr)
    return {
        "projectedMonthlyRevenue": round(projected, 2),
        "haircut": haircut,
        "conservativeRevenue": round(conservative, 2),
        "rent": round(rent, 2),
        "salaries": round(salaries, 2),
        "utilities": round(utilities, 2),
        "expansionCosts": round(expansion_costs, 2),
        "setupCost": round(setup, 2),
        "monthlySurplus": round(surplus, 2),
        "breakEvenMonths": break_even,
        "provenOperatingCashFlow": base["operatingCashFlow"],
        "provenWeight": proven_weight,
        "blendedCashFlow": round(blended, 2),
        "blendedDscr": blended_dscr,
        "band": band,
        "recommendation": recommendation,
        "headline": (
            "Projections do not cover monthly costs after the haircut."
            if surplus <= 0
            else f"Break-even in {break_even} months. Blended DSCR {blended_dscr}."
        ),
    }
