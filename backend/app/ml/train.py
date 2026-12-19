"""Reproducible pipeline: load/generate data -> clean -> features -> train -> evaluate -> persist.

Run:  python -m app.ml.train

LABEL HONESTY: no openly downloadable dataset provides a legitimate *triage* label that maps to our intake
fields. The fallback dataset is therefore SYNTHETIC and its label ("deranged-pattern cohort") only says which
synthetic generator produced a row. The model learns to recognise those generated physiological patterns -
an experimental observation-pattern signal. It is NOT a clinical triage model and has no clinical validity.
"""
import json
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from ..config import DATASET_PATH, METRICS_PATH, MODEL_PATH
from .evaluate import evaluate_model
from .preprocess import DELTAS, FEATURES, VITALS, build_features, clean

SEED = 42


def generate_synthetic_dataset(n: int = 12000, seed: int = SEED) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    y = rng.random(n) < 0.25
    pat = rng.integers(0, 3, n)
    hr = rng.normal(80, 12, n); sbp = rng.normal(122, 14, n); dbp = rng.normal(76, 9, n)
    rr = rng.normal(16, 2.5, n); spo2 = np.minimum(rng.normal(97, 1.5, n), 100); temp = rng.normal(36.8, 0.4, n)

    m = y & (pat == 0)  # respiratory-type pattern
    k = m.sum(); spo2[m] = np.minimum(rng.normal(89, 4, k), 100); rr[m] = rng.normal(26, 5, k); hr[m] = rng.normal(108, 15, k)
    m = y & (pat == 1)  # circulatory-type pattern
    k = m.sum(); hr[m] = rng.normal(120, 16, k); sbp[m] = rng.normal(88, 12, k); dbp[m] = rng.normal(55, 9, k); rr[m] = rng.normal(23, 4, k)
    m = y & (pat == 2)  # febrile + fast-heart-rate pattern
    k = m.sum(); temp[m] = rng.normal(39.1, 0.7, k); hr[m] = rng.normal(118, 14, k); rr[m] = rng.normal(22, 4, k)
    # realistic noise: benign "abnormal-looking" rows in class 0 and mild rows in class 1
    b = (~y) & (rng.random(n) < 0.08); hr[b] = rng.normal(106, 8, b.sum()); rr[b] = rng.normal(20, 2, b.sum())
    mild = y & (rng.random(n) < 0.07)
    hr[mild] = rng.normal(84, 10, mild.sum()); spo2[mild] = np.minimum(rng.normal(96, 1.5, mild.sum()), 100)
    rr[mild] = rng.normal(17, 2, mild.sum()); sbp[mild] = rng.normal(118, 12, mild.sum()); temp[mild] = rng.normal(37.0, 0.4, mild.sum())

    df = pd.DataFrame({"heart_rate": hr, "systolic_bp": sbp, "diastolic_bp": dbp,
                       "respiratory_rate": rr, "spo2": spo2, "temperature": temp})
    # previous reading for ~40% of rows: deteriorating cohort drifts, others fluctuate slightly
    has_prev = rng.random(n) < 0.4
    drift = {"heart_rate": (15, 10, 4), "respiratory_rate": (5, 3, 1.5), "spo2": (-4, 3, 1), "systolic_bp": (-12, 10, 5)}
    for v in DELTAS:
        mu, sd, base_sd = drift[v]
        d = np.where(y, rng.normal(mu, sd, n), rng.normal(0, base_sd, n))
        prev = df[v] - d
        df[f"prev_{v}"] = np.where(has_prev, prev, np.nan)
    # missingness (never informative of the label): each row loses 0-60% of fields
    rate = rng.choice([0, 0, 0.15, 0.4, 0.6], n)
    mask = rng.random((n, len(VITALS))) < rate[:, None]
    for i, v in enumerate(VITALS):
        df.loc[mask[:, i], v] = np.nan
    df["label"] = y.astype(int)
    return df


def _candidates():
    models = {
        "logistic_regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, class_weight="balanced")),
        "random_forest": RandomForestClassifier(n_estimators=200, min_samples_leaf=5, class_weight="balanced", n_jobs=-1, random_state=SEED),
        "gradient_boosting": GradientBoostingClassifier(random_state=SEED),
    }
    try:  # optional
        from xgboost import XGBClassifier
        models["xgboost"] = XGBClassifier(n_estimators=200, max_depth=4, learning_rate=0.1, eval_metric="logloss", random_state=SEED)
    except Exception:
        pass
    return models


def main():
    DATASET_PATH.parent.mkdir(parents=True, exist_ok=True)
    df = generate_synthetic_dataset()
    df.to_csv(DATASET_PATH, index=False)
    df = clean(df)
    X, y = build_features(df), df["label"].values
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, stratify=y, random_state=SEED)

    results, fitted = {}, {}
    for name, mdl in _candidates().items():
        mdl.fit(Xtr, ytr)
        results[name] = evaluate_model(mdl, Xte, yte)
        fitted[name] = mdl
        print(f"{name:22s}", results[name])
    best = max(results, key=lambda n: (results[n]["roc_auc"], results[n]["f1"]))
    print("selected:", best)
    joblib.dump({"model": fitted[best], "name": best, "features": FEATURES,
                 "trained_at": datetime.now(timezone.utc).replace(tzinfo=None).isoformat() + "Z"}, MODEL_PATH)
    METRICS_PATH.write_text(json.dumps({
        "selected_model": best, "trained_at": datetime.now(timezone.utc).replace(tzinfo=None).isoformat() + "Z",
        "dataset": {"name": "TECHNOVA synthetic vitals (fallback)", "rows": int(len(df)), "positive_rate": round(float(y.mean()), 3),
                    "test_rows": int(len(yte)), "path": "datasets/synthetic_vitals.csv"},
        "models": results,
        "caveat": ("Metrics describe how well the model separates SYNTHETIC generator cohorts on a held-out synthetic split. "
                   "They say nothing about clinical accuracy. The label is not a clinical triage label."),
    }, indent=2))


if __name__ == "__main__":
    main()
