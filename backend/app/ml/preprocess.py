"""Cleaning + feature engineering shared by training and live prediction."""
import numpy as np
import pandas as pd

VITALS = ["heart_rate", "systolic_bp", "diastolic_bp", "respiratory_rate", "spo2", "temperature"]
DELTAS = ["heart_rate", "respiratory_rate", "spo2", "systolic_bp"]
# Neutral reference values used ONLY to fill model inputs. A missing_* flag is always added, so
# the model (and staff) can tell "unknown" from "measured".
REF_MEDIANS = {"heart_rate": 80, "systolic_bp": 122, "diastolic_bp": 76,
               "respiratory_rate": 16, "spo2": 97, "temperature": 36.8}
# Reference spread used for human-readable "what drove the signal" explanations.
REF_STATS = {"heart_rate": (80, 12), "systolic_bp": (122, 14), "diastolic_bp": (76, 9),
             "respiratory_rate": (16, 2.5), "spo2": (97, 1.5), "temperature": (36.8, 0.4)}
DELTA_SD = {"heart_rate": 10, "respiratory_rate": 3, "spo2": 2, "systolic_bp": 12}
PLAUSIBLE = {"heart_rate": (20, 300), "systolic_bp": (40, 300), "diastolic_bp": (20, 200),
             "respiratory_rate": (4, 80), "spo2": (50, 100), "temperature": (30, 45)}
FEATURES = (VITALS + [f"missing_{v}" for v in VITALS] + [f"delta_{v}" for v in DELTAS] + ["n_missing"])


def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Turn physiologically implausible entries into NaN (= not recorded)."""
    df = df.copy()
    for col, (lo, hi) in PLAUSIBLE.items():
        if col in df:
            df[col] = pd.to_numeric(df[col], errors="coerce")
            df.loc[(df[col] < lo) | (df[col] > hi), col] = np.nan
    return df


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    out = pd.DataFrame(index=df.index)
    for v in VITALS:
        s = df[v].astype(float)
        out[v] = s.fillna(REF_MEDIANS[v])
        out[f"missing_{v}"] = s.isna().astype(int)
    for v in DELTAS:
        prev = df.get(f"prev_{v}")
        d = (df[v].astype(float) - prev.astype(float)) if prev is not None else pd.Series(np.nan, index=df.index)
        out[f"delta_{v}"] = d.fillna(0.0)  # no prior reading -> no change information (not "no change")
    out["n_missing"] = sum(out[f"missing_{v}"] for v in VITALS)
    return out[FEATURES]
