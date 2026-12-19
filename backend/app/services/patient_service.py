import re
from sqlalchemy.orm import Session
from ..config import REASSESS_MINUTES
from ..models import VITAL_KEYS, Explanation, Observation, Override, Patient
from ..utils.time import iso, now
from . import audit_service as audit, gemini_service, ml_service
from . import prioritization_service as prio

LABELS = prio.LABELS


def vitals_of(o):
    return {k: getattr(o, k) for k in VITAL_KEYS} if o else None


def next_patient_id(db: Session) -> str:
    nums = [int(i[0][1:]) for i in db.query(Patient.patient_id).all() if re.fullmatch(r"P\d+", i[0])]
    return f"P{(max(nums) + 1) if nums else 1:03d}"


def effective_category(p: Patient) -> str:
    return p.override_category if p.override_status == "active" and p.override_category else p.suggested_category


def assess(db: Session, p: Patient, staff: str, trigger: str):
    """Recalculate automated fields. NEVER touches staff-confirmed override fields."""
    obs = p.observations
    cur = vitals_of(obs[-1]) if obs else {k: None for k in VITAL_KEYS}
    prev = vitals_of(obs[-2]) if len(obs) > 1 else None
    ml = ml_service.predict(cur, prev)
    res = prio.evaluate(cur, prev, f"{p.chief_complaint} {p.symptoms}", ml)
    old_sig, old_cat = p.ml_signal, p.suggested_category
    had_prior = p.last_reassessed_at is not None or len(obs) > 1
    p.ml_signal, p.ml_drivers = ml["signal"], ml["drivers"]
    p.suggested_category, p.priority_score = res["category"], res["priority_score"]
    p.flags, p.changes, p.missing, p.reasons = res["flags"], res["changes"], res["missing"], res["reasons"]
    p.changed_at = now()
    if trigger in ("reassessment", "simulation"):
        p.last_reassessed_at = now()
        p.new_obs = True
        worse = prio.RANK[res["category"]] < prio.RANK.get(old_cat, 9)
        if res["changes"] or worse:
            p.deterioration = True
    if had_prior:
        if (old_sig or 0) != (ml["signal"] or 0) and abs((old_sig or 0) - (ml["signal"] or 0)) >= 0.01:
            audit.record(db, "ML_SIGNAL_CHANGED", p.patient_id, staff, {"ml_signal": old_sig}, {"ml_signal": ml["signal"]}, "Experimental ML observation signal recalculated")
        if old_cat != res["category"]:
            audit.record(db, "SUGGESTION_CHANGED", p.patient_id, staff, {"suggested_category": old_cat}, {"suggested_category": res["category"]},
                         "Automated demonstration suggestion changed" + (" (staff override remains in force)" if p.override_status == "active" else ""))
    return ml, res


def explanation_context(p: Patient) -> dict:
    obs = p.observations
    cur = vitals_of(obs[-1]) if obs else {}
    prev = vitals_of(obs[-2]) if len(obs) > 1 else None
    fmt = lambda v: {LABELS[k]: (v.get(k) if v.get(k) is not None else "Not recorded") for k in VITAL_KEYS}
    return {"age": p.age, "chief_complaint": p.chief_complaint, "symptoms": p.symptoms or "Not recorded",
            "medical_history": p.medical_history or "Not recorded", "existing_conditions": p.existing_conditions or "Not recorded",
            "current_vitals": fmt(cur), "previous_vitals": fmt(prev) if prev else "No previous reading",
            "rule_flags": [f["text"] for f in p.flags or []], "significant_changes": [c["text"] for c in p.changes or []],
            "missing_vitals": p.missing or [], "experimental_ml_signal": p.ml_signal if p.ml_signal is not None else "Unavailable",
            "demonstration_review_category": p.suggested_category, "review_reasons": p.reasons or []}


def explain(db: Session, p: Patient, trigger: str, staff: str, allow_gemini: bool = True) -> Explanation:
    content, meta = gemini_service.generate(explanation_context(p), allow_gemini)
    ex = Explanation(patient_pk=p.id, source=meta["source"], model=meta["model"], trigger=trigger, content=content, error=meta["error"])
    db.add(ex)
    audit.record(db, "EXPLANATION_GENERATED", p.patient_id, staff, None, {"source": meta["source"], "model": meta["model"]},
                 f"Explanation generated ({trigger})" + (f" - {meta['error']}" if meta["error"] else ""))
    return ex


def create_patient(db: Session, data: dict, vitals: dict, origin="manual", source="intake", allow_gemini=True, do_explain=True) -> Patient:
    pid = data.get("patient_id") or next_patient_id(db)
    p = Patient(patient_id=pid, origin=origin, **{k: v for k, v in data.items() if k not in ("patient_id", "arrival_time") and v is not None})
    p.arrival_time = data.get("arrival_time") or now()
    p.registered_at = now()
    db.add(p)
    db.flush()
    db.add(Observation(patient_pk=p.id, recorded_at=p.arrival_time, recorded_by=p.registered_by, source=source, **vitals))
    db.flush()
    db.refresh(p)
    assess(db, p, p.registered_by, "intake")
    audit.record(db, "PATIENT_REGISTERED", pid, p.registered_by, None,
                 {"age": p.age, "chief_complaint": p.chief_complaint, "vitals": vitals, "origin": origin,
                  "suggested_category": p.suggested_category, "ml_signal": p.ml_signal},
                 "Simulated patient registered" + (f" ({len(p.missing)} vital(s) not recorded)" if p.missing else ""))
    if do_explain:
        explain(db, p, "registration", p.registered_by, allow_gemini)
    return p


