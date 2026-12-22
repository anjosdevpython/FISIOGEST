import { z } from 'zod';
import { normalizeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Institution, InstitutionPatient } from '@/types/database';

export const institutionSchema = z.object({
  name: z.string().min(2, 'Informe o nome da instituicao.'),
  cnpj: z.string().optional().nullable(),
  address: z.object({
    street: z.string().optional(),
    number: z.string().optional(),
    neighborhood: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    zip_code: z.string().optional(),
  }),
  phone: z.string().optional().nullable(),
  contact_person: z.string().optional().nullable(),
  email: z.string().email('E-mail invalido.').optional().or(z.literal('')).nullable(),
  commercial_info: z.string().optional().nullable(),
  payment_terms: z.string().optional().nullable(),
  billing_model: z.enum(['per_session', 'percentage', 'package', 'fixed_monthly', 'custom_agreement']),
  billing_value: z.number().min(0, 'Valor deve ser positivo.'),
  billing_percentage: z.number().min(0).max(100).optional().nullable(),
  contract_notes: z.string().optional().nullable(),
  status: z.enum(['active', 'inactive']),
});

export type InstitutionFormValues = z.infer<typeof institutionSchema>;

export async function listInstitutions(professionalId: string): Promise<Institution[]> {
  const { data, error } = await supabase
    .from('institutions')
    .select('*')
    .eq('professional_id', professionalId)
    .order('name', { ascending: true });

  if (error) throw normalizeError(error);
  return (data ?? []) as Institution[];
}

export async function createInstitution(professionalId: string, values: InstitutionFormValues): Promise<Institution> {
  const { data, error } = await supabase
    .from('institutions')
    .insert({
      ...values,
      professional_id: professionalId,
      email: values.email || null,
      cnpj: values.cnpj || null,
      billing_percentage: values.billing_model === 'percentage' ? values.billing_percentage ?? 100 : null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Institution;
}

export async function updateInstitution(
  professionalId: string,
  institutionId: string,
  values: Partial<InstitutionFormValues>
): Promise<Institution> {
  const { data, error } = await supabase
    .from('institutions')
    .update({
      ...values,
      email: values.email === '' ? null : values.email,
    })
    .eq('id', institutionId)
    .eq('professional_id', professionalId)
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Institution;
}

export async function listInstitutionPatients(
  professionalId: string,
  institutionId?: string
): Promise<InstitutionPatient[]> {
  let query = supabase
    .from('institution_patients')
    .select('*')
    .eq('professional_id', professionalId)
    .order('start_date', { ascending: false });

  if (institutionId) {
    query = query.eq('institution_id', institutionId);
  }

  const { data, error } = await query;
  if (error) throw normalizeError(error);
  return (data ?? []) as InstitutionPatient[];
}

export async function linkPatientToInstitution(params: {
  professionalId: string;
  institutionId: string;
  patientId: string;
  startDate: string;
  customSessionValue?: number | null;
  notes?: string;
}): Promise<InstitutionPatient> {
  const { data, error } = await supabase
    .from('institution_patients')
    .insert({
      professional_id: params.professionalId,
      institution_id: params.institutionId,
      patient_id: params.patientId,
      start_date: params.startDate,
      custom_session_value: params.customSessionValue ?? null,
      is_active: true,
      notes: params.notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as InstitutionPatient;
}

export async function unlinkPatientFromInstitution(professionalId: string, linkId: string): Promise<void> {
  const { error } = await supabase
    .from('institution_patients')
    .update({
      is_active: false,
      end_date: new Date().toISOString().slice(0, 10),
    })
    .eq('id', linkId)
    .eq('professional_id', professionalId);

  if (error) throw normalizeError(error);
}
