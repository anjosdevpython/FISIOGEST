import { z } from 'zod';
import { normalizeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type PackageStatus = 'active' | 'completed' | 'expired' | 'cancelled';

export interface PatientPackage {
  id: string;
  professional_id: string;
  patient_id: string;
  institution_id: string | null;
  title: string;
  total_sessions: number;
  used_sessions: number;
  package_value: number;
  start_date: string;
  expiration_date: string | null;
  status: PackageStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export const packageSchema = z.object({
  patient_id: z.string().uuid('Selecione um paciente.'),
  title: z.string().min(3, 'Informe o titulo do pacote.'),
  total_sessions: z.number().int().min(1, 'Minimo de 1 sessao.').max(200),
  package_value: z.number().min(0, 'Valor deve ser positivo ou zero.'),
  start_date: z.string().min(1),
  expiration_date: z.string().optional().nullable(),
  create_financial: z.boolean(),
  notes: z.string().optional().nullable(),
});

export type PackageFormValues = z.infer<typeof packageSchema>;

export function getPackageRemainingSessions(pkg: Pick<PatientPackage, 'total_sessions' | 'used_sessions'>): number {
  return Math.max(0, Number(pkg.total_sessions) - Number(pkg.used_sessions));
}

export function isPackageLowBalance(pkg: Pick<PatientPackage, 'total_sessions' | 'used_sessions' | 'status'>): boolean {
  if (pkg.status !== 'active') return false;
  const remaining = getPackageRemainingSessions(pkg);
  return remaining > 0 && remaining <= 2;
}

export async function listPatientPackages(
  professionalId: string,
  patientId?: string
): Promise<{ packages: PatientPackage[]; migrationMissing: boolean }> {
  let query = supabase
    .from('patient_packages')
    .select('*')
    .eq('professional_id', professionalId)
    .order('created_at', { ascending: false });

  if (patientId) {
    query = query.eq('patient_id', patientId);
  }

  const { data, error } = await query;
  if (error) {
    // Caso a migration 0004 ainda nao tenha sido aplicada no banco remoto, degrada graciosamente
    if (error.code === 'PGRST205' || error.message?.includes('patient_packages')) {
      return { packages: [], migrationMissing: true };
    }
    throw normalizeError(error);
  }

  return { packages: (data ?? []) as PatientPackage[], migrationMissing: false };
}

export async function createPatientPackage(
  professionalId: string,
  values: PackageFormValues
): Promise<PatientPackage> {
  const { data, error } = await supabase
    .from('patient_packages')
    .insert({
      professional_id: professionalId,
      patient_id: values.patient_id,
      title: values.title,
      total_sessions: values.total_sessions,
      used_sessions: 0,
      package_value: values.package_value,
      start_date: values.start_date,
      expiration_date: values.expiration_date || null,
      status: 'active',
      notes: values.notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);

  if (values.create_financial && values.package_value > 0) {
    await supabase.from('financial_transactions').insert({
      professional_id: professionalId,
      patient_id: values.patient_id,
      source_type: 'package',
      description: `Pacote: ${values.title} (${values.total_sessions} sessoes)`,
      competence_date: values.start_date,
      due_date: values.start_date,
      expected_amount: values.package_value,
      billed_amount: values.package_value,
      received_amount: 0,
      status: 'pending',
    });
  }

  return data as PatientPackage;
}

export async function consumePackageSession(packageId: string): Promise<PatientPackage> {
  const { data, error } = await supabase.rpc('consume_package_session', {
    p_package_id: packageId,
  });

  if (error) throw normalizeError(error);
  return data as PatientPackage;
}
