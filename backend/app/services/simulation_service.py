"""Synthetic data generators. Everything produced here is SIMULATED - no real patient data."""
import random
from datetime import timedelta
from sqlalchemy.orm import Session
from ..database import SessionLocal
from ..models import AuditLog, Explanation, Observation, Override, Patient
from ..utils.time import now
from . import audit_service as audit, patient_service as ps

# (complaint, symptoms, age range, profile)
ARCHETYPES = [
    ("Chest discomfort", "Pressure-like discomfort, sweating", (45, 80), "circulatory"),
    ("Shortness of breath", "Breathless at rest, cough", (30, 85), "respiratory"),
    ("Fever and weakness", "Chills, fatigue for 2 days", (20, 85), "febrile"),
    ("Dizziness and fainting", "Brief collapse at home", (50, 90), "circulatory"),
    ("Wheezing", "Known airway sensitivity, wheeze", (8, 70), "respiratory"),
    ("Abdominal pain", "Cramping, nausea", (18, 70), "mild"),
    ("Ankle injury", "Twisted ankle, swelling", (12, 60), "stable"),
    ("Laceration to hand", "Kitchen knife cut, bleeding controlled", (18, 65), "stable"),
    ("Headache", "Throbbing for 1 day", (18, 60), "stable"),
    ("Back pain", "Lifting injury", (25, 65), "stable"),
    ("Sore throat", "Pain on swallowing", (6, 40), "stable"),
    ("Rash", "Itchy rash on arms", (5, 60), "stable"),
    ("Vomiting", "Vomiting since last night", (3, 75), "mild"),
    ("Confusion", "Disoriented per family", (65, 92), "febrile"),
]
HISTORY = ["None reported", "Hypertension", "Type 2 diabetes (self-reported)", "Asthma", "Previous cardiac event (self-reported)", "None reported", "Not available"]
ALLERGY = ["None known", "Not available", "Penicillin (self-reported)", "None known"]


def _vitals(profile, rng):
    g = rng.gauss
    base = dict(heart_rate=g(80, 10), systolic_bp=g(122, 12), diastolic_bp=g(76, 8), respiratory_rate=g(16, 2), spo2=min(100, g(97.5, 1)), temperature=g(36.8, 0.3))
    if profile == "respiratory": base.update(spo2=min(100, g(90, 3)), respiratory_rate=g(26, 4), heart_rate=g(110, 12))
    if profile == "circulatory": base.update(heart_rate=g(122, 14), systolic_bp=g(92, 10), diastolic_bp=g(58, 8), respiratory_rate=g(23, 3))
    if profile == "febrile": base.update(temperature=g(39.0, 0.5), heart_rate=g(112, 10), respiratory_rate=g(22, 3))
    if profile == "mild": base.update(heart_rate=g(98, 8), respiratory_rate=g(19, 2))
    return {k: round(v, 1 if k == "temperature" else 0) for k, v in base.items()}


def wipe_simulated(db: Session):
    for p in db.query(Patient).filter(Patient.origin == "simulation").all():
        db.delete(p)
    db.flush()


