import os
from pathlib import Path
from dotenv import load_dotenv

BASE = Path(__file__).resolve().parent.parent
load_dotenv(BASE / ".env")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE / 'technova.db'}")
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")]
REASSESS_MINUTES = int(os.getenv("REASSESS_MINUTES", "30"))
MODEL_PATH = BASE / "app" / "ml" / "model.pkl"
METRICS_PATH = BASE / "app" / "ml" / "metrics.json"
DATASET_PATH = BASE / "datasets" / "synthetic_vitals.csv"
DEMO_MODE = True  # all data is synthetic; real patient data must never be entered
