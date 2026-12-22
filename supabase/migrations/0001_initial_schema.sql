-- FisioGest - 0001 Initial Schema
-- Extensoes necessarias
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- Enums
CREATE TYPE public.attendance_modality AS ENUM (
  'home_care',
  'ilpi',
  'private_office',
  'insurance',
  'partnership'
);

CREATE TYPE public.patient_status AS ENUM (
  'active',
  'inactive',
  'monitoring',
  'discharged'
);

CREATE TYPE public.contact_type AS ENUM (
  'legal_guardian',
  'emergency',
  'family',
  'caregiver'
);

CREATE TYPE public.billing_model AS ENUM (
  'per_session',
  'percentage',
  'package',
  'fixed_monthly',
  'custom_agreement'
);

CREATE TYPE public.entity_status AS ENUM (
  'active',
  'inactive'
);

CREATE TYPE public.appointment_status AS ENUM (
  'scheduled',
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
  'rescheduled'
);

CREATE TYPE public.clinical_record_status AS ENUM (
  'active',
  'discharged',
  'archived'
);

CREATE TYPE public.assessment_type AS ENUM (
  'initial',
  'reassessment',
  'discharge'
);

CREATE TYPE public.treatment_plan_status AS ENUM (
  'active',
  'completed',
  'suspended',
  'revised'
);

CREATE TYPE public.treatment_goal_status AS ENUM (
  'pending',
  'in_progress',
  'achieved',
  'not_achieved'
);

CREATE TYPE public.measurement_category AS ENUM (
  'pain',
  'mobility',
  'strength',
  'balance',
  'gait',
  'rom',
  'custom_scale'
);

CREATE TYPE public.clinical_note_category AS ENUM (
  'observation',
  'hypothesis',
  'observed_result'
);

CREATE TYPE public.document_type AS ENUM (
  'registration_form',
  'initial_assessment',
  'evolution_report',
  'physio_report',
  'monitoring_report',
  'comparative_report',
  'therapeutic_plan',
  'monthly_report',
  'institution_report',
  'financial_report',
  'discharge_report',
  'exam_attachment',
  'consent_form',
  'other'
);

CREATE TYPE public.financial_source_type AS ENUM (
  'private_attendance',
  'institution',
  'insurance',
  'package',
  'other_service'
);

CREATE TYPE public.financial_status AS ENUM (
  'predicted',
  'pending',
  'partially_paid',
  'paid',
  'overdue',
  'cancelled'
);

CREATE TYPE public.payment_method AS ENUM (
  'pix',
  'cash',
  'bank_transfer',
  'credit_card',
  'debit_card',
  'boleto',
  'insurance_batch',
  'other'
);

CREATE TYPE public.expense_category AS ENUM (
  'fuel',
  'transport',
  'food',
  'materials',
  'equipment',
  'courses',
  'taxes',
  'other'
);

CREATE TYPE public.expense_status AS ENUM (
  'pending',
  'paid',
  'overdue',
  'cancelled'
);

CREATE TYPE public.audit_action AS ENUM (
  'INSERT',
  'UPDATE',
  'DELETE',
  'EXPORT',
  'VIEW_DOCUMENT',
  'ACCESS_DENIED'
);

CREATE TYPE public.lgpd_legal_basis AS ENUM (
  'health_protection',
  'explicit_consent',
  'contract_execution',
  'legal_obligation'
);

-- 1. Profiles (Profissionais)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  cpf_cnpj text,
  crefito text NOT NULL DEFAULT '',
  phone text,
  email text,
  address jsonb NOT NULL DEFAULT '{}'::jsonb,
  logo_path text,
  signature_path text,
  bank_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  preferences jsonb NOT NULL DEFAULT '{
    "default_duration_minutes": 50,
    "default_session_value": 150,
    "reassessment_interval_days": 30,
    "report_primary_color": "#0284c7",
    "report_secondary_color": "#059669",
    "report_footer_text": "Documento emitido eletronicamente via FisioGest.",
    "retention_years": 20
  }'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Patients
CREATE TABLE public.patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  birth_date date,
  cpf text,
  phone text NOT NULL DEFAULT '',
  email text,
  address jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Dados clinicos
  medical_diagnosis text,
  chief_complaint text,
  clinical_history text,
  comorbidities text,
  previous_surgeries text,
  medications text,
  allergies text,
  medical_restrictions text,
  physio_history text,
  functional_limitations text,
  therapeutic_objectives text,
  -- Dados administrativos
  modality public.attendance_modality NOT NULL DEFAULT 'home_care',
  financial_responsible_name text,
  financial_responsible_contact text,
  start_date date NOT NULL DEFAULT current_date,
  attendance_frequency text,
  agreed_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (agreed_value >= 0),
  status public.patient_status NOT NULL DEFAULT 'active',
  notes text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Patient Contacts
CREATE TABLE public.patient_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  contact_type public.contact_type NOT NULL DEFAULT 'emergency',
  full_name text NOT NULL,
  relationship text,
  phone text NOT NULL,
  email text,
  cpf text,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Institutions
