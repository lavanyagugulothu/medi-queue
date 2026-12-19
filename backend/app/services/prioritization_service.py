"""Transparent, configurable DEMONSTRATION policy for the staff-review queue.
These thresholds are illustrative software settings - NOT validated clinical triage criteria."""

CATEGORIES = ["Immediate staff review", "Priority staff review", "Information incomplete", "Routine review"]
RANK = {c: i for i, c in enumerate(CATEGORIES)}  # lower = earlier in queue
LABELS = {"heart_rate": "Heart rate", "systolic_bp": "Systolic BP", "diastolic_bp": "Diastolic BP",
          "respiratory_rate": "Respiratory rate", "spo2": "SpO₂", "temperature": "Temperature"}
UNITS = {"heart_rate": " bpm", "systolic_bp": " mmHg", "diastolic_bp": " mmHg", "respiratory_rate": "/min", "spo2": "%", "temperature": " °C"}

CONFIG = {
    "thresholds": {
        "heart_rate": {"crit_low": 40, "watch_low": 50, "watch_high": 110, "crit_high": 130},
        "systolic_bp": {"crit_low": 90, "watch_low": 100, "watch_high": 180, "crit_high": 200},
        "diastolic_bp": {"watch_high": 110},
        "respiratory_rate": {"crit_low": 8, "watch_low": 10, "watch_high": 21, "crit_high": 25},
        "spo2": {"crit_low": 90, "watch_low": 94},
        "temperature": {"crit_low": 35.0, "watch_low": 36.0, "watch_high": 38.0, "crit_high": 39.5},
    },
    "change_rules": {  # significant change between consecutive readings
        "heart_rate": {"direction": "up", "delta": 20}, "respiratory_rate": {"direction": "up", "delta": 8},
        "spo2": {"direction": "down", "delta": 4}, "systolic_bp": {"direction": "down", "delta": 30},
        "temperature": {"direction": "up", "delta": 1.0},
    },
    "complaint_keywords": ["chest pain", "chest discomfort", "shortness of breath", "breathing", "stroke", "facial droop",
                           "unresponsive", "seizure", "bleeding", "overdose", "collapse", "fainting", "confusion"],
    "ml_immediate_at": 0.85, "ml_priority_at": 0.55, "incomplete_if_missing_at_least": 3,
    "disclaimer": "Demonstration thresholds only. Not clinically validated. Staff decide.",
}


def _band(key, v):
    t = CONFIG["thresholds"][key]
    if "crit_low" in t and v < t["crit_low"]: return "critical", "below", t["crit_low"]
    if "crit_high" in t and v > t["crit_high"]: return "critical", "above", t["crit_high"]
    if "watch_low" in t and v < t["watch_low"]: return "watch", "below", t["watch_low"]
    if "watch_high" in t and v > t["watch_high"]: return "watch", "above", t["watch_high"]
    return None, None, None


def evaluate(vitals: dict, prev: dict | None, complaint_text: str, ml: dict) -> dict:
    flags, changes = [], []
    for k in CONFIG["thresholds"]:
        v = vitals.get(k)
        if v is None:
            continue
        lvl, side, thr = _band(k, v)
        if lvl:
            flags.append({"vital": k, "value": v, "level": lvl,
                          "text": f"{LABELS[k]} {v:g}{UNITS[k]} is {side} the configured {lvl} review threshold ({thr:g})"})
    if prev:
        for k, r in CONFIG["change_rules"].items():
            a, b = vitals.get(k), prev.get(k)
            if a is None or b is None:
                continue
            d = a - b
            if (r["direction"] == "up" and d >= r["delta"]) or (r["direction"] == "down" and d <= -r["delta"]):
                changes.append({"vital": k, "previous": b, "current": a, "delta": round(d, 1),
                                "text": f"{LABELS[k]} changed from {b:g} to {a:g}{UNITS[k]} ({d:+g})"})
    missing = [LABELS[k] for k in LABELS if vitals.get(k) is None]
    text = complaint_text.lower()
    kw = [w for w in CONFIG["complaint_keywords"] if w in text]
    sig = ml.get("signal")
    n_crit = sum(f["level"] == "critical" for f in flags)
    n_watch = sum(f["level"] == "watch" for f in flags)
    reasons = []
    if n_crit: reasons.append(f"{n_crit} reading(s) beyond configured critical review thresholds")
    if n_watch: reasons.append(f"{n_watch} reading(s) beyond configured watch thresholds")
    if changes: reasons.append(f"{len(changes)} significant change(s) since the previous reading")
    if kw: reasons.append(f"Complaint mentions '{kw[0]}' (configured review keyword)")
    if sig is not None and sig >= CONFIG["ml_priority_at"]: reasons.append(f"Experimental ML signal is {ml['band']} ({sig:.0%})")
    if len(missing) >= CONFIG["incomplete_if_missing_at_least"]: reasons.append(f"{len(missing)} of 6 vital signs not recorded - cannot be treated as normal")

    if n_crit or (sig is not None and sig >= CONFIG["ml_immediate_at"]):
        cat = "Immediate staff review"
    elif n_watch or changes or kw or (sig is not None and sig >= CONFIG["ml_priority_at"]):
        cat = "Priority staff review"
    elif len(missing) >= CONFIG["incomplete_if_missing_at_least"]:
        cat = "Information incomplete"
    else:
        cat = "Routine review"
        reasons.append("No configured review flags on the readings available" + (f" ({len(missing)} not recorded)" if missing else ""))
    score = (sig or 0) * 50 + n_crit * 20 + n_watch * 8 + len(changes) * 10 + (6 if kw else 0) + len(missing) * 3
    return {"category": cat, "priority_score": round(score, 1), "flags": flags, "changes": changes, "missing": missing, "reasons": reasons}
