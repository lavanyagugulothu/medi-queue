"""Gemini integration (backend only). Gemini EXPLAINS the facts we supply; it never triages, diagnoses or recommends treatment."""
import json
import logging
import re
from pydantic import BaseModel, ValidationError
from ..config import GEMINI_API_KEY, GEMINI_MODEL

log = logging.getLogger("technova.gemini")
DISCLAIMER = ("Simulated decision-support output. Not a diagnosis or treatment recommendation. "
              "Qualified clinical staff retain all decisions.")

SYSTEM = """You write short documentation notes inside a hackathon decision-support demo (all patients are simulated).
RULES: Use ONLY the facts in the JSON input. Never invent, estimate or assume missing readings; 'Not recorded' means UNKNOWN, not normal.
Do not diagnose, name likely conditions, recommend treatment or medication, or compute any triage score.
Separate observed facts from interpretation: interpretations must use hedged wording such as 'may warrant' or 'appears'.
State that qualified staff must review. Keep every field concise (max ~2 sentences / short phrases).
Return JSON only with keys: patient_summary (string), concerning_observations (array of strings),
missing_information (array of strings), reason_for_staff_review (string), suggested_reassessment_attention (string),
safety_disclaimer (string)."""

BANNED = re.compile(r"(suffering from|diagnosed with|likely (has|have|suffer)|consistent with (a|an) |prescrib|administer|"
                    r"start (oxygen|antibiotics|medication)|give (him|her|them) )", re.I)


class Explanation(BaseModel):
    patient_summary: str
    concerning_observations: list[str]
    missing_information: list[str]
    reason_for_staff_review: str
    suggested_reassessment_attention: str
    safety_disclaimer: str = DISCLAIMER


def configured() -> bool:
    return bool(GEMINI_API_KEY)


def template_explanation(ctx: dict) -> dict:
    """Deterministic fallback built only from supplied facts (used when Gemini is unavailable)."""
    who = f"{ctx['age']}-year-old" if ctx.get("age") is not None else "Age-unknown"
    obs = ctx["rule_flags"] + ctx["significant_changes"]
    return Explanation(
        patient_summary=f"{who} simulated patient presenting with: {ctx['chief_complaint'] or 'complaint not recorded'}.",
        concerning_observations=obs or ["No configured review thresholds crossed by the readings available."],
        missing_information=ctx["missing_vitals"] or ["None of the six tracked vital signs is missing."],
        reason_for_staff_review="; ".join(ctx["review_reasons"]) or "Routine review by staff.",
        suggested_reassessment_attention=("Staff may wish to re-measure: " + ", ".join(ctx["missing_vitals"]) + "." if ctx["missing_vitals"]
                                          else "Repeat observations per local staff judgement."),
        safety_disclaimer=DISCLAIMER).model_dump()


def _parse(text: str) -> dict:
    text = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    data = Explanation(**json.loads(text)).model_dump()
    data["safety_disclaimer"] = DISCLAIMER  # fixed server-side; the model cannot weaken it
    body = " ".join([data["patient_summary"], data["reason_for_staff_review"], data["suggested_reassessment_attention"],
                     *data["concerning_observations"], *data["missing_information"]])
    if BANNED.search(body):
        raise ValueError("response failed safety validation (diagnosis/treatment wording)")
    return data


def generate(ctx: dict, allow_gemini: bool = True) -> tuple[dict, dict]:
    """Returns (content, meta). meta = {source, model, error}. Never raises."""
    if not allow_gemini:
        return template_explanation(ctx), {"source": "fallback", "model": "template", "error": None}
    if not configured():
        return template_explanation(ctx), {"source": "fallback", "model": "template", "error": "GEMINI_API_KEY not set - template explanation used"}
    try:
        from google import genai
        from google.genai import types
        client = genai.Client(api_key=GEMINI_API_KEY, http_options=types.HttpOptions(timeout=20000))
        resp = client.models.generate_content(
            model=GEMINI_MODEL, contents="Patient facts (JSON):\n" + json.dumps(ctx, ensure_ascii=False),
            config=types.GenerateContentConfig(system_instruction=SYSTEM, temperature=0.2, max_output_tokens=900,
                                               response_mime_type="application/json", response_schema=Explanation))
        return _parse(resp.text), {"source": "gemini", "model": GEMINI_MODEL, "error": None}
    except (ValidationError, ValueError, json.JSONDecodeError) as e:
        log.warning("Gemini response rejected: %s", type(e).__name__)
        return template_explanation(ctx), {"source": "fallback", "model": "template", "error": f"Gemini response rejected ({type(e).__name__}); template used"}
    except Exception as e:  # network, quota, auth ...
        log.warning("Gemini call failed: %s", type(e).__name__)
        return template_explanation(ctx), {"source": "fallback", "model": "template", "error": f"Gemini request failed ({type(e).__name__}); template used"}
