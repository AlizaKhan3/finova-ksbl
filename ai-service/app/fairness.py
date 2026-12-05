"""Fairness report.

Gender, religion, ethnicity, and city are not model inputs. The paired check
attaches a gender label to one fixed file and scores it twice. The score cannot
move, because featurize() never reads that label.

The cohort draws finances at random and assigns gender independently, then
scores only the finances. Any remaining gap is sampling noise, not a gender weight.
"""

from __future__ import annotations

import numpy as np

from app.model import FEATURES, score_application

EXCLUDED = ["gender", "religion", "ethnicity", "city / location", "CNIC", "phone"]
_CACHE = None


def _profile(rng: np.random.Generator) -> dict:
    income = float(rng.uniform(22000, 140000))
    return {
        "monthlyIncome": round(income),
        "incomeStability": round(float(rng.uniform(30, 95))),
        "monthlyExpenses": round(income * float(rng.uniform(0.35, 0.85))),
        "mobileWalletTransactions": int(rng.integers(2, 60)),
        "mobileWalletVolume": round(float(rng.uniform(8000, 200000))),
        "utilityOnTimeRate": round(float(rng.uniform(40, 98))),
        "existingDebt": round(float(rng.uniform(0, 40000))),
        "pastRepaymentScore": round(float(rng.uniform(30, 95))),
        "dependents": int(rng.integers(0, 6)),
        "businessAgeMonths": int(rng.integers(4, 96)),
        "loanAmount": round(income * float(rng.uniform(1.2, 4.5))),
        "tenureMonths": int(rng.choice([6, 12, 18, 24])),
        "businessType": str(rng.choice(["tailoring", "retail", "food", "transport", "livestock", "agriculture", "services"])),
    }


def _summarize(rows: list[dict]) -> list[dict]:
    groups = []
    for label in ("woman", "man"):
        subset = [row for row in rows if row["gender"] == label]
        scores = [row["score"] for row in subset]
        low = [row for row in subset if row["score"] >= 700]
        groups.append(
            {
                "gender": label,
                "count": len(subset),
                "averageScore": round(sum(scores) / len(scores), 1) if scores else None,
                "lowRiskRate": round(len(low) / len(subset), 3) if subset else None,
            }
        )
    return groups


def _ratio(values: list[float | None]) -> float | None:
    nums = [float(value) for value in values if value is not None]
    if len(nums) < 2 or max(nums) == 0:
        return None
    return round(min(nums) / max(nums), 3)


def fairness_report() -> dict:
    global _CACHE
    if _CACHE is not None:
        return _CACHE

    fixed = {
        "monthlyIncome": 52000,
        "incomeStability": 58,
        "monthlyExpenses": 34000,
        "mobileWalletTransactions": 20,
        "mobileWalletVolume": 48000,
        "utilityOnTimeRate": 71,
        "existingDebt": 18000,
        "pastRepaymentScore": 63,
        "dependents": 3,
        "businessAgeMonths": 18,
        "loanAmount": 110000,
        "tenureMonths": 12,
        "businessType": "transport",
    }
    as_woman = score_application({**fixed, "gender": "woman", "religion": "omitted", "city": "Lahore"})
    as_man = score_application({**fixed, "gender": "man", "religion": "omitted", "city": "Karachi"})

    rng = np.random.default_rng(7)
    rows = []
    for _ in range(400):
        profile = _profile(rng)
        scored = score_application(profile)
        rows.append({"gender": str(rng.choice(["woman", "man"])), "score": scored["score"]})
    groups = _summarize(rows)
    report = {
        "excludedFromModel": EXCLUDED,
        "modelFeatures": [key for key, _label in FEATURES],
        "pairedCheck": {
            "note": "The same finances were scored with a gender label attached. The model never reads that label, so the scores match.",
            "scoreWhenLabeledWoman": as_woman["score"],
            "scoreWhenLabeledMan": as_man["score"],
            "gap": as_woman["score"] - as_man["score"],
        },
        "syntheticCohort": {
            "rows": 400,
            "assignment": "Gender is assigned at random, independently of the finances, and is not passed to the model.",
            "groups": groups,
            "averageScoreDisparityRatio": _ratio([group["averageScore"] for group in groups]),
            "lowRiskRateDisparityRatio": _ratio([group["lowRiskRate"] for group in groups]),
            "definition": "Disparity ratio is the lower group figure divided by the higher one. 1.00 means the groups match.",
        },
        "officerDecides": "A human loan officer makes the final decision. The score is decision support.",
    }
    _CACHE = report
    return report
