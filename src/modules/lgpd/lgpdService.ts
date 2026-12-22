import { z } from 'zod';
import { normalizeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { AuditLog, ConsentRecord } from '@/types/database';

export const consentSchema = z.object({
  legal_basis: z.enum(['health_protection', 'explicit_consent', 'contract_execution', 'legal_obligation']),
  purpose: z.string().min(5, 'Descreva a finalidade do tratamento de dados.'),
  granted_by: z.string().min(3, 'Informe quem concedeu o consentimento.'),
  notes: z.string().optional().nullable(),
});

export type ConsentFormValues = z.infer<typeof consentSchema>;

export async function listConsentRecords(professionalId: string, patientId: string): Promise<ConsentRecord[]> {
  const { data, error } = await supabase
    .from('consent_records')
    .select('*')
    .eq('professional_id', professionalId)
    .eq('patient_id', patientId)
    .order('granted_at', { ascending: false });

  if (error) throw normalizeError(error);
  return (data ?? []) as ConsentRecord[];
}

export async function createConsentRecord(
  professionalId: string,
  patientId: string,
  values: ConsentFormValues
): Promise<ConsentRecord> {
  const { data, error } = await supabase
    .from('consent_records')
    .insert({
      professional_id: professionalId,
      patient_id: patientId,
      legal_basis: values.legal_basis,
      purpose: values.purpose,
      granted: true,
      granted_by: values.granted_by,
      notes: values.notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as ConsentRecord;
}

export async function revokeConsentRecord(professionalId: string, consentId: string): Promise<ConsentRecord> {
  const { data, error } = await supabase
    .from('consent_records')
    .update({
      granted: false,
      revoked_at: new Date().toISOString(),
    })
    .eq('id', consentId)
    .eq('professional_id', professionalId)
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as ConsentRecord;
}

export async function listAuditLogs(professionalId: string, limit = 100): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .eq('professional_id', professionalId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw normalizeError(error);
  return (data ?? []) as AuditLog[];
}

export async function exportPatientLgpdBundle(patientId: string): Promise<unknown> {
  const { data, error } = await supabase.rpc('export_patient_lgpd_data', {
    p_patient_id: patientId,
  });

  if (error) throw normalizeError(error);
  return data;
}
