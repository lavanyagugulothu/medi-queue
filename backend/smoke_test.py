"""End-to-end check of the demo script (steps 2-9). Run: python smoke_test.py"""
import os, tempfile
os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/t.db"
os.environ["GEMINI_API_KEY"] = ""
from fastapi.testclient import TestClient
from app.main import app

with TestClient(app) as c:
    assert c.get("/health").json()["status"] == "ok"
    assert c.get("/dashboard/stats").json()["kpis"]["total"] == 0
    r = c.post("/simulation/surge", json={"seed": 2026}); assert r.status_code == 200, r.text
    s = c.get("/dashboard/stats").json(); print("KPIs", s["kpis"], s["distribution"])
    assert s["kpis"]["total"] == 40 and s["kpis"]["incomplete"] > 0
    q = c.get("/patients").json(); print("top3", [(p["patient_id"], p["effective_category"]) for p in q[:3]])
    p14 = c.get("/patients/P014").json(); print("P014 before", p14["suggested_category"], p14["ml_signal"], p14["queue_position"] if "queue_position" in p14 else "")
    pos_before = [p["patient_id"] for p in c.get("/patients").json()].index("P014") + 1
    d = c.post("/simulation/deterioration", json={"staff": "Test"}); assert d.status_code == 200, d.text
    p14 = c.get("/patients/P014").json()
    pos_after = [p["patient_id"] for p in c.get("/patients").json()].index("P014") + 1
    print("P014 after", p14["suggested_category"], p14["ml_signal"], "queue", pos_before, "->", pos_after, "flags", len(p14["flags"]), "changes", len(p14["changes"]))
    assert p14["suggested_category"] == "Immediate staff review" and p14["deterioration"]
    o = c.post("/patients/P014/override", json={"category": "Priority staff review", "reason": "Clinician judgement: stable on bedside check", "staff": "Nurse A"}); assert o.status_code == 200, o.text
    c.post("/patients/P014/reassess", json={"vitals": {"heart_rate": 130, "spo2": 85, "respiratory_rate": 30}, "staff": "Nurse A"})
    p14 = c.get("/patients/P014").json()
    print("after reassess: suggested", p14["suggested_category"], "| effective", p14["effective_category"], "| override", p14["override"]["status"])
    assert p14["effective_category"] == "Priority staff review" and p14["suggested_category"] == "Immediate staff review"
    assert c.post("/patients", json={"patient_id": "P014"}).status_code == 409
    n = c.post("/patients", json={"age": 58, "chief_complaint": "Chest discomfort", "vitals": {"heart_rate": 118, "respiratory_rate": 27, "spo2": 93, "systolic_bp": ""}}).json()
    print("new", n["patient_id"], n["suggested_category"], n["missing"]); assert "Systolic BP" in n["missing"]
    a = c.get("/audit", params={"patient_id": "P014"}).json()["items"]; print("audit P014:", sorted({x["action"] for x in a}))
    print("explanation source:", p14["explanations"][0]["source"], "| err:", p14["explanations"][0]["error"])
    assert c.get("/export/csv").status_code == 200 and c.get("/monitoring").status_code == 200 and c.get("/explanations").status_code == 200
    assert c.post("/simulation/reset", json={}).status_code == 200 and c.get("/dashboard/stats").json()["kpis"]["total"] == 0
    print("ALL CHECKS PASSED")
