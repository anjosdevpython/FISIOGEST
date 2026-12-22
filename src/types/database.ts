export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AttendanceModality = 'home_care' | 'ilpi' | 'private_office' | 'insurance' | 'partnership';
export type PatientStatus = 'active' | 'inactive' | 'monitoring' | 'discharged';
export type ContactType = 'legal_guardian' | 'emergency' | 'family' | 'caregiver';
export type BillingModel = 'per_session' | 'percentage' | 'package' | 'fixed_monthly' | 'custom_agreement';
export type EntityStatus = 'active' | 'inactive';
export type AppointmentStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show' | 'rescheduled';
export type ClinicalRecordStatus = 'active' | 'discharged' | 'archived';
export type AssessmentType = 'initial' | 'reassessment' | 'discharge';
export type TreatmentPlanStatus = 'active' | 'completed' | 'suspended' | 'revised';
export type TreatmentGoalStatus = 'pending' | 'in_progress' | 'achieved' | 'not_achieved';
export type MeasurementCategory = 'pain' | 'mobility' | 'strength' | 'balance' | 'gait' | 'rom' | 'custom_scale';
export type ClinicalNoteCategory = 'observation' | 'hypothesis' | 'observed_result';
export type DocumentType =
  | 'registration_form'
  | 'initial_assessment'
  | 'evolution_report'
  | 'physio_report'
  | 'monitoring_report'
  | 'comparative_report'
  | 'therapeutic_plan'
  | 'monthly_report'
  | 'institution_report'
  | 'financial_report'
  | 'discharge_report'
  | 'exam_attachment'
  | 'consent_form'
  | 'other';
export type FinancialSourceType = 'private_attendance' | 'institution' | 'insurance' | 'package' | 'other_service';
export type FinancialStatus = 'predicted' | 'pending' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';
export type PaymentMethod =
  | 'pix'
  | 'cash'
  | 'bank_transfer'
  | 'credit_card'
  | 'debit_card'
  | 'boleto'
  | 'insurance_batch'
  | 'other';
export type ExpenseCategory = 'fuel' | 'transport' | 'food' | 'materials' | 'equipment' | 'courses' | 'taxes' | 'other';
export type ExpenseStatus = 'pending' | 'paid' | 'overdue' | 'cancelled';
export type AuditAction = 'INSERT' | 'UPDATE' | 'DELETE' | 'EXPORT' | 'VIEW_DOCUMENT' | 'ACCESS_DENIED';
export type LgpdLegalBasis = 'health_protection' | 'explicit_consent' | 'contract_execution' | 'legal_obligation';

export interface AddressData {
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  [key: string]: string | undefined;
}

export interface BankDetailsData {
  bank_name?: string;
  agency?: string;
  account?: string;
  account_type?: string;
  pix_key?: string;
  [key: string]: string | undefined;
}

export interface ProfilePreferences {
  default_duration_minutes?: number;
  default_session_value?: number;
  reassessment_interval_days?: number;
  report_primary_color?: string;
  report_secondary_color?: string;
  report_footer_text?: string;
  retention_years?: number;
  [key: string]: string | number | undefined;
}

export interface Profile {
  id: string;
  full_name: string;
  cpf_cnpj: string | null;
  crefito: string;
  phone: string | null;
  email: string | null;
  address: AddressData;
  logo_path: string | null;
  signature_path: string | null;
  bank_details: BankDetailsData;
  preferences: ProfilePreferences;
  created_at: string;
  updated_at: string;
}

