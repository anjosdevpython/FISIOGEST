import { z } from 'zod';
import { normalizeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Patient, PatientContact } from '@/types/database';

export const patientFormSchema = z.object({
  full_name: z.string().min(3, 'Nome completo deve ter ao menos 3 caracteres.'),
  birth_date: z.string().optional().nullable(),
  cpf: z.string().optional().nullable(),
  phone: z.string().min(8, 'Informe um telefone valido.'),
  email: z.string().email('E-mail invalido.').optional().or(z.literal('')).nullable(),
  address: z.object({
    street: z.string().optional(),
    number: z.string().optional(),
    complement: z.string().optional(),
    neighborhood: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    zip_code: z.string().optional(),
  }),
  medical_diagnosis: z.string().optional().nullable(),
  chief_complaint: z.string().optional().nullable(),
  clinical_history: z.string().optional().nullable(),
  comorbidities: z.string().optional().nullable(),
  previous_surgeries: z.string().optional().nullable(),
  medications: z.string().optional().nullable(),
  allergies: z.string().optional().nullable(),
  medical_restrictions: z.string().optional().nullable(),
  physio_history: z.string().optional().nullable(),
  functional_limitations: z.string().optional().nullable(),
  therapeutic_objectives: z.string().optional().nullable(),
  modality: z.enum(['home_care', 'ilpi', 'private_office', 'insurance', 'partnership']),
  financial_responsible_name: z.string().optional().nullable(),
  financial_responsible_contact: z.string().optional().nullable(),
  start_date: z.string().min(1, 'Data de inicio e obrigatoria.'),
  attendance_frequency: z.string().optional().nullable(),
  agreed_value: z.number().min(0, 'Valor acordado nao pode ser negativo.'),
  status: z.enum(['active', 'inactive', 'monitoring', 'discharged']),
  notes: z.string().optional().nullable(),
});

export type PatientFormValues = z.infer<typeof patientFormSchema>;

export const patientContactSchema = z.object({
  contact_type: z.enum(['legal_guardian', 'emergency', 'family', 'caregiver']),
  full_name: z.string().min(3, 'Informe o nome do contato.'),
  relationship: z.string().optional().nullable(),
  phone: z.string().min(8, 'Informe o telefone.'),
  email: z.string().email('E-mail invalido.').optional().or(z.literal('')).nullable(),
  cpf: z.string().optional().nullable(),
  is_primary: z.boolean(),
});

export type PatientContactValues = z.infer<typeof patientContactSchema>;

export async function listPatients(professionalId: string): Promise<Patient[]> {
  const { data, error } = await supabase
    .from('patients')
    .select('*')
    .eq('professional_id', professionalId)
    .is('deleted_at', null)
    .order('full_name', { ascending: true });

  if (error) throw normalizeError(error);
  return (data ?? []) as Patient[];
}

export async function getPatientById(professionalId: string, patientId: string): Promise<Patient> {
  const { data, error } = await supabase
    .from('patients')
    .select('*')
    .eq('id', patientId)
    .eq('professional_id', professionalId)
    .is('deleted_at', null)
    .single();

  if (error) throw normalizeError(error);
  return data as Patient;
}

export async function createPatient(professionalId: string, values: PatientFormValues): Promise<Patient> {
  const payload = {
    ...values,
    professional_id: professionalId,
    birth_date: values.birth_date || null,
    email: values.email || null,
    cpf: values.cpf || null,
  };

  const { data, error } = await supabase.from('patients').insert(payload).select('*').single();
  if (error) throw normalizeError(error);
  return data as Patient;
}

export async function updatePatient(
  professionalId: string,
  patientId: string,
  values: Partial<PatientFormValues>
): Promise<Patient> {
  const payload = {
    ...values,
    birth_date: values.birth_date === '' ? null : values.birth_date,
    email: values.email === '' ? null : values.email,
    cpf: values.cpf === '' ? null : values.cpf,
  };

  const { data, error } = await supabase
    .from('patients')
    .update(payload)
    .eq('id', patientId)
    .eq('professional_id', professionalId)
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Patient;
}

export async function archivePatient(professionalId: string, patientId: string): Promise<void> {
  const { error } = await supabase
    .from('patients')
    .update({ deleted_at: new Date().toISOString(), status: 'inactive' })
    .eq('id', patientId)
    .eq('professional_id', professionalId);

  if (error) throw normalizeError(error);
}

export async function listPatientContacts(professionalId: string, patientId: string): Promise<PatientContact[]> {
  const { data, error } = await supabase
    .from('patient_contacts')
    .select('*')
    .eq('professional_id', professionalId)
    .eq('patient_id', patientId)
    .order('is_primary', { ascending: false });

  if (error) throw normalizeError(error);
  return (data ?? []) as PatientContact[];
}

export async function createPatientContact(
  professionalId: string,
  patientId: string,
  values: PatientContactValues
): Promise<PatientContact> {
  const { data, error } = await supabase
    .from('patient_contacts')
    .insert({
      ...values,
      professional_id: professionalId,
      patient_id: patientId,
      email: values.email || null,
      cpf: values.cpf || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as PatientContact;
}

export async function deletePatientContact(professionalId: string, contactId: string): Promise<void> {
  const { error } = await supabase
    .from('patient_contacts')
    .delete()
    .eq('id', contactId)
    .eq('professional_id', professionalId);

  if (error) throw normalizeError(error);
}