CREATE TABLE public.institutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  cnpj text,
  address jsonb NOT NULL DEFAULT '{}'::jsonb,
  phone text,
  contact_person text,
  email text,
  commercial_info text,
  payment_terms text,
  billing_model public.billing_model NOT NULL DEFAULT 'per_session',
  billing_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (billing_value >= 0),
  billing_percentage numeric(5,2) CHECK (billing_percentage IS NULL OR (billing_percentage >= 0 AND billing_percentage <= 100)),
  contract_notes text,
  status public.entity_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Institution Patients
CREATE TABLE public.institution_patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  start_date date NOT NULL DEFAULT current_date,
  end_date date,
  custom_session_value numeric(12,2) CHECK (custom_session_value IS NULL OR custom_session_value >= 0),
  billing_model_override public.billing_model,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_institution_patient_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

-- 6. Appointments
CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  institution_id uuid REFERENCES public.institutions(id) ON DELETE SET NULL,
  scheduled_start timestamptz NOT NULL,
  scheduled_end timestamptz NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 480),
  modality public.attendance_modality NOT NULL DEFAULT 'home_care',
  location_address text,
  expected_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (expected_value >= 0),
  status public.appointment_status NOT NULL DEFAULT 'scheduled',
  cancellation_reason text,
  rescheduled_from_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  notes text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_appointment_time_range CHECK (scheduled_end > scheduled_start),
  CONSTRAINT excl_appointment_no_overlap EXCLUDE USING gist (
    professional_id WITH =,
    tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
  ) WHERE (status IN ('scheduled', 'confirmed', 'completed'))
);

-- 7. Clinical Records (1:1 com paciente)
CREATE TABLE public.clinical_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL UNIQUE REFERENCES public.patients(id) ON DELETE CASCADE,
  record_number text NOT NULL,
  opened_at date NOT NULL DEFAULT current_date,
  status public.clinical_record_status NOT NULL DEFAULT 'active',
  reassessment_interval_days integer NOT NULL DEFAULT 30 CHECK (reassessment_interval_days > 0),
  next_reassessment_date date,
  discharge_date date,
  discharge_summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Assessments
