-- FisioGest - 0004 Pacotes de Sessoes e Recorrencia

CREATE TYPE public.package_status AS ENUM (
  'active',
  'completed',
  'expired',
  'cancelled'
);

CREATE TABLE public.patient_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  institution_id uuid REFERENCES public.institutions(id) ON DELETE SET NULL,
  title text NOT NULL,
  total_sessions integer NOT NULL CHECK (total_sessions > 0),
  used_sessions integer NOT NULL DEFAULT 0 CHECK (used_sessions >= 0),
  package_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (package_value >= 0),
  start_date date NOT NULL DEFAULT current_date,
  expiration_date date,
  status public.package_status NOT NULL DEFAULT 'active',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_package_sessions_bounds CHECK (used_sessions <= total_sessions)
);

CREATE INDEX idx_patient_packages_prof_patient ON public.patient_packages(professional_id, patient_id, status);

ALTER TABLE public.patient_packages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "patient_packages_all_own" ON public.patient_packages
  FOR ALL USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());

CREATE TRIGGER trg_patient_packages_updated_at
  BEFORE UPDATE ON public.patient_packages
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER trg_audit_patient_packages
  AFTER INSERT OR UPDATE OR DELETE ON public.patient_packages
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

CREATE OR REPLACE FUNCTION public.consume_package_session(p_package_id uuid)
RETURNS public.patient_packages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_pkg public.patient_packages%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuario nao autenticado.';
  END IF;

  SELECT * INTO v_pkg
    FROM public.patient_packages
   WHERE id = p_package_id
     AND professional_id = v_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pacote nao encontrado ou acesso negado.';
  END IF;

  IF v_pkg.status <> 'active' THEN
    RAISE EXCEPTION 'Este pacote nao esta ativo.';
  END IF;

  IF v_pkg.used_sessions >= v_pkg.total_sessions THEN
    RAISE EXCEPTION 'Todas as sessoes deste pacote ja foram utilizadas.';
  END IF;

  UPDATE public.patient_packages
     SET used_sessions = used_sessions + 1,
         status = CASE WHEN used_sessions + 1 >= total_sessions THEN 'completed'::public.package_status ELSE status END
   WHERE id = v_pkg.id
   RETURNING * INTO v_pkg;

  RETURN v_pkg;
END;
$$;