def reassess(db: Session, p: Patient, vitals: dict, staff: str, note: str = "", source="reassessment", gemini=True) -> dict:
    before = vitals_of(p.observations[-1]) if p.observations else None
    before_cat, before_eff = p.suggested_category, effective_category(p)
    db.add(Observation(patient_pk=p.id, recorded_by=staff, source=source, note=note, **vitals))
    db.flush(); db.refresh(p)
    assess(db, p, staff, "reassessment" if source == "reassessment" else "simulation")
    audit.record(db, "REASSESSMENT" if source == "reassessment" else "DETERIORATION_SIMULATED", p.patient_id, staff,
                 {"vitals": before, "suggested_category": before_cat}, {"vitals": vitals, "suggested_category": p.suggested_category, "ml_signal": p.ml_signal},
                 ("SIMULATED change - " if source != "reassessment" else "") + (note or "New observations recorded"))
    explain(db, p, "reassessment", staff, gemini)
    return {"before": before, "after": vitals, "previous_effective_category": before_eff, "effective_category": effective_category(p)}


def set_override(db: Session, p: Patient, category, reason: str, staff: str):
    prev_eff = effective_category(p)
    if category is None:
        if p.override_status != "active":
            raise ValueError("No active override to clear")
        db.add(Override(patient_pk=p.id, action="clear", previous_category=p.override_category, new_category=None,
                        automated_suggestion=p.suggested_category, reason=reason, staff=staff))
        p.override_status = "cleared"
        audit.record(db, "OVERRIDE_CLEARED", p.patient_id, staff, {"staff_priority": p.override_category}, {"effective": p.suggested_category}, reason)
        p.override_category = None
    else:
        db.add(Override(patient_pk=p.id, action="set", previous_category=prev_eff, new_category=category.value,
                        automated_suggestion=p.suggested_category, reason=reason, staff=staff))
        p.override_category, p.override_reason, p.override_by, p.override_at = category.value, reason, staff, now()
        p.override_status, p.override_previous = "active", p.suggested_category
        audit.record(db, "OVERRIDE_SET", p.patient_id, staff, {"effective": prev_eff, "automated_suggestion": p.suggested_category},
                     {"staff_priority": category.value}, reason)
    p.changed_at = now()


def obs_dict(o: Observation) -> dict:
    return {"id": o.id, "recorded_at": iso(o.recorded_at), "recorded_by": o.recorded_by, "source": o.source, "note": o.note,
            **{k: getattr(o, k) for k in VITAL_KEYS}}


def explanation_dict(e: Explanation) -> dict:
    return {"id": e.id, "created_at": iso(e.created_at), "source": e.source, "model": e.model, "trigger": e.trigger, "content": e.content, "error": e.error}


def patient_dict(p: Patient, detail=False) -> dict:
    obs = p.observations
    cur = vitals_of(obs[-1]) if obs else {k: None for k in VITAL_KEYS}
    eff = effective_category(p)
    last_obs = obs[-1].recorded_at if obs else p.arrival_time
    mins = (now() - last_obs).total_seconds() / 60
    d = {"patient_id": p.patient_id, "origin": p.origin, "synthetic": True, "age": p.age, "chief_complaint": p.chief_complaint,
         "arrival_time": iso(p.arrival_time), "registered_by": p.registered_by, "vitals": cur,
         "missing": p.missing or [], "flags": p.flags or [], "changes": p.changes or [], "reasons": p.reasons or [],
         "ml_signal": p.ml_signal, "ml_band": ml_service.band(p.ml_signal), "ml_drivers": p.ml_drivers or [],
         "suggested_category": p.suggested_category, "effective_category": eff, "priority_score": p.priority_score,
         "override": {"status": p.override_status, "category": p.override_category, "reason": p.override_reason, "by": p.override_by,
                      "at": iso(p.override_at), "automated_suggestion_at_override": p.override_previous},
         "review_status": p.review_status, "last_reassessed_at": iso(p.last_reassessed_at), "last_observation_at": iso(last_obs),
         "new_obs": bool(p.new_obs), "deterioration": bool(p.deterioration),
         "recently_changed": (now() - p.changed_at).total_seconds() < 45 if p.changed_at else False,
         "reassessment_due": bool(p.deterioration or (eff in ("Immediate staff review", "Priority staff review") and mins > REASSESS_MINUTES)),
         "n_observations": len(obs)}
    if detail:
        d.update({"symptoms": p.symptoms, "medical_history": p.medical_history, "existing_conditions": p.existing_conditions,
                  "allergies": p.allergies, "notes": p.notes, "registered_at": iso(p.registered_at),
                  "observations": [obs_dict(o) for o in obs], "explanations": [explanation_dict(e) for e in reversed(p.explanations)],
                  "overrides": [{"id": o.id, "action": o.action, "previous_category": o.previous_category, "new_category": o.new_category,
                                 "automated_suggestion": o.automated_suggestion, "reason": o.reason, "staff": o.staff, "created_at": iso(o.created_at)}
                                for o in reversed(p.overrides)],
                  "ml_explain": ml_service.EXPLAIN})
    return d
