export type VitalKey = "heart_rate" | "systolic_bp" | "diastolic_bp" | "respiratory_rate" | "spo2" | "temperature";
export type Vitals = Record<VitalKey, number | null>;
export type Category = "Immediate staff review" | "Priority staff review" | "Information incomplete" | "Routine review";
export interface Flag { vital: string; value: number; level: "critical" | "watch"; text: string }
export interface Change { vital: VitalKey; previous: number; current: number; delta: number; text: string }
export interface OverrideInfo { status: "none" | "active" | "cleared"; category: Category | null; reason: string | null; by: string | null; at: string | null; automated_suggestion_at_override: Category | null }
export interface Patient {
  patient_id: string; origin: string; synthetic: boolean; age: number | null; chief_complaint: string; arrival_time: string; registered_by: string;
  vitals: Vitals; missing: string[]; flags: Flag[]; changes: Change[]; reasons: string[];
  ml_signal: number | null; ml_band: string; ml_drivers: string[]; suggested_category: Category; effective_category: Category; priority_score: number;
  override: OverrideInfo; review_status: "Pending" | "In review" | "Reviewed"; last_reassessed_at: string | null; last_observation_at: string;
  new_obs: boolean; deterioration: boolean; recently_changed: boolean; reassessment_due: boolean; n_observations: number; queue_position?: number;
}
export interface Observation extends Vitals { id: number; recorded_at: string; recorded_by: string; source: string; note: string }
export interface ExplanationContent { patient_summary: string; concerning_observations: string[]; missing_information: string[]; reason_for_staff_review: string; suggested_reassessment_attention: string; safety_disclaimer: string }
export interface Explanation { id: number; created_at: string; source: "gemini" | "fallback"; model: string; trigger: string; content: ExplanationContent; error: string | null }
export interface OverrideRec { id: number; action: string; previous_category: string | null; new_category: string | null; automated_suggestion: string | null; reason: string; staff: string; created_at: string }
export interface PatientDetail extends Patient {
  symptoms: string; medical_history: string; existing_conditions: string; allergies: string; notes: string; registered_at: string;
  observations: Observation[]; explanations: Explanation[]; overrides: OverrideRec[]; ml_explain: string;
}
export interface AuditItem { id: number; created_at: string; patient_id: string | null; action: string; staff: string; previous: Record<string, unknown> | null; updated: Record<string, unknown> | null; detail: string }
export interface Stats {
  kpis: { total: number; awaiting_review: number; high_priority: number; incomplete: number; reassessment_due: number; overrides: number };
  distribution: Record<Category, number>; queue_preview: Patient[]; recent_updates: AuditItem[]; deterioration_alerts: Patient[];
  reassessment_activity: AuditItem[]; staff_activity: { by_staff: { staff: string; actions: number }[]; recent: AuditItem[] }; gemini_configured: boolean;
}
export interface Monitoring { recently_reassessed: Patient[]; concerning_changes: Patient[]; needs_review: Patient[]; incomplete: Patient[]; pending_count: number; feed: AuditItem[] }
export interface Metrics { selected_model: string; trained_at: string; dataset: { name: string; rows: number; positive_rate: number; test_rows: number }; caveat: string;
  models: Record<string, { precision: number; recall: number; f1: number; roc_auc: number; confusion_matrix: { tn: number; fp: number; fn: number; tp: number } }> }
export interface AppConfig { policy: { thresholds: Record<string, Record<string, number>>; change_rules: Record<string, { direction: string; delta: number }>; complaint_keywords: string[]; disclaimer: string };
  categories: Category[]; gemini_configured: boolean; gemini_model: string; reassess_minutes: number; ml_explain: string }
