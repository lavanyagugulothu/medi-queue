from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field, field_validator


class Category(str, Enum):
    immediate = "Immediate staff review"
    priority = "Priority staff review"
    routine = "Routine review"
    incomplete = "Information incomplete"


class Vitals(BaseModel):
    heart_rate: Optional[float] = Field(None, ge=20, le=300)
    systolic_bp: Optional[float] = Field(None, ge=40, le=300)
    diastolic_bp: Optional[float] = Field(None, ge=20, le=200)
    respiratory_rate: Optional[float] = Field(None, ge=4, le=80)
    spo2: Optional[float] = Field(None, ge=50, le=100)
    temperature: Optional[float] = Field(None, ge=30, le=45, description="Celsius")

    @field_validator("*", mode="before")
    @classmethod
    def blank_is_missing(cls, v):
        # Blank means NOT RECORDED - never zero, never "normal".
        return None if v in ("", None) else v


class PatientCreate(BaseModel):
    patient_id: Optional[str] = Field(None, pattern=r"^[A-Za-z0-9\-]{2,20}$")
    age: Optional[int] = Field(None, ge=0, le=120)
    chief_complaint: str = Field("", max_length=300)
    symptoms: str = Field("", max_length=2000)
    medical_history: str = Field("", max_length=2000)
    existing_conditions: str = Field("", max_length=2000)
    allergies: str = Field("", max_length=1000)
    notes: str = Field("", max_length=2000)
    registered_by: str = Field("Demo staff", max_length=80)
    arrival_time: Optional[datetime] = None
    vitals: Vitals = Vitals()

    @field_validator("age", mode="before")
    @classmethod
    def blank_age(cls, v):
        return None if v in ("", None) else v


class PatientUpdate(BaseModel):
    age: Optional[int] = Field(None, ge=0, le=120)
    chief_complaint: Optional[str] = Field(None, max_length=300)
    symptoms: Optional[str] = Field(None, max_length=2000)
    medical_history: Optional[str] = Field(None, max_length=2000)
    existing_conditions: Optional[str] = Field(None, max_length=2000)
    allergies: Optional[str] = Field(None, max_length=1000)
    notes: Optional[str] = Field(None, max_length=2000)
    staff: str = Field("Demo staff", max_length=80)


class ReassessIn(BaseModel):
    vitals: Vitals
    staff: str = Field("Demo staff", max_length=80)
    note: str = Field("", max_length=1000)


class ExplainIn(BaseModel):
    staff: str = Field("Demo staff", max_length=80)


class OverrideIn(BaseModel):
    category: Optional[Category] = None  # null = clear the override
    reason: str = Field(..., min_length=5, max_length=1000)
    staff: str = Field("Demo staff", max_length=80)


class ReviewIn(BaseModel):
    status: str = Field(..., pattern="^(Pending|In review|Reviewed)$")
    staff: str = Field("Demo staff", max_length=80)


class SurgeIn(BaseModel):
    seed: Optional[int] = None
    staff: str = "Demo staff"


class StaffIn(BaseModel):
    staff: str = "Demo staff"
