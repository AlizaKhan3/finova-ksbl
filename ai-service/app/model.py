"""Explainable credit model.

Trains a logistic regression on a synthetic microfinance book the first time
the service starts, then caches it. Labels are generated from a known risk
process so the coefficients stay readable. This is not a bureau model.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import joblib
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.affordability import affordability_report

MODEL_VERSION = "finova-lr-2"
BUNDLED_MODEL_PATH = Path(__file__).resolve().parents[1] / "model" / "credit_model.joblib"
# Serverless filesystems are read-only outside /tmp, so cache the trained model there when needed.
MODEL_PATH = Path(os.environ["MODEL_PATH"]) if os.environ.get("MODEL_PATH") else (
    Path("/tmp/finova/credit_model.joblib") if os.environ.get("VERCEL") else BUNDLED_MODEL_PATH
)

BUSINESS_PRIOR = {
    "agriculture": 0.35,
    "livestock": 0.25,
    "transport": 0.15,
    "food": 0.05,
    "other": 0.0,
    "retail": -0.10,
    "services": -0.15,
    "tailoring": -0.20,
}

# key, human label. Order is the model column order.
FEATURES = [
    ("monthly_income", "Monthly income"),
    ("income_stability", "Income stability"),
    ("expense_ratio", "Spending vs income"),
    ("wallet_transactions", "Mobile wallet activity"),
    ("wallet_volume_log", "Mobile wallet volume"),
    ("utility_on_time", "Utility bill history"),
    ("debt_to_income", "Existing debt vs income"),
    ("past_repayment", "Past repayment"),
    ("dependents", "Dependents"),
    ("business_age_months", "Time in business"),
    ("loan_to_income", "Loan size vs income"),
    ("tenure_months", "Requested tenure"),
    ("business_prior", "Business type"),
    ("dscr", "DSCR"),
]

_BUNDLE = None


def featurize(raw: dict) -> tuple[np.ndarray, list[dict]]:
    income = max(float(raw.get("monthlyIncome") or 0), 1.0)
    expenses = max(float(raw.get("monthlyExpenses") or 0), 0.0)
    debt = max(float(raw.get("existingDebt") or 0), 0.0)
    loan = max(float(raw.get("loanAmount") or 0), 0.0)
    volume = max(float(raw.get("mobileWalletVolume") or 0), 0.0)
    business = str(raw.get("businessType") or "other").lower()
    prior = BUSINESS_PRIOR.get(business, 0.0)
    afford = affordability_report(raw)

    derived = {
        "monthly_income": income,
        "income_stability": float(raw.get("incomeStability") or 0),
        "expense_ratio": expenses / income,
        "wallet_transactions": float(raw.get("mobileWalletTransactions") or 0),
        "wallet_volume_log": float(np.log10(volume + 1.0)),
        "utility_on_time": float(raw.get("utilityOnTimeRate") or 0),
        "debt_to_income": debt / income,
        "past_repayment": float(raw.get("pastRepaymentScore") or 0),
        "dependents": float(raw.get("dependents") or 0),
        "business_age_months": float(raw.get("businessAgeMonths") or 0),
        "loan_to_income": loan / income,
        "tenure_months": float(raw.get("tenureMonths") or 0),
        "business_prior": prior,
        "dscr": afford["dscrForModel"],
    }
    displays = {
        "monthly_income": _pkr(income),
        "income_stability": f"{derived['income_stability']:.0f} / 100",
        "expense_ratio": f"{derived['expense_ratio'] * 100:.0f}% of income",
        "wallet_transactions": f"{derived['wallet_transactions']:.0f} transfers / month",
        "wallet_volume_log": f"{_pkr(volume)} / month",
        "utility_on_time": f"{derived['utility_on_time']:.0f}% on time",
        "debt_to_income": f"{derived['debt_to_income'] * 100:.0f}% of monthly income",
        "past_repayment": f"{derived['past_repayment']:.0f} / 100",
        "dependents": f"{derived['dependents']:.0f}",
        "business_age_months": _months(derived["business_age_months"]),
        "loan_to_income": f"{derived['loan_to_income']:.1f}× monthly income",
        "tenure_months": f"{derived['tenure_months']:.0f} months",
        "business_prior": business.replace("_", " "),
        "dscr": f"{afford['dscr']:.2f}" if afford["dscr"] is not None else "n/a",
    }
    vector = np.array([[derived[key] for key, _ in FEATURES]], dtype=float)
    meta = [
        {"key": key, "label": label, "value": derived[key], "display": displays[key]}
        for key, label in FEATURES
    ]
    return vector, meta


def _pkr(amount: float) -> str:
    return f"PKR {amount:,.0f}"


def _months(value: float) -> str:
    months = int(round(value))
    if months < 12:
        return "1 month" if months == 1 else f"{months} months"
    years, rest = divmod(months, 12)
    year_word = "year" if years == 1 else "years"
    if rest == 0:
        return f"{years} {year_word}"
    month_word = "month" if rest == 1 else "months"
    return f"{years} {year_word} {rest} {month_word}"


def _train() -> dict:
    rng = np.random.default_rng(42)
    n = 5000
    income = rng.uniform(18000, 180000, n)
    stability = rng.uniform(20, 100, n)
    expense_ratio = rng.uniform(0.28, 0.95, n)
    wallet_tx = rng.uniform(0, 70, n)
    wallet_log = rng.uniform(3.2, 5.6, n)
    utility = rng.uniform(25, 100, n)
    dti = rng.uniform(0.0, 0.85, n)
    past = rng.uniform(15, 100, n)
    dependents = rng.integers(0, 8, n).astype(float)
    age = rng.uniform(1, 120, n)
    lti = rng.uniform(0.5, 7.5, n)
    tenure = rng.choice([3, 6, 9, 12, 18, 24], n).astype(float)
    types = np.array(list(BUSINESS_PRIOR))
    prior = np.array([BUSINESS_PRIOR[t] for t in rng.choice(types, n)])
    business_exp = income * rng.uniform(0.3, 0.7, n)
    household_exp = income * rng.uniform(0.08, 0.25, n)
    existing_pay = income * rng.uniform(0.0, 0.12, n)
    monthly_rate = 0.24 / 12
    growth = (1 + monthly_rate) ** tenure
    installment = (lti * income) * monthly_rate * growth / (growth - 1)
    dscr = np.clip((income - business_exp - household_exp) / np.maximum(existing_pay + installment, 1), 0, 4)
    x = np.column_stack(
        [
            income,
            stability,
            expense_ratio,
            wallet_tx,
            wallet_log,
            utility,
            dti,
            past,
            dependents,
            age,
            lti,
            tenure,
            prior,
            dscr,
        ]
    )
    means = x.mean(axis=0)
    stds = x.std(axis=0) + 1e-6
    z = (x - means) / stds
    weights = np.array(
        [0.32, 0.48, -0.62, 0.22, 0.18, 0.42, -0.55, 0.58, -0.18, 0.24, -0.46, -0.08, -0.28, 0.55]
    )
    logit = z @ weights + 0.35 + rng.normal(0, 0.45, n)
    probability = 1 / (1 + np.exp(-logit))
    y = rng.binomial(1, probability)

    index = rng.permutation(n)
    split = 4000
    train_idx, test_idx = index[:split], index[split:]
    pipeline = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(max_iter=500, random_state=42)),
        ]
    )
    pipeline.fit(x[train_idx], y[train_idx])
    good_index = list(pipeline.named_steps["clf"].classes_).index(1)
    holdout = pipeline.predict_proba(x[test_idx])[:, good_index]
    auc = float(roc_auc_score(y[test_idx], holdout))
    bundle = {
        "pipeline": pipeline,
        "version": MODEL_VERSION,
        "metrics": {
            "holdoutAuc": round(auc, 3),
            "trainRows": int(split),
            "holdoutRows": int(n - split),
            "positiveRate": round(float(y.mean()), 3),
        },
    }
    try:
        MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(bundle, MODEL_PATH)
    except OSError:
        pass  # read-only filesystem: keep the in-memory bundle
    return bundle


def get_bundle() -> dict:
    global _BUNDLE
    if _BUNDLE is not None:
        return _BUNDLE
    for candidate in (MODEL_PATH, BUNDLED_MODEL_PATH):
        if not candidate.exists():
            continue
        try:
            loaded = joblib.load(candidate)
            if loaded.get("version") == MODEL_VERSION:
                _BUNDLE = loaded
                return _BUNDLE
        except Exception:
            pass
    _BUNDLE = _train()
    return _BUNDLE


def _band(score: int) -> tuple[str, str]:
    if score >= 700:
        return "Low", "Approve"
    if score >= 540:
        return "Medium", "Review"
    return "High", "Decline"


def score_application(raw: dict) -> dict:
    # Protected attributes are dropped even if a caller attaches them.
    raw = {
        key: value
        for key, value in raw.items()
        if key not in {"gender", "auditGender", "religion", "ethnicity", "city", "cnic", "phone", "includePath", "explain"}
    }
    bundle = get_bundle()
    pipeline = bundle["pipeline"]
    vector, meta = featurize(raw)
    good_index = list(pipeline.named_steps["clf"].classes_).index(1)
    probability = float(pipeline.predict_proba(vector)[0, good_index])
    probability = min(max(probability, 0.01), 0.99)
    score = int(round(300 + 600 * probability))
    score = min(max(score, 300), 900)
    band, recommendation = _band(score)

    scaler = pipeline.named_steps["scaler"]
    classifier = pipeline.named_steps["clf"]
    scaled = scaler.transform(vector)[0]
    contributions = scaled * classifier.coef_[0]
    total = float(np.abs(contributions).sum()) or 1.0
    factors = []
    for item, contribution in zip(meta, contributions):
        value = float(contribution)
        if value > 0.02:
            direction = "supports"
        elif value < -0.02:
            direction = "weakens"
        else:
            direction = "neutral"
        factors.append(
            {
                **item,
                "value": round(float(item["value"]), 4),
                "contribution": round(value, 4),
                "direction": direction,
                "impactPct": round(abs(value) / total * 100, 1),
            }
        )
    factors.sort(key=lambda row: abs(row["contribution"]), reverse=True)
    return {
        "score": score,
        "probabilityGood": round(probability, 4),
        "riskBand": band,
        "recommendation": recommendation,
        "factors": factors,
        "modelVersion": MODEL_VERSION,
        "metrics": bundle["metrics"],
    }


def model_card() -> dict:
    bundle = get_bundle()
    return {
        "version": bundle["version"],
        "algorithm": "L2 logistic regression on standardized features",
        "trainedOn": "Synthetic Pakistani microfinance applications. Labels follow a known risk process plus noise.",
        "notUsed": ["gender", "religion", "ethnicity", "city / location", "CNIC", "phone"],
        "metrics": bundle["metrics"],
        "features": [label for _, label in FEATURES],
        "scoreRange": [300, 900],
        "bands": {"Low": "700-900, recommendation Approve", "Medium": "540-699, recommendation Review", "High": "300-539, recommendation Decline"},
    }


if __name__ == "__main__":
    card = model_card()
    print(json.dumps(card, indent=2))
