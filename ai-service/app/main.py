import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from app.affordability import affordability_report, expansion_report
from app.confidence import confidence_report
from app.counterfactual import path_to_approval
from app.explain import explain
from app.fairness import fairness_report
from app.model import model_card, score_application

app = FastAPI(title="FINOVA scoring", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class AssessIn(BaseModel):
    monthlyIncome: float = Field(ge=0)
    incomeStability: float = Field(ge=0, le=100)
    monthlyExpenses: float = Field(ge=0)
    mobileWalletTransactions: float = Field(ge=0)
    mobileWalletVolume: float = Field(ge=0)
    utilityOnTimeRate: float = Field(ge=0, le=100)
    existingDebt: float = Field(ge=0)
    pastRepaymentScore: float = Field(ge=0, le=100)
    dependents: float = Field(ge=0)
    businessAgeMonths: float = Field(ge=0)
    loanAmount: float = Field(ge=0)
    tenureMonths: float = Field(gt=0)
    businessType: str = "other"
    city: str | None = None
    purpose: str | None = None
    monthlyRevenue: float | None = None
    businessExpenses: float | None = None
    householdExpenses: float | None = None
    existingMonthlyInstallments: float = 0
    annualInterestRate: float = 24
    expansion: dict | None = None
    evidence: dict | None = None
    includePath: bool = True
    explain: bool = True


@app.on_event("startup")
def startup() -> None:
    card = model_card()
    print(f"FINOVA model {card['version']} ready, holdout AUC {card['metrics']['holdoutAuc']}")


@app.get("/")
def root() -> dict:
    return {"service": "finova-ai", "docs": "/docs", "health": "/health"}


@app.get("/health")
def health() -> dict:
    card = model_card()
    provider = (os.getenv("LLM_PROVIDER") or "gemini").strip().lower()
    if provider in {"openai", "openai-compatible"}:
        provider = "openai"
        configured = bool((os.getenv("OPENAI_API_KEY") or "").strip())
    else:
        provider = "gemini"
        configured = bool((os.getenv("GEMINI_API_KEY") or "").strip())
    return {
        "ok": True,
        "model": card["version"],
        "holdoutAuc": card["metrics"]["holdoutAuc"],
        "llmProvider": provider,
        "llmConfigured": configured,
    }


@app.get("/model")
def model() -> dict:
    return model_card()


def _worse(*labels: str) -> str:
    rank = {"Approve": 0, "Review": 1, "Further verification required": 2, "Decline": 3}
    return max(labels, key=lambda label: rank.get(label, 1))


def _desk_recommendation(result: dict) -> str:
    model = result.get("modelRecommendation") or result.get("recommendation") or "Review"
    afford = (result.get("affordability") or {}).get("recommendation") or "Review"
    blended = _worse(model, afford)
    confidence = result.get("dataConfidence") or {}
    if confidence and not confidence.get("sufficient", True):
        return _worse(blended, "Further verification required")
    return blended


@app.get("/fairness")
def fairness() -> dict:
    return fairness_report()


@app.post("/assess")
async def assess(body: AssessIn) -> dict:
    raw = body.model_dump()
    include_path = bool(raw.pop("includePath", True))
    explain_it = bool(raw.pop("explain", True))
    result = score_application(raw)
    result["affordability"] = affordability_report(raw)
    result["expansion"] = expansion_report(raw, result["affordability"])
    if raw.get("evidence"):
        result["dataConfidence"] = confidence_report(result["factors"], raw.get("evidence") or {})
    else:
        result["dataConfidence"] = None
    result["modelRecommendation"] = result["recommendation"]
    result["recommendation"] = _desk_recommendation(result)
    if include_path:
        result["pathToApproval"] = path_to_approval(raw, result)
    else:
        result["pathToApproval"] = None
    if explain_it:
        result["explanation"] = await explain(result)
        if result["pathToApproval"] is not None:
            result["pathToApproval"]["copy"] = {
                "english": result["explanation"].get("pathEnglish"),
                "urdu": result["explanation"].get("pathUrdu"),
                "source": result["explanation"].get("source"),
            }
    else:
        result["explanation"] = None
    return result
