"""Turn a score into plain language.

Gemini is the default provider. An OpenAI-compatible chat API is optional.
If the key is missing or the call fails, a template is used so the demo
never depends on a network credit.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

URDU_LABELS = {
    "monthly_income": "ماہانہ آمدن",
    "income_stability": "آمدن کا استحکام",
    "expense_ratio": "اخراجات کا تناسب",
    "wallet_transactions": "موبائل والیٹ کی سرگرمی",
    "wallet_volume_log": "والیٹ کا حجم",
    "utility_on_time": "بلوں کی بروقت ادائیگی",
    "debt_to_income": "موجودہ قرض",
    "past_repayment": "پرانی ادائیگی",
    "dependents": "زیر کفالت افراد",
    "business_age_months": "کاروبار کی مدت",
    "loan_to_income": "قرض کا حجم",
    "tenure_months": "قرض کی مدت",
    "business_prior": "کاروبار کی قسم",
}

URDU_BAND = {"Low": "کم خطرہ", "Medium": "درمیانہ خطرہ", "High": "زیادہ خطرہ"}


def _provider() -> str:
    value = (os.getenv("LLM_PROVIDER") or "gemini").strip().lower()
    if value in {"openai", "openai-compatible"}:
        return "openai"
    return "gemini"


def template(assessment: dict, source: str = "template", note: str = "") -> dict:
    factors = assessment.get("factors") or []
    tops = factors[:3]
    score = assessment.get("score")
    band = assessment.get("riskBand") or "Medium"
    recommendation = assessment.get("recommendation") or "Review"
    probability = float(assessment.get("probabilityGood") or 0)

    bits = []
    urdu_bits = []
    for factor in tops:
        label = factor.get("label") or factor.get("key")
        direction = factor.get("direction")
        if direction == "supports":
            bits.append(f"{label} supports repayment")
            urdu_bits.append(f"{URDU_LABELS.get(factor.get('key'), label)} درخواست کے حق میں ہے")
        elif direction == "weakens":
            bits.append(f"{label} raises the risk")
            urdu_bits.append(f"{URDU_LABELS.get(factor.get('key'), label)} خطرے کو بڑھاتا ہے")
        else:
            bits.append(f"{label} is neutral")
    factor_sentence = "; ".join(bits) if bits else "No single factor dominates"

    lender = (
        f"FINOVA scored this application {score} ({band} risk). "
        f"The model estimates a {probability:.0%} chance of satisfactory repayment "
        f"The score model recommends {assessment.get('modelRecommendation') or recommendation}. "
        f"After affordability and evidence, the desk recommendation is {recommendation}. "
        f"Largest factors: {factor_sentence}. "
        f"This is decision support for the loan officer. Branch policy and the interview still decide the loan. "
        f"The model was trained on synthetic data and does not use gender, religion, or CNIC."
    )
    afford = assessment.get("affordability") or {}
    if afford.get("headline"):
        lender += f" {afford['headline']}. Affordability policy: {afford.get('recommendation')}."
    expansion = assessment.get("expansion") or {}
    if expansion.get("headline"):
        lender += f" Expansion: {expansion['headline']}"
    confidence = assessment.get("dataConfidence") or {}
    if confidence:
        unverified = ", ".join(confidence.get("unverified") or []) or "none"
        lender += (
            f" Data confidence is {confidence.get('percent')}% "
            f"(verified evidence behind the model weight). Unverified: {unverified}."
        )

    if recommendation == "Further verification required":
        borrower_next = "Some of the figures are still only what you told us. A loan officer needs to check those before deciding."
        urdu_next = "کچھ اعداد ابھی صرف آپ کے بتائے ہوئے ہیں۔ فیصلے سے پہلے لون آفیسر ان کی تصدیق کرے گا۔"
    elif recommendation == "Approve":
        borrower_next = "The figures you shared support a loan. A loan officer will confirm the decision with you."
        urdu_next = "آپ کے بتائے ہوئے اعداد قرض کے حق میں ہیں۔ حتمی فیصلہ لون آفیسر آپ کے ساتھ کرے گا۔"
    elif recommendation == "Decline":
        borrower_next = (
            "These figures suggest this amount would be hard to repay. "
            "You can ask the branch about a smaller loan or a shorter tenure."
        )
        urdu_next = "یہ رقم واپس کرنا مشکل ہو سکتا ہے۔ آپ شاخ سے کم رقم یا کم مدت کے بارے میں پوچھ سکتے ہیں۔"
    else:
        borrower_next = "A loan officer will look at this application in person. The score is not a final yes or no."
        urdu_next = "لون آفیسر یہ درخواست خود دیکھے گا۔ یہ اسکور حتمی فیصلہ نہیں۔"

    borrower = f"Your score is {score} out of 900, which FINOVA reads as {band.lower()} risk. {borrower_next}"
    urdu_factors = "۔ ".join(urdu_bits)
    if urdu_factors:
        urdu_factors += "۔ "
    urdu = (
        f"آپ کا اسکور 900 میں سے {score} ہے، یعنی {URDU_BAND.get(band, band)}۔ "
        f"{urdu_factors}{urdu_next}"
    )
    path_copy = phrase_path(assessment.get("pathToApproval"))
    return {
        "lender": lender,
        "borrower": borrower,
        "borrowerUrdu": urdu.strip(),
        "pathEnglish": path_copy["english"],
        "pathUrdu": path_copy["urdu"],
        "source": source,
        "provider": _provider() if source == "llm" else "template",
        "note": note,
    }


def phrase_path(path: dict | None) -> dict:
    moves = (path or {}).get("moves") or []
    if not moves:
        return {
            "english": "The model did not find a small change that raises this score. A loan officer can still talk through a different amount.",
            "urdu": "ماڈل کو ایسی چھوٹی تبدیلی نہیں ملی جو اسکور بڑھا دے۔ لون آفیسر پھر بھی مختلف رقم پر بات کر سکتا ہے۔",
        }
    english_bits = [f"{move['title']}: {move['fromScore']} -> {move['toScore']}" for move in moves[:3]]
    urdu_bits = [f"{move.get('titleUrdu') or move['title']}: {move['fromScore']} سے {move['toScore']}" for move in moves[:3]]
    return {
        "english": "Each change was rescored by the model with every other figure left as filed. " + " ".join(english_bits) + ".",
        "urdu": "ہر تبدیلی ماڈل نے دوبارہ اسکور کی، باقی اعداد ویسے ہی رہے۔ " + "۔ ".join(urdu_bits) + "۔",
    }


def _prompt(assessment: dict) -> str:
    compact = [
        {
            "label": factor["label"],
            "display": factor["display"],
            "direction": factor["direction"],
            "impactPct": factor["impactPct"],
        }
        for factor in (assessment.get("factors") or [])[:6]
    ]
    payload = {
        "score": assessment.get("score"),
        "scoreRange": "300 to 900, higher is safer",
        "riskBand": assessment.get("riskBand"),
        "recommendation": assessment.get("recommendation"),
        "probabilityOfSatisfactoryRepayment": assessment.get("probabilityGood"),
        "topFactors": compact,
        "pathToApproval": [
            {
                "title": move.get("title"),
                "fromScore": move.get("fromScore"),
                "toScore": move.get("toScore"),
                "toBand": move.get("toBand"),
            }
            for move in ((assessment.get("pathToApproval") or {}).get("moves") or [])[:3]
        ],
    }
    return (
        "You explain microfinance credit scores for a Pakistani lender and for the borrower. "
        "Use only the JSON facts below. Do not invent numbers, policy, or collateral. "
        "Say the score is decision support, not a final decision. A human officer decides. "
        "Do not mention gender, religion, ethnicity, or city. "
        "Respond as JSON with keys lender, borrower, borrowerUrdu, pathEnglish, pathUrdu. "
        "lender: 90 to 130 words, for a loan officer, plain and specific. "
        "borrower: 60 to 90 words, simple English, respectful, no jargon. "
        "borrowerUrdu: the borrower text in simple Urdu. "
        "pathEnglish and pathUrdu: one short paragraph that phrases only the pathToApproval moves and their fromScore and toScore. "
        "Do not add a move that is not in the list, and do not change the scores.\n\n"
        f"{json.dumps(payload, ensure_ascii=False)}"
    )


def _parse_model_text(text: str, assessment: dict) -> dict:
    cleaned = (text or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:]
        cleaned = cleaned.strip()
    data = json.loads(cleaned)
    lender = str(data.get("lender") or "").strip()
    borrower = str(data.get("borrower") or "").strip()
    urdu = str(data.get("borrowerUrdu") or data.get("borrower_urdu") or "").strip()
    if not lender or not borrower:
        raise ValueError("LLM response missed lender or borrower text")
    fallback = template(assessment)
    return {
        "lender": lender,
        "borrower": borrower,
        "borrowerUrdu": urdu or fallback["borrowerUrdu"],
        "pathEnglish": str(data.get("pathEnglish") or "").strip() or fallback["pathEnglish"],
        "pathUrdu": str(data.get("pathUrdu") or "").strip() or fallback["pathUrdu"],
        "source": "llm",
        "provider": _provider(),
        "note": "",
    }


async def _gemini(assessment: dict) -> str:
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    model = (os.getenv("GEMINI_MODEL") or "gemini-2.0-flash").strip() or "gemini-2.0-flash"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    body = {
        "contents": [{"role": "user", "parts": [{"text": _prompt(assessment)}]}],
        "generationConfig": {"temperature": 0.3, "responseMimeType": "application/json"},
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(url, params={"key": key}, json=body)
        response.raise_for_status()
        data = response.json()
    return data["candidates"][0]["content"]["parts"][0]["text"]


async def _openai(assessment: dict) -> str:
    key = (os.getenv("OPENAI_API_KEY") or "").strip()
    base = (os.getenv("OPENAI_BASE_URL") or "https://api.openai.com/v1").strip().rstrip("/")
    model = (os.getenv("OPENAI_MODEL") or "gpt-4o-mini").strip() or "gpt-4o-mini"
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{base}/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "model": model,
                "temperature": 0.3,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": "You only reply with the JSON object requested."},
                    {"role": "user", "content": _prompt(assessment)},
                ],
            },
        )
        response.raise_for_status()
        data = response.json()
    return data["choices"][0]["message"]["content"]


async def explain(assessment: dict) -> dict:
    provider = _provider()
    try:
        if provider == "gemini":
            if not (os.getenv("GEMINI_API_KEY") or "").strip():
                return template(assessment, note="GEMINI_API_KEY is not set, so this text is a template.")
            text = await _gemini(assessment)
        else:
            if not (os.getenv("OPENAI_API_KEY") or "").strip():
                return template(assessment, note="OPENAI_API_KEY is not set, so this text is a template.")
            text = await _openai(assessment)
        return _parse_model_text(text, assessment)
    except Exception as exc:
        fallback = template(
            assessment,
            source="template_fallback",
            note=f"The language model did not respond ({exc.__class__.__name__}). This text is a template.",
        )
        return fallback
