import csv
import io
import json
from datetime import datetime, timedelta
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session
from .. import config
from ..database import get_db
from ..models import AuditLog, Explanation, Observation, Patient
from ..schemas import ExplainIn, OverrideIn, PatientCreate, PatientUpdate, ReassessIn, ReviewIn, StaffIn, SurgeIn
from ..services import audit_service as audit, gemini_service, ml_service, patient_service as ps, simulation_service as sim
from ..services import prioritization_service as prio
from ..utils.time import iso

router = APIRouter()


def _get(db, pid) -> Patient:
    p = db.query(Patient).filter(Patient.patient_id == pid).first()
    if not p:
        raise HTTPException(404, f"Patient {pid} not found")
    return p


def _sorted(db):
    pts = db.query(Patient).all()
    pts.sort(key=lambda p: (prio.RANK.get(ps.effective_category(p), 9), -(p.priority_score or 0), p.arrival_time))
    return pts


def _queue(db):
    out = []
    for i, p in enumerate(_sorted(db), 1):
        d = ps.patient_dict(p)
        d["queue_position"] = i
        out.append(d)
    return out


@router.get("/health")
def health():
    return {"status": "ok", "demo_mode": config.DEMO_MODE, "gemini_configured": gemini_service.configured(), "model": ml_service.load()["name"]}


@router.get("/config")
def get_config():
    return {"policy": prio.CONFIG, "categories": prio.CATEGORIES, "demo_mode": True, "gemini_configured": gemini_service.configured(),
            "gemini_model": config.GEMINI_MODEL, "reassess_minutes": config.REASSESS_MINUTES, "ml_explain": ml_service.EXPLAIN}


@router.get("/ml/metrics")
def metrics():
    return json.loads(config.METRICS_PATH.read_text()) if config.METRICS_PATH.exists() else {}


# ---------------- patients ----------------
@router.post("/patients", status_code=201)
def create(body: PatientCreate, db: Session = Depends(get_db)):
    data = body.model_dump(exclude={"vitals"})
    if data.get("patient_id") and db.query(Patient).filter(Patient.patient_id == data["patient_id"]).first():
        raise HTTPException(409, f"Patient ID {data['patient_id']} already exists")
    p = ps.create_patient(db, data, body.vitals.model_dump())
    db.commit(); db.refresh(p)
    return ps.patient_dict(p, True)


@router.get("/patients")
def list_patients(q: str = "", review_status: str = "", category: str = "", sort: str = "queue", db: Session = Depends(get_db)):
    rows = _queue(db)
    if q: rows = [r for r in rows if q.lower() in r["patient_id"].lower() or q.lower() in r["chief_complaint"].lower()]
    if review_status: rows = [r for r in rows if r["review_status"] == review_status]
    if category: rows = [r for r in rows if r["effective_category"] == category]
    keys = {"arrival": lambda r: r["arrival_time"], "age": lambda r: r["age"] or -1, "ml": lambda r: -(r["ml_signal"] or -1), "id": lambda r: r["patient_id"]}
    if sort in keys: rows.sort(key=keys[sort])
    return rows


@router.get("/patients/{pid}")
def get_patient(pid: str, db: Session = Depends(get_db)):
    return ps.patient_dict(_get(db, pid), True)


@router.put("/patients/{pid}")
def update_patient(pid: str, body: PatientUpdate, db: Session = Depends(get_db)):
    p = _get(db, pid)
    new = body.model_dump(exclude_unset=True, exclude={"staff"})
    prev = {k: getattr(p, k) for k in new if getattr(p, k) != new[k]}
    for k, v in new.items(): setattr(p, k, v)
    if prev:
        ps.assess(db, p, body.staff, "edit")
        audit.record(db, "PATIENT_UPDATED", pid, body.staff, prev, {k: new[k] for k in prev}, "Patient details edited")
    db.commit(); db.refresh(p)
    return ps.patient_dict(p, True)