CREATE TABLE public.assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  clinical_record_id uuid NOT NULL REFERENCES public.clinical_records(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  assessment_type public.assessment_type NOT NULL,
  assessment_date timestamptz NOT NULL DEFAULT now(),
  anamnesis jsonb NOT NULL DEFAULT '{}'::jsonb,
  functional_assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  mobility_assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  muscle_strength jsonb NOT NULL DEFAULT '{}'::jsonb,
  balance_assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  gait_assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  range_of_motion jsonb NOT NULL DEFAULT '{}'::jsonb,
  pain_assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  clinical_observations text,
  clinical_hypotheses text,
  observed_results text,
  therapeutic_objectives text,
  treatment_plan_summary text,
  professional_name text NOT NULL,
  professional_crefito text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Treatment Plans
CREATE TABLE public.treatment_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  clinical_record_id uuid NOT NULL REFERENCES public.clinical_records(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  title text NOT NULL,
  clinical_objectives text NOT NULL,
  conducts text NOT NULL,
  frequency_description text,
  start_date date NOT NULL DEFAULT current_date,
  expected_end_date date,
  status public.treatment_plan_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Treatment Goals
CREATE TABLE public.treatment_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  treatment_plan_id uuid NOT NULL REFERENCES public.treatment_plans(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  target_date date,
  achieved_at date,
  status public.treatment_goal_status NOT NULL DEFAULT 'pending',
  progress_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Clinical Evolutions (IMUTAVEL apos insercao)
CREATE TABLE public.clinical_evolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  clinical_record_id uuid NOT NULL REFERENCES public.clinical_records(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  appointment_id uuid UNIQUE REFERENCES public.appointments(id) ON DELETE SET NULL,
  session_datetime timestamptz NOT NULL DEFAULT now(),
  reported_complaints text NOT NULL,
  observed_condition text NOT NULL,
  procedures_performed text NOT NULL,
  exercises_applied text NOT NULL,
  attendance_response text NOT NULL,
  intercurrences text,
  conducts text NOT NULL,
  orientations text,
  next_session_plan text,
  clinical_observations text,
  clinical_hypotheses text,
  observed_results text,
  professional_name text NOT NULL,
  professional_crefito text NOT NULL,
  is_locked boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Clinical Evolution Amendments (Historico preservado de aditamentos)
CREATE TABLE public.clinical_evolution_amendments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  evolution_id uuid NOT NULL REFERENCES public.clinical_evolutions(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  amendment_number integer NOT NULL,
  justification text NOT NULL CHECK (char_length(trim(justification)) >= 10),
  amended_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  additional_notes text NOT NULL,
  professional_name text NOT NULL,
  professional_crefito text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (evolution_id, amendment_number)
);

-- 13. Functional Measurements
CREATE TABLE public.functional_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  clinical_record_id uuid NOT NULL REFERENCES public.clinical_records(id) ON DELETE CASCADE,
  assessment_id uuid REFERENCES public.assessments(id) ON DELETE SET NULL,
  evolution_id uuid REFERENCES public.clinical_evolutions(id) ON DELETE SET NULL,
  measured_at timestamptz NOT NULL DEFAULT now(),
  category public.measurement_category NOT NULL,
  scale_name text NOT NULL,
  numeric_value numeric(10,2),
  max_scale_value numeric(10,2),
  unit text,
  body_region text,
  category_note_type public.clinical_note_category NOT NULL DEFAULT 'observed_result',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. Documents
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES public.patients(id) ON DELETE CASCADE,
  institution_id uuid REFERENCES public.institutions(id) ON DELETE SET NULL,
  document_type public.document_type NOT NULL,
  title text NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'clinical-documents',
  storage_path text NOT NULL,
  mime_type text,
  file_size_bytes bigint CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  is_generated_pdf boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 15. Financial Transactions
CREATE TABLE public.financial_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL,
  institution_id uuid REFERENCES public.institutions(id) ON DELETE SET NULL,
  appointment_id uuid UNIQUE REFERENCES public.appointments(id) ON DELETE SET NULL,
  source_type public.financial_source_type NOT NULL DEFAULT 'private_attendance',
  description text NOT NULL,
  competence_date date NOT NULL DEFAULT current_date,
  due_date date NOT NULL DEFAULT current_date,
  expected_amount numeric(12,2) NOT NULL CHECK (expected_amount >= 0),
  billed_amount numeric(12,2) NOT NULL CHECK (billed_amount >= 0),
  received_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (received_amount >= 0),
  status public.financial_status NOT NULL DEFAULT 'pending',
  payment_condition text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 16. Payment Records
CREATE TABLE public.payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  transaction_id uuid NOT NULL REFERENCES public.financial_transactions(id) ON DELETE CASCADE,
  payment_date date NOT NULL DEFAULT current_date,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  payment_method public.payment_method NOT NULL DEFAULT 'pix',
  reference_code text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 17. Expenses
CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category public.expense_category NOT NULL,
  description text NOT NULL,
  competence_date date NOT NULL DEFAULT current_date,
  due_date date NOT NULL DEFAULT current_date,
  paid_date date,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  status public.expense_status NOT NULL DEFAULT 'pending',
  payment_method text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 18. Audit Logs
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  table_name text NOT NULL,
  record_id uuid,
  action public.audit_action NOT NULL,
  old_data jsonb,
  new_data jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 19. Consent Records (LGPD)
CREATE TABLE public.consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  legal_basis public.lgpd_legal_basis NOT NULL DEFAULT 'health_protection',
  purpose text NOT NULL,
  granted boolean NOT NULL DEFAULT true,
  granted_by text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indices de performance e isolamento por tenant
CREATE INDEX idx_patients_prof_status ON public.patients(professional_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_patient_contacts_patient ON public.patient_contacts(professional_id, patient_id);
CREATE INDEX idx_institutions_prof_status ON public.institutions(professional_id, status);
CREATE INDEX idx_inst_patients_inst ON public.institution_patients(professional_id, institution_id, is_active);
CREATE INDEX idx_inst_patients_pat ON public.institution_patients(professional_id, patient_id, is_active);
CREATE UNIQUE INDEX uidx_active_inst_patient ON public.institution_patients(institution_id, patient_id) WHERE is_active = true;
CREATE INDEX idx_appointments_prof_date ON public.appointments(professional_id, scheduled_start, status);
CREATE INDEX idx_appointments_patient ON public.appointments(professional_id, patient_id);
CREATE INDEX idx_assessments_patient_date ON public.assessments(professional_id, patient_id, assessment_date DESC);
CREATE INDEX idx_evolutions_patient_date ON public.clinical_evolutions(professional_id, patient_id, session_datetime DESC);
CREATE INDEX idx_amendments_evolution ON public.clinical_evolution_amendments(professional_id, evolution_id, amendment_number);
CREATE INDEX idx_treatment_plans_patient ON public.treatment_plans(professional_id, patient_id, status);
CREATE INDEX idx_treatment_goals_plan ON public.treatment_goals(professional_id, treatment_plan_id, status);
CREATE INDEX idx_measurements_patient_cat ON public.functional_measurements(professional_id, patient_id, category, measured_at);
CREATE INDEX idx_documents_patient ON public.documents(professional_id, patient_id);
CREATE INDEX idx_fin_tx_prof_status_due ON public.financial_transactions(professional_id, status, due_date);
CREATE INDEX idx_fin_tx_inst ON public.financial_transactions(professional_id, institution_id);
CREATE INDEX idx_payment_records_tx ON public.payment_records(professional_id, transaction_id);
CREATE INDEX idx_expenses_prof_status_due ON public.expenses(professional_id, status, due_date);
CREATE INDEX idx_audit_logs_prof_date ON public.audit_logs(professional_id, created_at DESC);
CREATE INDEX idx_consent_records_patient ON public.consent_records(professional_id, patient_id);
