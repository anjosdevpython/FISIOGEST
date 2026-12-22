-- FisioGest - 0003 Functions, Triggers, Immutability, Financial & Atomic RPCs

-- 1. Atualiza updated_at automaticamente
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_patients_updated_at BEFORE UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_patient_contacts_updated_at BEFORE UPDATE ON public.patient_contacts FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_institutions_updated_at BEFORE UPDATE ON public.institutions FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_inst_patients_updated_at BEFORE UPDATE ON public.institution_patients FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_appointments_updated_at BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_clinical_records_updated_at BEFORE UPDATE ON public.clinical_records FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_assessments_updated_at BEFORE UPDATE ON public.assessments FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_treatment_plans_updated_at BEFORE UPDATE ON public.treatment_plans FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_treatment_goals_updated_at BEFORE UPDATE ON public.treatment_goals FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_fin_tx_updated_at BEFORE UPDATE ON public.financial_transactions FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_expenses_updated_at BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_consent_records_updated_at BEFORE UPDATE ON public.consent_records FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Cria profile automaticamente quando um usuario se cadastra no Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, crefito)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'crefito', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Cria clinical_record automaticamente ao cadastrar paciente
CREATE OR REPLACE FUNCTION public.handle_new_patient_clinical_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record_num text;
BEGIN
  v_record_num := 'PR-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(NEW.id::text, '-', '') from 1 for 6));
  INSERT INTO public.clinical_records (
    professional_id,
    patient_id,
    record_number,
    next_reassessment_date
  )
  VALUES (
    NEW.professional_id,
    NEW.id,
    v_record_num,
    current_date + 30
  )
  ON CONFLICT (patient_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_patient_create_clinical_record
  AFTER INSERT ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_patient_clinical_record();

-- 4. Imutabilidade de Evolucoes Clinicas e Aditamentos (RN01 / LGPD / CFM-COFFITO)
CREATE OR REPLACE FUNCTION public.prevent_clinical_evolution_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Evolucoes clinicas sao registros imutaveis e nao podem ser alteradas ou excluidas diretamente. Registre um aditamento formal.';
END;
$$;

CREATE TRIGGER trg_clinical_evolutions_immutable
  BEFORE UPDATE OR DELETE ON public.clinical_evolutions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_clinical_evolution_mutation();

CREATE TRIGGER trg_clinical_evolution_amendments_immutable
  BEFORE UPDATE OR DELETE ON public.clinical_evolution_amendments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_clinical_evolution_mutation();

-- Auto-incremento do numero do aditamento por evolucao
CREATE OR REPLACE FUNCTION public.set_amendment_number()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_next_num integer;
BEGIN
  SELECT COALESCE(MAX(amendment_number), 0) + 1
    INTO v_next_num
    FROM public.clinical_evolution_amendments
   WHERE evolution_id = NEW.evolution_id;

  NEW.amendment_number := v_next_num;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_amendment_number
  BEFORE INSERT ON public.clinical_evolution_amendments
  FOR EACH ROW EXECUTE FUNCTION public.set_amendment_number();

-- 5. Recalcula status financeiro com base em payment_records (nunca marca recebido sozinho)
CREATE OR REPLACE FUNCTION public.sync_transaction_payment_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id uuid;
  v_total_received numeric(12,2);
  v_billed numeric(12,2);
  v_current_status public.financial_status;
  v_due_date date;
  v_new_status public.financial_status;
BEGIN
  v_tx_id := COALESCE(NEW.transaction_id, OLD.transaction_id);

  SELECT COALESCE(SUM(amount), 0)
    INTO v_total_received
    FROM public.payment_records
   WHERE transaction_id = v_tx_id;

  SELECT billed_amount, status, due_date
    INTO v_billed, v_current_status, v_due_date
    FROM public.financial_transactions
   WHERE id = v_tx_id
   FOR UPDATE;

  IF NOT FOUND OR v_current_status = 'cancelled' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF v_total_received > v_billed THEN
    RAISE EXCEPTION 'Total recebido (%) excede o valor faturado (%).', v_total_received, v_billed;
  END IF;

  IF v_total_received = 0 THEN
    IF v_due_date < current_date THEN
      v_new_status := 'overdue';
    ELSE
      v_new_status := 'pending';
    END IF;
  ELSIF v_total_received < v_billed THEN
    v_new_status := 'partially_paid';
  ELSE
    v_new_status := 'paid';
  END IF;

  UPDATE public.financial_transactions
     SET received_amount = v_total_received,
         status = v_new_status
   WHERE id = v_tx_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_payment_records_sync
  AFTER INSERT OR UPDATE OR DELETE ON public.payment_records
  FOR EACH ROW EXECUTE FUNCTION public.sync_transaction_payment_status();

-- 6. Trilha de auditoria automatica para tabelas sensiveis
CREATE OR REPLACE FUNCTION public.record_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prof_id uuid;
  v_rec_id uuid;
  v_old jsonb;
  v_new jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_prof_id := OLD.professional_id;
    v_rec_id := OLD.id;
    v_old := to_jsonb(OLD);
    v_new := NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    v_prof_id := NEW.professional_id;
    v_rec_id := NEW.id;
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
  ELSE
    v_prof_id := NEW.professional_id;
    v_rec_id := NEW.id;
    v_old := NULL;
    v_new := to_jsonb(NEW);
  END IF;

  INSERT INTO public.audit_logs (
    professional_id,
    actor_id,
    table_name,
    record_id,
    action,
    old_data,
    new_data
  ) VALUES (
    v_prof_id,
    COALESCE(auth.uid(), v_prof_id),
    TG_TABLE_NAME,
    v_rec_id,
    TG_OP::public.audit_action,
    v_old,
    v_new
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_audit_patients AFTER INSERT OR UPDATE OR DELETE ON public.patients FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER trg_audit_assessments AFTER INSERT OR UPDATE OR DELETE ON public.assessments FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER trg_audit_evolutions AFTER INSERT ON public.clinical_evolutions FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER trg_audit_amendments AFTER INSERT ON public.clinical_evolution_amendments FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER trg_audit_documents AFTER INSERT OR DELETE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER trg_audit_financial_tx AFTER INSERT OR UPDATE OR DELETE ON public.financial_transactions FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER trg_audit_payment_records AFTER INSERT OR UPDATE OR DELETE ON public.payment_records FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER trg_audit_consent_records AFTER INSERT OR UPDATE OR DELETE ON public.consent_records FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- 7. Atualiza next_reassessment_date no prontuario ao registrar avaliacao
CREATE OR REPLACE FUNCTION public.update_next_reassessment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_interval integer;
BEGIN
  SELECT reassessment_interval_days
    INTO v_interval
    FROM public.clinical_records
   WHERE id = NEW.clinical_record_id;

  IF NEW.assessment_type IN ('initial', 'reassessment') THEN
    UPDATE public.clinical_records
       SET next_reassessment_date = (NEW.assessment_date::date + COALESCE(v_interval, 30))
     WHERE id = NEW.clinical_record_id;
  ELSIF NEW.assessment_type = 'discharge' THEN
    UPDATE public.clinical_records
       SET status = 'discharged',
           discharge_date = NEW.assessment_date::date,
           next_reassessment_date = NULL
     WHERE id = NEW.clinical_record_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_assessment_update_record
  AFTER INSERT ON public.assessments
  FOR EACH ROW EXECUTE FUNCTION public.update_next_reassessment();

-- 8. RPC Atomica: Concluir Agendamento (gera financeiro pendente sem duplicar)
CREATE OR REPLACE FUNCTION public.complete_appointment(
  p_appointment_id uuid,
  p_create_financial boolean DEFAULT true,
  p_billed_amount numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_appt public.appointments%ROWTYPE;
  v_patient_name text;
  v_source_type public.financial_source_type;
  v_amount numeric(12,2);
  v_tx_id uuid;
  v_inst public.institutions%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuario nao autenticado.';
  END IF;

  SELECT * INTO v_appt
    FROM public.appointments
   WHERE id = p_appointment_id
     AND professional_id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agendamento nao encontrado ou acesso negado.';
  END IF;

  IF v_appt.status = 'completed' THEN
    RAISE EXCEPTION 'Este atendimento ja foi concluido anteriormente.';
  END IF;

  IF v_appt.status IN ('cancelled', 'rescheduled') THEN
    RAISE EXCEPTION 'Nao e possivel concluir um agendamento cancelado ou reagendado.';
  END IF;

  UPDATE public.appointments
     SET status = 'completed',
         completed_at = now()
   WHERE id = v_appt.id;

  SELECT full_name INTO v_patient_name
    FROM public.patients
   WHERE id = v_appt.patient_id;

  IF p_create_financial THEN
    -- Evita duplicidade por appointment_id UNIQUE
    SELECT id INTO v_tx_id
      FROM public.financial_transactions
     WHERE appointment_id = v_appt.id;

    IF v_tx_id IS NULL THEN
      v_amount := COALESCE(p_billed_amount, v_appt.expected_value, 0);

      IF v_appt.institution_id IS NOT NULL THEN
        SELECT * INTO v_inst FROM public.institutions WHERE id = v_appt.institution_id;
        v_source_type := 'institution';
        IF p_billed_amount IS NULL AND v_inst.billing_model = 'percentage' AND v_inst.billing_percentage IS NOT NULL THEN
          v_amount := round(v_amount * (v_inst.billing_percentage / 100.0), 2);
        END IF;
      ELSIF v_appt.modality = 'insurance' THEN
        v_source_type := 'insurance';
      ELSE
        v_source_type := 'private_attendance';
      END IF;

      -- Nota: status e sempre 'pending' e received_amount = 0 (nunca contabiliza recebido automaticamente)
      IF v_amount > 0 THEN
        INSERT INTO public.financial_transactions (
          professional_id,
          patient_id,
          institution_id,
          appointment_id,
          source_type,
          description,
          competence_date,
          due_date,
          expected_amount,
          billed_amount,
          received_amount,
          status
        ) VALUES (
          v_user_id,
          v_appt.patient_id,
          v_appt.institution_id,
          v_appt.id,
          v_source_type,
          'Atendimento - ' || COALESCE(v_patient_name, 'Paciente') || ' (' || to_char(v_appt.scheduled_start AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') || ')',
          (v_appt.scheduled_start AT TIME ZONE 'America/Sao_Paulo')::date,
          (v_appt.scheduled_start AT TIME ZONE 'America/Sao_Paulo')::date,
          v_appt.expected_value,
          v_amount,
          0,
          'pending'
        )
        RETURNING id INTO v_tx_id;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'appointment_id', v_appt.id,
    'status', 'completed',
    'transaction_id', v_tx_id
  );
END;
$$;

-- 9. RPC LGPD: Exportacao completa dos dados de um paciente para portabilidade
CREATE OR REPLACE FUNCTION public.export_patient_lgpd_data(p_patient_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_patient jsonb;
  v_result jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuario nao autenticado.';
  END IF;

  SELECT to_jsonb(p.*) INTO v_patient
    FROM public.patients p
   WHERE p.id = p_patient_id
     AND p.professional_id = v_user_id;

  IF v_patient IS NULL THEN
    RAISE EXCEPTION 'Paciente nao encontrado ou acesso negado.';
  END IF;

  v_result := jsonb_build_object(
    'exported_at', now(),
    'patient', v_patient,
    'contacts', COALESCE((SELECT jsonb_agg(c.*) FROM public.patient_contacts c WHERE c.patient_id = p_patient_id AND c.professional_id = v_user_id), '[]'::jsonb),
    'clinical_record', (SELECT to_jsonb(cr.*) FROM public.clinical_records cr WHERE cr.patient_id = p_patient_id AND cr.professional_id = v_user_id),
    'assessments', COALESCE((SELECT jsonb_agg(a.* ORDER BY a.assessment_date DESC) FROM public.assessments a WHERE a.patient_id = p_patient_id AND a.professional_id = v_user_id), '[]'::jsonb),
    'evolutions', COALESCE((SELECT jsonb_agg(e.* ORDER BY e.session_datetime DESC) FROM public.clinical_evolutions e WHERE e.patient_id = p_patient_id AND e.professional_id = v_user_id), '[]'::jsonb),
    'amendments', COALESCE((SELECT jsonb_agg(am.* ORDER BY am.created_at ASC) FROM public.clinical_evolution_amendments am WHERE am.patient_id = p_patient_id AND am.professional_id = v_user_id), '[]'::jsonb),
    'treatment_plans', COALESCE((SELECT jsonb_agg(tp.*) FROM public.treatment_plans tp WHERE tp.patient_id = p_patient_id AND tp.professional_id = v_user_id), '[]'::jsonb),
    'treatment_goals', COALESCE((SELECT jsonb_agg(tg.*) FROM public.treatment_goals tg WHERE tg.patient_id = p_patient_id AND tg.professional_id = v_user_id), '[]'::jsonb),
    'measurements', COALESCE((SELECT jsonb_agg(fm.* ORDER BY fm.measured_at DESC) FROM public.functional_measurements fm WHERE fm.patient_id = p_patient_id AND fm.professional_id = v_user_id), '[]'::jsonb),
    'appointments', COALESCE((SELECT jsonb_agg(ap.* ORDER BY ap.scheduled_start DESC) FROM public.appointments ap WHERE ap.patient_id = p_patient_id AND ap.professional_id = v_user_id), '[]'::jsonb),
    'financial_transactions', COALESCE((SELECT jsonb_agg(ft.* ORDER BY ft.competence_date DESC) FROM public.financial_transactions ft WHERE ft.patient_id = p_patient_id AND ft.professional_id = v_user_id), '[]'::jsonb),
    'consents', COALESCE((SELECT jsonb_agg(co.*) FROM public.consent_records co WHERE co.patient_id = p_patient_id AND co.professional_id = v_user_id), '[]'::jsonb)
  );

  INSERT INTO public.audit_logs (
    professional_id,
    actor_id,
    table_name,
    record_id,
    action,
    metadata
  ) VALUES (
    v_user_id,
    v_user_id,
    'patients',
    p_patient_id,
    'EXPORT',
    jsonb_build_object('scope', 'lgpd_full_patient_export')
  );

  RETURN v_result;
END;
$$;