@router.post("/patients/{pid}/reassess")
def reassess(pid: str, body: ReassessIn, db: Session = Depends(get_db)):
    p = _get(db, pid)
    vit = body.vitals.model_dump()
    if all(v is None for v in vit.values()):
        raise HTTPException(422, "Enter at least one new observation")
    out = ps.reassess(db, p, vit, body.staff, body.note)
    db.commit(); db.refresh(p)
    return {**out, "patient": ps.patient_dict(p, True)}


@router.post("/patients/{pid}/explain")
def explain(pid: str, body: ExplainIn, db: Session = Depends(get_db)):
    p = _get(db, pid)
    ex = ps.explain(db, p, "manual", body.staff)
    db.commit(); db.refresh(ex)
    return ps.explanation_dict(ex)


@router.post("/patients/{pid}/override")
def override(pid: str, body: OverrideIn, db: Session = Depends(get_db)):
    p = _get(db, pid)
    try:
        ps.set_override(db, p, body.category, body.reason, body.staff)
    except ValueError as e:
        raise HTTPException(409, str(e))
    db.commit(); db.refresh(p)
    return ps.patient_dict(p, True)


@router.post("/patients/{pid}/review")
def review(pid: str, body: ReviewIn, db: Session = Depends(get_db)):
    p = _get(db, pid)
    prev = p.review_status
    p.review_status = body.status
    p.new_obs = False
    if body.status == "Reviewed": p.deterioration = False
    audit.record(db, "REVIEW_STATUS_CHANGED", pid, body.staff, {"review_status": prev}, {"review_status": body.status}, "Staff review status updated")
    db.commit(); db.refresh(p)
    return ps.patient_dict(p, True)


@router.get("/patients/{pid}/history")
def history(pid: str, db: Session = Depends(get_db)):
    p = _get(db, pid)
    logs = db.query(AuditLog).filter(AuditLog.patient_id == pid).order_by(AuditLog.id.desc()).all()
    d = ps.patient_dict(p, True)
    return {"observations": d["observations"], "explanations": d["explanations"], "overrides": d["overrides"], "audit": [_log(l) for l in logs]}


def _log(l: AuditLog):
    return {"id": l.id, "created_at": iso(l.created_at), "patient_id": l.patient_id, "action": l.action, "staff": l.staff,
            "previous": l.previous, "updated": l.updated, "detail": l.detail}


# ---------------- audit / explanations ----------------
@router.get("/audit")
def audit_list(patient_id: str = "", action: str = "", staff: str = "", date: str = "", limit: int = Query(200, le=1000), db: Session = Depends(get_db)):
    qs = db.query(AuditLog)
    if patient_id: qs = qs.filter(AuditLog.patient_id == patient_id)
    if action: qs = qs.filter(AuditLog.action == action)
    if staff: qs = qs.filter(AuditLog.staff == staff)
    if date:
        try: d0 = datetime.strptime(date, "%Y-%m-%d")
        except ValueError: raise HTTPException(422, "date must be YYYY-MM-DD")
        qs = qs.filter(AuditLog.created_at >= d0, AuditLog.created_at < d0 + timedelta(days=1))
    return {"items": [_log(l) for l in qs.order_by(AuditLog.id.desc()).limit(limit).all()],
            "actions": [a[0] for a in db.query(AuditLog.action).distinct().all()],
            "staff": [s[0] for s in db.query(AuditLog.staff).distinct().all()]}


@router.get("/explanations")
def explanations(db: Session = Depends(get_db)):
    out = []
    for r in _queue(db):
        p = _get(db, r["patient_id"])
        if p.explanations:
            out.append({"patient_id": r["patient_id"], "chief_complaint": r["chief_complaint"], "effective_category": r["effective_category"],
                        "queue_position": r["queue_position"], "explanation": ps.explanation_dict(p.explanations[-1])})
    return out


