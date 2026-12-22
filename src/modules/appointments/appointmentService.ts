import { z } from 'zod';
import { AppError, normalizeError } from '@/lib/errors';
import { formatDateTime } from '@/lib/formatters';
import { supabase } from '@/lib/supabase';
import {
  computeEndDateTime,
  detectAppointmentConflict,
  generateRecurringSlots,
} from '@/modules/appointments/scheduleRules';
import type { Appointment, AppointmentStatus } from '@/types/database';

export const appointmentFormSchema = z.object({
  patient_id: z.string().uuid('Selecione um paciente.'),
  institution_id: z.string().optional().nullable(),
  scheduled_start: z.string().min(1, 'Informe a data e hora de inicio.'),
  duration_minutes: z.number().int().min(15, 'Duracao minima de 15 minutos.').max(480),
  modality: z.enum(['home_care', 'ilpi', 'private_office', 'insurance', 'partnership']),
  location_address: z.string().optional().nullable(),
  expected_value: z.number().min(0, 'Valor deve ser positivo ou zero.'),
  notes: z.string().optional().nullable(),
});

export type AppointmentFormValues = z.infer<typeof appointmentFormSchema>;

export async function listAppointments(professionalId: string): Promise<Appointment[]> {
  const { data, error } = await supabase
    .from('appointments')
    .select('*')
    .eq('professional_id', professionalId)
    .order('scheduled_start', { ascending: true });

  if (error) throw normalizeError(error);
  return (data ?? []) as Appointment[];
}

export async function createAppointment(
  professionalId: string,
  values: AppointmentFormValues,
  existingAppointments: Appointment[]
): Promise<Appointment> {
  const startDate = new Date(values.scheduled_start);
  const endDate = computeEndDateTime(values.scheduled_start, values.duration_minutes);

  const conflict = detectAppointmentConflict({
    candidateStart: startDate,
    candidateEnd: endDate,
    existingAppointments,
  });

  if (conflict) {
    throw new AppError(
      'Conflito de horario detectado na agenda. Ja existe outro atendimento neste periodo.',
      'SCHEDULE_CONFLICT',
      409
    );
  }

  const { data, error } = await supabase
    .from('appointments')
    .insert({
      professional_id: professionalId,
      patient_id: values.patient_id,
      institution_id: values.institution_id || null,
      scheduled_start: startDate.toISOString(),
      scheduled_end: endDate.toISOString(),
      duration_minutes: values.duration_minutes,
      modality: values.modality,
      location_address: values.location_address || null,
      expected_value: values.expected_value,
      status: 'scheduled',
      notes: values.notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Appointment;
}

export async function createRecurringAppointments(params: {
  professionalId: string;
  values: AppointmentFormValues;
  intervalWeeks: 1 | 2;
  weekdays: number[];
  occurrences: number;
  existingAppointments: Appointment[];
}): Promise<Appointment[]> {
  const slots = generateRecurringSlots({
    firstStart: new Date(params.values.scheduled_start),
    durationMinutes: params.values.duration_minutes,
    intervalWeeks: params.intervalWeeks,
    weekdays: params.weekdays,
    occurrences: params.occurrences,
    existingAppointments: params.existingAppointments,
  });

  const conflicts = slots.filter((s) => s.hasConflict);
  if (conflicts.length > 0) {
    const labels = conflicts.slice(0, 3).map((c) => formatDateTime(c.start)).join(', ');
    throw new AppError(
      `Conflito de horario detectado na recorrencia em: ${labels}. Ajuste os dias/horario antes de salvar.`,
      'RECURRING_CONFLICT',
      409
    );
  }

  const rows = slots.map((slot) => ({
    professional_id: params.professionalId,
    patient_id: params.values.patient_id,
    institution_id: params.values.institution_id || null,
    scheduled_start: slot.start.toISOString(),
    scheduled_end: slot.end.toISOString(),
    duration_minutes: params.values.duration_minutes,
    modality: params.values.modality,
    location_address: params.values.location_address || null,
    expected_value: params.values.expected_value,
    status: 'scheduled',
    notes: params.values.notes || null,
  }));

  const { data, error } = await supabase.from('appointments').insert(rows).select('*');
  if (error) throw normalizeError(error);
  return (data ?? []) as Appointment[];
}

export async function updateAppointmentStatus(params: {
  professionalId: string;
  appointmentId: string;
  status: AppointmentStatus;
  cancellationReason?: string;
}): Promise<Appointment> {
  const { data, error } = await supabase
    .from('appointments')
    .update({
      status: params.status,
      cancellation_reason: params.cancellationReason || null,
    })
    .eq('id', params.appointmentId)
    .eq('professional_id', params.professionalId)
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Appointment;
}

export async function rescheduleAppointment(params: {
  professionalId: string;
  originalAppointment: Appointment;
  newStartIso: string;
  durationMinutes: number;
  existingAppointments: Appointment[];
}): Promise<Appointment> {
  const startDate = new Date(params.newStartIso);
  const endDate = computeEndDateTime(params.newStartIso, params.durationMinutes);

  const conflict = detectAppointmentConflict({
    candidateStart: startDate,
    candidateEnd: endDate,
    existingAppointments: params.existingAppointments,
    ignoreAppointmentId: params.originalAppointment.id,
  });

  if (conflict) {
    throw new AppError('Conflito de horario ao reagendar. Escolha outro horario livre.', 'SCHEDULE_CONFLICT', 409);
  }

  const { error: updateErr } = await supabase
    .from('appointments')
    .update({ status: 'rescheduled' })
    .eq('id', params.originalAppointment.id)
    .eq('professional_id', params.professionalId);

  if (updateErr) throw normalizeError(updateErr);

  const { data, error } = await supabase
    .from('appointments')
    .insert({
      professional_id: params.professionalId,
      patient_id: params.originalAppointment.patient_id,
      institution_id: params.originalAppointment.institution_id,
      scheduled_start: startDate.toISOString(),
      scheduled_end: endDate.toISOString(),
      duration_minutes: params.durationMinutes,
      modality: params.originalAppointment.modality,
      location_address: params.originalAppointment.location_address,
      expected_value: params.originalAppointment.expected_value,
      status: 'scheduled',
      rescheduled_from_id: params.originalAppointment.id,
      notes: params.originalAppointment.notes,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Appointment;
}

export async function completeAppointmentAtomically(params: {
  appointmentId: string;
  createFinancial: boolean;
  billedAmount?: number;
}): Promise<{ appointment_id: string; status: string; transaction_id: string | null }> {
  const { data, error } = await supabase.rpc('complete_appointment', {
    p_appointment_id: params.appointmentId,
    p_create_financial: params.createFinancial,
    p_billed_amount: params.billedAmount ?? null,
  });

  if (error) throw normalizeError(error);
  return data as { appointment_id: string; status: string; transaction_id: string | null };
}
