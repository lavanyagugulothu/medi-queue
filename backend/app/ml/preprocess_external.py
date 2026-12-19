"""Map an external vital-sign CSV (e.g. MIMIC-IV-ED `vitalsign.csv`, once you have credentialed access) to the
TECHNOVA schema. Usage:
    python -m app.ml.preprocess_external path/to/vitalsign.csv datasets/external_vitals.csv

MIMIC-IV-ED columns used: heartrate, resprate, o2sat, sbp, dbp, temperature (Fahrenheit in MIMIC-IV-ED -> Celsius).
Not available in that table (-> stay missing): chief complaint text (separate `triage` table), symptoms, history, allergies.
The output has NO triage label; use it for range checks / unsupervised anomaly work, never as ground-truth triage.
"""
import sys
import pandas as pd
from .preprocess import clean

COLMAP = {"heartrate": "heart_rate", "resprate": "respiratory_rate", "o2sat": "spo2", "sbp": "systolic_bp", "dbp": "diastolic_bp"}


def convert(src: str, dst: str):
    df = pd.read_csv(src).rename(columns=COLMAP)
    if "temperature" in df:
        df["temperature"] = (pd.to_numeric(df["temperature"], errors="coerce") - 32) * 5 / 9
    for c in ["heart_rate", "systolic_bp", "diastolic_bp", "respiratory_rate", "spo2", "temperature"]:
        if c not in df:
            df[c] = float("nan")
    df = clean(df)
    keep = [c for c in ["stay_id", "charttime", "heart_rate", "systolic_bp", "diastolic_bp", "respiratory_rate", "spo2", "temperature"] if c in df]
    df[keep].to_csv(dst, index=False)
    print(f"wrote {len(df)} rows -> {dst}")


if __name__ == "__main__":
    convert(sys.argv[1], sys.argv[2])
