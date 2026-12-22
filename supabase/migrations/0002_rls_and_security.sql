-- FisioGest - 0002 RLS Policies & Storage Security

-- Habilitar RLS em todas as tabelas
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treatment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treatment_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_evolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_evolution_amendments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.functional_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;

-- Profiles: usuario so acessa o proprio perfil
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (id = auth.uid());
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Macro conceitual: isolamento estrito por professional_id = auth.uid()
-- Patients
CREATE POLICY "patients_all_own" ON public.patients
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Patient Contacts
CREATE POLICY "patient_contacts_all_own" ON public.patient_contacts
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Institutions
CREATE POLICY "institutions_all_own" ON public.institutions
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Institution Patients
CREATE POLICY "institution_patients_all_own" ON public.institution_patients
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Appointments
CREATE POLICY "appointments_all_own" ON public.appointments
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Clinical Records
CREATE POLICY "clinical_records_select_own" ON public.clinical_records
  FOR SELECT USING (professional_id = auth.uid());
CREATE POLICY "clinical_records_insert_own" ON public.clinical_records
  FOR INSERT WITH CHECK (professional_id = auth.uid());
CREATE POLICY "clinical_records_update_own" ON public.clinical_records
  FOR UPDATE USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Assessments
CREATE POLICY "assessments_select_own" ON public.assessments
  FOR SELECT USING (professional_id = auth.uid());
CREATE POLICY "assessments_insert_own" ON public.assessments
  FOR INSERT WITH CHECK (professional_id = auth.uid());
CREATE POLICY "assessments_update_own" ON public.assessments
  FOR UPDATE USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Treatment Plans
CREATE POLICY "treatment_plans_all_own" ON public.treatment_plans
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Treatment Goals
CREATE POLICY "treatment_goals_all_own" ON public.treatment_goals
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Clinical Evolutions (Somente SELECT e INSERT; imutavel)
CREATE POLICY "clinical_evolutions_select_own" ON public.clinical_evolutions
  FOR SELECT USING (professional_id = auth.uid());
CREATE POLICY "clinical_evolutions_insert_own" ON public.clinical_evolutions
  FOR INSERT WITH CHECK (professional_id = auth.uid());

-- Clinical Evolution Amendments (Somente SELECT e INSERT; imutavel)
CREATE POLICY "clinical_evolution_amendments_select_own" ON public.clinical_evolution_amendments
  FOR SELECT USING (professional_id = auth.uid());
CREATE POLICY "clinical_evolution_amendments_insert_own" ON public.clinical_evolution_amendments
  FOR INSERT WITH CHECK (professional_id = auth.uid());

-- Functional Measurements
CREATE POLICY "functional_measurements_all_own" ON public.functional_measurements
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Documents
CREATE POLICY "documents_all_own" ON public.documents
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Financial Transactions
CREATE POLICY "financial_transactions_all_own" ON public.financial_transactions
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Payment Records
CREATE POLICY "payment_records_all_own" ON public.payment_records
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Expenses
CREATE POLICY "expenses_all_own" ON public.expenses
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Audit Logs (Somente SELECT proprio e INSERT proprio para eventos de leitura/exportacao)
CREATE POLICY "audit_logs_select_own" ON public.audit_logs
  FOR SELECT USING (professional_id = auth.uid());
CREATE POLICY "audit_logs_insert_own" ON public.audit_logs
  FOR INSERT WITH CHECK (professional_id = auth.uid() AND actor_id = auth.uid());

-- Consent Records
CREATE POLICY "consent_records_all_own" ON public.consent_records
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

-- Buckets Privados no Supabase Storage
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'clinical-documents',
    'clinical-documents',
    false,
    5242880,
    ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
  ),
  (
    'professional-assets',
    'professional-assets',
    false,
    2097152,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS: primeiro segmento do path deve ser auth.uid()
CREATE POLICY "storage_clinical_docs_select_own" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'clinical-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_clinical_docs_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'clinical-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_clinical_docs_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'clinical-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_prof_assets_select_own" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'professional-assets'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_prof_assets_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'professional-assets'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_prof_assets_update_own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'professional-assets'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_prof_assets_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'professional-assets'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