export interface Patient {
  id: string;
  professional_id: string;
  full_name: string;
  birth_date: string | null;
  cpf: string | null;
  phone: string;
  email: string | null;
  address: AddressData;
  medical_diagnosis: string | null;
  chief_complaint: string | null;
  clinical_history: string | null;
  comorbidities: string | null;
  previous_surgeries: string | null;
  medications: string | null;
  allergies: string | null;
  medical_restrictions: string | null;
  physio_history: string | null;
  functional_limitations: string | null;
  therapeutic_objectives: string | null;
  modality: AttendanceModality;
  financial_responsible_name: string | null;
  financial_responsible_contact: string | null;
  start_date: string;
  attendance_frequency: string | null;
  agreed_value: number;
  status: PatientStatus;
  notes: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PatientContact {
  id: string;
  professional_id: string;
  patient_id: string;
  contact_type: ContactType;
  full_name: string;
  relationship: string | null;
  phone: string;
  email: string | null;
  cpf: string | null;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface Institution {
  id: string;
  professional_id: string;
  name: string;
  cnpj: string | null;
  address: AddressData;
  phone: string | null;
  contact_person: string | null;
  email: string | null;
  commercial_info: string | null;
  payment_terms: string | null;
  billing_model: BillingModel;
  billing_value: number;
  billing_percentage: number | null;
  contract_notes: string | null;
  status: EntityStatus;
  created_at: string;
  updated_at: string;
}

export interface InstitutionPatient {
  id: string;
  professional_id: string;
  institution_id: string;
  patient_id: string;
  start_date: string;
  end_date: string | null;
  custom_session_value: number | null;
  billing_model_override: BillingModel | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Appointment {
  id: string;
  professional_id: string;
  patient_id: string;
  institution_id: string | null;
  scheduled_start: string;
  scheduled_end: string;
  duration_minutes: number;
  modality: AttendanceModality;
  location_address: string | null;
  expected_value: number;
  status: AppointmentStatus;
  cancellation_reason: string | null;
  rescheduled_from_id: string | null;
  notes: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClinicalRecord {
  id: string;
  professional_id: string;
  patient_id: string;
  record_number: string;
  opened_at: string;
  status: ClinicalRecordStatus;
  reassessment_interval_days: number;
  next_reassessment_date: string | null;
  discharge_date: string | null;
  discharge_summary: string | null;
  created_at: string;
  updated_at: string;
}

export interface Assessment {
  id: string;
  professional_id: string;
  clinical_record_id: string;
  patient_id: string;
  assessment_type: AssessmentType;
  assessment_date: string;
  anamnesis: Record<string, Json>;
  functional_assessment: Record<string, Json>;
  mobility_assessment: Record<string, Json>;
  muscle_strength: Record<string, Json>;
  balance_assessment: Record<string, Json>;
  gait_assessment: Record<string, Json>;
  range_of_motion: Record<string, Json>;
  pain_assessment: Record<string, Json>;
  clinical_observations: string | null;
  clinical_hypotheses: string | null;
  observed_results: string | null;
  therapeutic_objectives: string | null;
  treatment_plan_summary: string | null;
  professional_name: string;
  professional_crefito: string;
  created_at: string;
  updated_at: string;
}

export interface TreatmentPlan {
  id: string;
  professional_id: string;
  clinical_record_id: string;
  patient_id: string;
  title: string;
  clinical_objectives: string;
  conducts: string;
  frequency_description: string | null;
  start_date: string;
  expected_end_date: string | null;
  status: TreatmentPlanStatus;
  created_at: string;
  updated_at: string;
}

export interface TreatmentGoal {
  id: string;
  professional_id: string;
  treatment_plan_id: string;
  patient_id: string;
  title: string;
  description: string | null;
  target_date: string | null;
  achieved_at: string | null;
  status: TreatmentGoalStatus;
  progress_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClinicalEvolution {
  id: string;
  professional_id: string;
  clinical_record_id: string;
  patient_id: string;
  appointment_id: string | null;
  session_datetime: string;
  reported_complaints: string;
  observed_condition: string;
  procedures_performed: string;
  exercises_applied: string;
  attendance_response: string;
  intercurrences: string | null;
  conducts: string;
  orientations: string | null;
  next_session_plan: string | null;
  clinical_observations: string | null;
  clinical_hypotheses: string | null;
  observed_results: string | null;
  professional_name: string;
  professional_crefito: string;
  is_locked: boolean;
  created_at: string;
}

export interface ClinicalEvolutionAmendment {
  id: string;
  professional_id: string;
  evolution_id: string;
  patient_id: string;
  amendment_number: number;
  justification: string;
  amended_fields: Record<string, Json>;
  additional_notes: string;
  professional_name: string;
  professional_crefito: string;
  created_at: string;
}

export interface FunctionalMeasurement {
  id: string;
  professional_id: string;
  patient_id: string;
  clinical_record_id: string;
  assessment_id: string | null;
  evolution_id: string | null;
  measured_at: string;
  category: MeasurementCategory;
  scale_name: string;
  numeric_value: number | null;
  max_scale_value: number | null;
  unit: string | null;
  body_region: string | null;
  category_note_type: ClinicalNoteCategory;
  notes: string | null;
  created_at: string;
}

export interface ClinicalDocument {
  id: string;
  professional_id: string;
  patient_id: string | null;
  institution_id: string | null;
  document_type: DocumentType;
  title: string;
  storage_bucket: string;
  storage_path: string;
  mime_type: string | null;
  file_size_bytes: number | null;
  is_generated_pdf: boolean;
  created_at: string;
}

export interface FinancialTransaction {
  id: string;
  professional_id: string;
  patient_id: string | null;
  institution_id: string | null;
  appointment_id: string | null;
  source_type: FinancialSourceType;
  description: string;
  competence_date: string;
  due_date: string;
  expected_amount: number;
  billed_amount: number;
  received_amount: number;
  status: FinancialStatus;
  payment_condition: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentRecord {
  id: string;
  professional_id: string;
  transaction_id: string;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_code: string | null;
  notes: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  professional_id: string;
  category: ExpenseCategory;
  description: string;
  competence_date: string;
  due_date: string;
  paid_date: string | null;
  amount: number;
  status: ExpenseStatus;
  payment_method: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  professional_id: string;
  actor_id: string;
  table_name: string;
  record_id: string | null;
  action: AuditAction;
  old_data: Json | null;
  new_data: Json | null;
  metadata: Json;
  created_at: string;
}

export interface ConsentRecord {
  id: string;
  professional_id: string;
  patient_id: string;
  legal_basis: LgpdLegalBasis;
  purpose: string;
  granted: boolean;
  granted_by: string;
  granted_at: string;
  revoked_at: string | null;
  document_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
