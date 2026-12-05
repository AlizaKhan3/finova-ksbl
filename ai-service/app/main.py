import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from app.explain import explain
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


@app.post("/assess")
async def assess(body: AssessIn) -> dict:
    result = score_application(body.model_dump())
    result["explanation"] = await explain(result)
    return result
