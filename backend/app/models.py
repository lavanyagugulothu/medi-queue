from sqlalchemy import JSON, Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from .database import Base
from .utils.time import now

VITAL_KEYS = ["heart_rate", "systolic_bp", "diastolic_bp", "respiratory_rate", "spo2", "temperature"]


class Patient(Base):
    __tablename__ = "patients"
    id = Column(Integer, primary_key=True)
    patient_id = Column(String(20), unique=True, index=True, nullable=False)
    origin = Column(String(20), default="manual")  # manual | simulation  (always synthetic in demo mode)
    age = Column(Integer, nullable=True)
    chief_complaint = Column(String(300), default="")
    symptoms = Column(Text, default="")
    medical_history = Column(Text, default="")
    existing_conditions = Column(Text, default="")
    allergies = Column(Text, default="")
    notes = Column(Text, default="")
    registered_by = Column(String(80), default="")
    arrival_time = Column(DateTime, default=now)
    registered_at = Column(DateTime, default=now)
    # automated (demonstration) outputs - never overwrite staff fields below
    ml_signal = Column(Float, nullable=True)
    ml_drivers = Column(JSON, default=list)
    suggested_category = Column(String(40), default="Information incomplete")
    priority_score = Column(Float, default=0.0)
    flags = Column(JSON, default=list)
    changes = Column(JSON, default=list)
    missing = Column(JSON, default=list)
    reasons = Column(JSON, default=list)
    last_reassessed_at = Column(DateTime, nullable=True)
    new_obs = Column(Boolean, default=False)
    deterioration = Column(Boolean, default=False)
    changed_at = Column(DateTime, default=now)
    review_status = Column(String(20), default="Pending")  # Pending | In review | Reviewed
    # staff-confirmed fields (kept separate on purpose)
    override_category = Column(String(40), nullable=True)
    override_reason = Column(Text, nullable=True)
    override_by = Column(String(80), nullable=True)
    override_at = Column(DateTime, nullable=True)
    override_status = Column(String(10), default="none")  # none | active | cleared
    override_previous = Column(String(40), nullable=True)  # automated suggestion at the time of override

    observations = relationship("Observation", back_populates="patient", cascade="all, delete-orphan",
                                order_by="Observation.recorded_at, Observation.id")
    explanations = relationship("Explanation", cascade="all, delete-orphan", order_by="Explanation.id")
    overrides = relationship("Override", cascade="all, delete-orphan", order_by="Override.id")


class Observation(Base):
    __tablename__ = "observations"
    id = Column(Integer, primary_key=True)
    patient_pk = Column(Integer, ForeignKey("patients.id"), index=True)
    heart_rate = Column(Float, nullable=True)
    systolic_bp = Column(Float, nullable=True)
    diastolic_bp = Column(Float, nullable=True)
    respiratory_rate = Column(Float, nullable=True)
    spo2 = Column(Float, nullable=True)
    temperature = Column(Float, nullable=True)
    recorded_at = Column(DateTime, default=now)
    recorded_by = Column(String(80), default="")
    source = Column(String(20), default="intake")  # intake | reassessment | simulation
    note = Column(Text, default="")
    patient = relationship("Patient", back_populates="observations")


class Explanation(Base):
    __tablename__ = "explanations"
    id = Column(Integer, primary_key=True)
    patient_pk = Column(Integer, ForeignKey("patients.id"), index=True)
    created_at = Column(DateTime, default=now)
    source = Column(String(20))  # gemini | fallback
    model = Column(String(60), default="")
    trigger = Column(String(30), default="")
    content = Column(JSON)
    error = Column(Text, nullable=True)


class Override(Base):
    __tablename__ = "overrides"
    id = Column(Integer, primary_key=True)
    patient_pk = Column(Integer, ForeignKey("patients.id"), index=True)
    action = Column(String(10))  # set | clear
    previous_category = Column(String(40), nullable=True)
    new_category = Column(String(40), nullable=True)
    automated_suggestion = Column(String(40), nullable=True)
    reason = Column(Text)
    staff = Column(String(80))
    created_at = Column(DateTime, default=now)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id = Column(Integer, primary_key=True)
    created_at = Column(DateTime, default=now, index=True)
    patient_id = Column(String(20), nullable=True, index=True)
    action = Column(String(40), index=True)
    staff = Column(String(80), default="system", index=True)
    previous = Column(JSON, nullable=True)
    updated = Column(JSON, nullable=True)
    detail = Column(Text, default="")