def surge(db: Session, seed: int | None, staff: str) -> dict:
    seed = seed if seed is not None else random.SystemRandom().randint(1, 10**6)
    rng = random.Random(seed)
    wipe_simulated(db)
    n = 40
    arrivals = sorted(rng.sample(range(3, 60), n), reverse=True)  # minutes ago -> P001 arrived earliest
    kinds = ["concerning"] * 10 + ["moderate"] * 12 + ["minor"] * 18
    rng.shuffle(kinds)
    first = db.query(Patient).count()
    created = []
    for i in range(n):
        pid = f"P{i + 1:03d}"
        if db.query(Patient).filter(Patient.patient_id == pid).first():
            pid = ps.next_patient_id(db)  # avoid clashing with manual registrations
        if i == 13:  # the preloaded deterioration demo patient
            comp, sym, age, profile = "Cough and fatigue", "Dry cough for 3 days, feeling tired (simulated)", 54, "baseline"
            vit = dict(heart_rate=88, systolic_bp=124, diastolic_bp=78, respiratory_rate=18, spo2=97, temperature=36.8)
        else:
            pool = [a for a in ARCHETYPES if (a[3] in ("respiratory", "circulatory", "febrile") if kinds[i] == "concerning" else
                                              a[3] in ("mild", "circulatory", "respiratory") if kinds[i] == "moderate" else a[3] in ("stable", "mild"))]
            comp, sym, ar, profile = rng.choice(pool)
            age = rng.randint(*ar)
            vit = _vitals(profile if kinds[i] != "moderate" else ("mild" if profile != "respiratory" else "baseline"), rng)
            # some records are incomplete: drop 2-5 readings
            if rng.random() < 0.28:
                for k in rng.sample(list(vit), rng.randint(2, 5)):
                    vit[k] = None
            elif rng.random() < 0.2:
                vit[rng.choice(list(vit))] = None
        data = dict(age=age, chief_complaint=comp + " (simulated)", symptoms=sym, medical_history=rng.choice(HISTORY),
                    existing_conditions="Not available", allergies=rng.choice(ALLERGY), notes="SIMULATED RECORD",
                    registered_by="Surge simulator", arrival_time=now() - timedelta(minutes=arrivals[i]), patient_id=pid)
        created.append(ps.create_patient(db, data, vit, origin="simulation", source="simulation", do_explain=False))
    # template explanations for everyone (instant); Gemini upgrades for the top of the queue run in the background
    for p in created:
        ps.explain(db, p, "surge", "Surge simulator", allow_gemini=False)
    audit.record(db, "SURGE_SIMULATED", None, staff, None, {"patients": n, "seed": seed}, "40 synthetic patients generated (reproducible with this seed)")
    top = sorted(created, key=lambda p: (ps.prio.RANK[p.suggested_category], -p.priority_score))[:6]
    return {"seed": seed, "created": n, "gemini_targets": [p.patient_id for p in top]}


def gemini_upgrade(patient_ids: list[str]):
    """Background task: richer Gemini explanations for the highest-ranked simulated patients."""
    from . import gemini_service
    if not gemini_service.configured():
        return
    db = SessionLocal()
    try:
        for pid in patient_ids:
            p = db.query(Patient).filter(Patient.patient_id == pid).first()
            if p:
                ps.explain(db, p, "surge", "Surge simulator", True)
                db.commit()
    finally:
        db.close()


def deterioration(db: Session, staff: str) -> dict:
    p = db.query(Patient).filter(Patient.patient_id == "P014").first()
    if not p:
        for cand in db.query(Patient).filter(Patient.origin == "simulation").all():
            if cand.observations and all(ps.vitals_of(cand.observations[-1]).values()) and cand.suggested_category == "Routine review":
                p = cand
                break
    if not p:
        raise LookupError("No suitable simulated patient. Run SIMULATE 40 PATIENT SURGE first.")
    cur = ps.vitals_of(p.observations[-1])
    if cur["heart_rate"] and cur["heart_rate"] >= 110:  # already deteriorated -> progress it further
        new = {**cur, "heart_rate": cur["heart_rate"] + 4, "spo2": max(60, (cur["spo2"] or 90) - 2), "respiratory_rate": (cur["respiratory_rate"] or 28) + 2}
    else:
        new = {**cur, "heart_rate": 116, "systolic_bp": 104, "diastolic_bp": 66, "respiratory_rate": 28, "spo2": 89, "temperature": 37.9}
    out = ps.reassess(db, p, new, staff, "SIMULATED deterioration", source="simulation")
    return {"patient_id": p.patient_id, **out}


def reset(db: Session, staff: str):
    for m in (Override, Explanation, Observation, Patient, AuditLog):
        db.query(m).delete()
    db.flush()
    audit.record(db, "DEMO_RESET", None, staff, None, None, "All demonstration data cleared")
