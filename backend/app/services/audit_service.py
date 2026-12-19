import logging
from ..models import AuditLog

log = logging.getLogger("technova.audit")


def record(db, action, patient_id=None, staff="system", previous=None, updated=None, detail=""):
    db.add(AuditLog(action=action, patient_id=patient_id, staff=staff or "system", previous=previous, updated=updated, detail=detail))
    log.info("audit %s patient=%s staff=%s", action, patient_id, staff)  # IDs only - no clinical content in logs
