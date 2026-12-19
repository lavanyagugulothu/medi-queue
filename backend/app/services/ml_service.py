import logging
import joblib
import pandas as pd
from ..config import MODEL_PATH
from ..ml.preprocess import DELTAS, DELTA_SD, REF_STATS, VITALS, build_features, clean

log = logging.getLogger("technova.ml")
LABELS = {"heart_rate": "Heart rate", "systolic_bp": "Systolic BP", "diastolic_bp": "Diastolic BP",
          "respiratory_rate": "Resp. rate", "spo2": "SpO₂", "temperature": "Temperature"}
_bundle = None

EXPLAIN = ("Experimental signal (0-100%): a scikit-learn model trained on SYNTHETIC vital-sign patterns estimates how closely "
           "the available observations resemble a generated 'deranged-pattern' cohort. Missing readings are flagged to the "
           "model, never assumed normal. It is not a diagnosis or a validated triage score.")


def load():
    global _bundle
    if _bundle is None:
        if not MODEL_PATH.exists():
            log.info("model.pkl missing - training now")
            from ..ml import train
            train.main()
        _bundle = joblib.load(MODEL_PATH)
    return _bundle


def band(p):
    if p is None:
        return "unavailable"
    return "low" if p < 0.35 else "moderate" if p < 0.7 else "elevated"


def predict(vitals: dict, prev: dict | None) -> dict:
    observed = [v for v in VITALS if vitals.get(v) is not None]
    if not observed:
        return {"signal": None, "band": "unavailable", "drivers": [], "n_observed": 0, "model": load()["name"], "explain": EXPLAIN}
    row = {v: vitals.get(v) for v in VITALS}
    if prev:
        row.update({f"prev_{v}": prev.get(v) for v in DELTAS})
    df = clean(pd.DataFrame([row], dtype=float))
    X = build_features(df)
    p = round(float(load()["model"].predict_proba(X)[0, 1]), 3)
    drivers = []
    for v in observed:
        mu, sd = REF_STATS[v]
        z = (vitals[v] - mu) / sd
        if abs(z) >= 1.5:
            drivers.append((abs(z), f"{LABELS[v]} {vitals[v]:g} ({z:+.1f} SD from reference)"))
    if prev:
        for v in DELTAS:
            if vitals.get(v) is not None and prev.get(v) is not None:
                d = vitals[v] - prev[v]
                if abs(d / DELTA_SD[v]) >= 1.5:
                    drivers.append((abs(d / DELTA_SD[v]), f"{LABELS[v]} changed {d:+g} since previous reading"))
    drivers.sort(reverse=True)
    return {"signal": p, "band": band(p), "drivers": [t for _, t in drivers[:4]], "n_observed": len(observed),
            "model": load()["name"], "explain": EXPLAIN}