# ---------------- dashboard / monitoring ----------------
@router.get("/dashboard/stats")
def stats(db: Session = Depends(get_db)):
    q = _queue(db)
    dist = {c: 0 for c in prio.CATEGORIES}
    for r in q: dist[r["effective_category"]] += 1
    logs = db.query(AuditLog).order_by(AuditLog.id.desc())
    by_staff = db.query(AuditLog.staff, func.count(AuditLog.id)).group_by(AuditLog.staff).all()
    return {
        "kpis": {"total": len(q), "awaiting_review": sum(r["review_status"] != "Reviewed" for r in q),
                 "high_priority": sum(r["effective_category"] == "Immediate staff review" for r in q),
                 "incomplete": sum(len(r["missing"]) > 0 for r in q), "reassessment_due": sum(r["reassessment_due"] for r in q),
                 "overrides": sum(r["override"]["status"] == "active" for r in q)},
        "distribution": dist, "queue_preview": q[:8],
        "recent_updates": [_log(l) for l in logs.filter(AuditLog.action.in_(["PATIENT_REGISTERED", "REASSESSMENT", "DETERIORATION_SIMULATED", "PATIENT_UPDATED", "OVERRIDE_SET"])).limit(8)],
        "deterioration_alerts": [r for r in q if r["deterioration"]][:6],
        "reassessment_activity": [_log(l) for l in logs.filter(AuditLog.action.in_(["REASSESSMENT", "DETERIORATION_SIMULATED", "ML_SIGNAL_CHANGED", "SUGGESTION_CHANGED"])).limit(8)],
        "staff_activity": {"by_staff": [{"staff": s, "actions": n} for s, n in by_staff], "recent": [_log(l) for l in logs.limit(8)]},
        "gemini_configured": gemini_service.configured(),
    }


@router.get("/monitoring")
def monitoring(db: Session = Depends(get_db)):
    q = _queue(db)
    reassessed = sorted([r for r in q if r["last_reassessed_at"]], key=lambda r: r["last_reassessed_at"], reverse=True)[:8]
    return {"recently_reassessed": reassessed, "concerning_changes": [r for r in q if r["changes"]][:10],
            "needs_review": [r for r in q if r["effective_category"] in ("Immediate staff review", "Priority staff review") and r["review_status"] != "Reviewed"][:12],
            "incomplete": [r for r in q if r["missing"]][:12], "pending_count": sum(r["review_status"] == "Pending" for r in q),
            "feed": [_log(l) for l in db.query(AuditLog).order_by(AuditLog.id.desc()).limit(12)]}


# ---------------- simulation ----------------
@router.post("/simulation/surge")
def surge(body: SurgeIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    out = sim.surge(db, body.seed, body.staff)
    db.commit()
    bg.add_task(sim.gemini_upgrade, out["gemini_targets"])
    return out


@router.post("/simulation/deterioration")
def deterioration(body: StaffIn, db: Session = Depends(get_db)):
    try:
        out = sim.deterioration(db, body.staff)
    except LookupError as e:
        raise HTTPException(404, str(e))
    db.commit()
    return out


@router.post("/simulation/reset")
def reset(body: StaffIn, db: Session = Depends(get_db)):
    sim.reset(db, body.staff)
    db.commit()
    return {"status": "reset"}


@router.get("/export/csv")
def export_csv(db: Session = Depends(get_db)):
    buf = io.StringIO(); w = csv.writer(buf)
    w.writerow(["DATA", "SIMULATED"]); w.writerow(["patient_id", "age", "complaint", "hr", "sbp", "dbp", "rr", "spo2", "temp", "ml_signal", "suggested", "effective", "missing"])
    for r in _queue(db):
        v = r["vitals"]
        w.writerow([r["patient_id"], r["age"], r["chief_complaint"], v["heart_rate"], v["systolic_bp"], v["diastolic_bp"], v["respiratory_rate"],
                    v["spo2"], v["temperature"], r["ml_signal"], r["suggested_category"], r["effective_category"], "|".join(r["missing"])])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=technova_simulated.csv"})
