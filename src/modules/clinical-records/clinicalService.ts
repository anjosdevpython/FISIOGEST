import { z } from 'zod';
import { normalizeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type {
  Assessment,
  ClinicalEvolution,
  ClinicalEvolutionAmendment,
  ClinicalRecord,
  FunctionalMeasurement,
  Json,
  TreatmentGoal,
  TreatmentPlan,
} from '@/types/database';

export const assessmentSchema = z.object({
  assessment_type: z.enum(['initial', 'reassessment', 'discharge']),
  assessment_date: z.string().min(1, 'Informe a data da avaliacao.'),
  anamnesis_complaint: z.string().optional(),
  anamnesis_hda: z.string().optional(),
  functional_summary: z.string().optional(),
  mobility_summary: z.string().optional(),
  strength_summary: z.string().optional(),
  balance_summary: z.string().optional(),
  gait_summary: z.string().optional(),
  rom_summary: z.string().optional(),
  pain_eva: z.number().min(0).max(10).optional(),
  pain_location: z.string().optional(),
  clinical_observations: z.string().min(3, 'Registre as observacoes clinicas.'),
  clinical_hypotheses: z.string().optional(),
  observed_results: z.string().optional(),
  therapeutic_objectives: z.string().optional(),
  treatment_plan_summary: z.string().optional(),
});

export type AssessmentFormValues = z.infer<typeof assessmentSchema>;

export const evolutionSchema = z.object({
  session_datetime: z.string().min(1, 'Informe data e horario.'),
  appointment_id: z.string().optional().nullable(),
  reported_complaints: z.string().min(2, 'Informe as queixas relatadas.'),
  observed_condition: z.string().min(2, 'Informe a condicao observada.'),
  procedures_performed: z.string().min(2, 'Informe os procedimentos realizados.'),
  exercises_applied: z.string().min(2, 'Informe os exercicios aplicados.'),
  attendance_response: z.string().min(2, 'Informe a resposta ao atendimento.'),
  intercurrences: z.string().optional(),
  conducts: z.string().min(2, 'Informe as condutas.'),
  orientations: z.string().optional(),
  next_session_plan: z.string().optional(),
  clinical_observations: z.string().optional(),
  clinical_hypotheses: z.string().optional(),
  observed_results: z.string().optional(),
});

export type EvolutionFormValues = z.infer<typeof evolutionSchema>;

export const amendmentSchema = z.object({
  justification: z.string().min(10, 'Justificativa obrigatoria (minimo 10 caracteres).'),
  additional_notes: z.string().min(5, 'Descreva o aditamento ou retificacao.'),
});

export type AmendmentFormValues = z.infer<typeof amendmentSchema>;

export const treatmentPlanSchema = z.object({
  title: z.string().min(3, 'Informe o titulo do plano.'),
  clinical_objectives: z.string().min(5, 'Informe os objetivos terapeuticos.'),
  conducts: z.string().min(5, 'Informe as condutas planejadas.'),
  frequency_description: z.string().optional(),
  start_date: z.string().min(1),
  expected_end_date: z.string().optional().nullable(),
});

export type TreatmentPlanFormValues = z.infer<typeof treatmentPlanSchema>;

export const treatmentGoalSchema = z.object({
  treatment_plan_id: z.string().uuid('Selecione um plano terapeutico.'),
  title: z.string().min(3, 'Informe a meta.'),
  description: z.string().optional(),
  target_date: z.string().optional().nullable(),
  status: z.enum(['pending', 'in_progress', 'achieved', 'not_achieved']),
  progress_notes: z.string().optional(),
});

export type TreatmentGoalFormValues = z.infer<typeof treatmentGoalSchema>;

export const measurementSchema = z.object({
  measured_at: z.string().min(1),
  category: z.enum(['pain', 'mobility', 'strength', 'balance', 'gait', 'rom', 'custom_scale']),
  scale_name: z.string().min(2, 'Informe o nome da escala ou teste.'),
  numeric_value: z.number().optional().nullable(),
  max_scale_value: z.number().optional().nullable(),
  unit: z.string().optional(),
  body_region: z.string().optional(),
  category_note_type: z.enum(['observation', 'hypothesis', 'observed_result']),
  notes: z.string().optional(),
});

export type MeasurementFormValues = z.infer<typeof measurementSchema>;

export async function getClinicalRecordByPatient(
  professionalId: string,
  patientId: string
): Promise<ClinicalRecord | null> {
  const { data, error } = await supabase
    .from('clinical_records')
    .select('*')
    .eq('professional_id', professionalId)
    .eq('patient_id', patientId)
    .maybeSingle();

  if (error) throw normalizeError(error);
  return data as ClinicalRecord | null;
}

export async function listClinicalRecords(professionalId: string): Promise<ClinicalRecord[]> {
  const { data, error } = await supabase
    .from('clinical_records')
    .select('*')
    .eq('professional_id', professionalId)
    .order('updated_at', { ascending: false });

  if (error) throw normalizeError(error);
  return (data ?? []) as ClinicalRecord[];
}

export async function listAssessments(professionalId: string, patientId?: string): Promise<Assessment[]> {
  let query = supabase
    .from('assessments')
    .select('*')
    .eq('professional_id', professionalId)
    .order('assessment_date', { ascending: false });

  if (patientId) {
    query = query.eq('patient_id', patientId);
  }

  const { data, error } = await query;
  if (error) throw normalizeError(error);
  return (data ?? []) as Assessment[];
}

export async function createAssessment(params: {
  professionalId: string;
  clinicalRecordId: string;
  patientId: string;
  professionalName: string;
  professionalCrefito: string;
  values: AssessmentFormValues;
}): Promise<Assessment> {
  const { values } = params;
  const payload = {
    professional_id: params.professionalId,
    clinical_record_id: params.clinicalRecordId,
    patient_id: params.patientId,
    assessment_type: values.assessment_type,
    assessment_date: new Date(values.assessment_date).toISOString(),
    anamnesis: {
      complaint: values.anamnesis_complaint ?? '',
      hda: values.anamnesis_hda ?? '',
    } as Record<string, Json>,
    functional_assessment: { summary: values.functional_summary ?? '' } as Record<string, Json>,
    mobility_assessment: { summary: values.mobility_summary ?? '' } as Record<string, Json>,
    muscle_strength: { summary: values.strength_summary ?? '' } as Record<string, Json>,
    balance_assessment: { summary: values.balance_summary ?? '' } as Record<string, Json>,
    gait_assessment: { summary: values.gait_summary ?? '' } as Record<string, Json>,
    range_of_motion: { summary: values.rom_summary ?? '' } as Record<string, Json>,
    pain_assessment: {
      eva: values.pain_eva ?? null,
      location: values.pain_location ?? '',
    } as Record<string, Json>,
    clinical_observations: values.clinical_observations,
    clinical_hypotheses: values.clinical_hypotheses || null,
    observed_results: values.observed_results || null,
    therapeutic_objectives: values.therapeutic_objectives || null,
    treatment_plan_summary: values.treatment_plan_summary || null,
    professional_name: params.professionalName,
    professional_crefito: params.professionalCrefito || 'CREFITO nao informado',
  };

  const { data, error } = await supabase.from('assessments').insert(payload).select('*').single();
  if (error) throw normalizeError(error);

  if (values.pain_eva !== undefined && values.pain_eva !== null && !Number.isNaN(values.pain_eva)) {
    await supabase.from('functional_measurements').insert({
      professional_id: params.professionalId,
      patient_id: params.patientId,
      clinical_record_id: params.clinicalRecordId,
      assessment_id: (data as Assessment).id,
      measured_at: new Date(values.assessment_date).toISOString(),
      category: 'pain',
      scale_name: 'EVA',
      numeric_value: values.pain_eva,
      max_scale_value: 10,
      unit: 'pts',
      body_region: values.pain_location || null,
      category_note_type: 'observed_result',
      notes: 'Registrado automaticamente a partir da avaliacao.',
    });
  }

  return data as Assessment;
}

export async function listEvolutions(professionalId: string, patientId?: string): Promise<ClinicalEvolution[]> {
  let query = supabase
    .from('clinical_evolutions')
    .select('*')
    .eq('professional_id', professionalId)
    .order('session_datetime', { ascending: false });

  if (patientId) {
    query = query.eq('patient_id', patientId);
  }

  const { data, error } = await query;
  if (error) throw normalizeError(error);
  return (data ?? []) as ClinicalEvolution[];
}

export async function createEvolution(params: {
  professionalId: string;
  clinicalRecordId: string;
  patientId: string;
  professionalName: string;
  professionalCrefito: string;
  values: EvolutionFormValues;
}): Promise<ClinicalEvolution> {
  const { values } = params;
  const { data, error } = await supabase
    .from('clinical_evolutions')
    .insert({
      professional_id: params.professionalId,
      clinical_record_id: params.clinicalRecordId,
      patient_id: params.patientId,
      appointment_id: values.appointment_id || null,
      session_datetime: new Date(values.session_datetime).toISOString(),
      reported_complaints: values.reported_complaints,
      observed_condition: values.observed_condition,
      procedures_performed: values.procedures_performed,
      exercises_applied: values.exercises_applied,
      attendance_response: values.attendance_response,
      intercurrences: values.intercurrences || null,
      conducts: values.conducts,
      orientations: values.orientations || null,
      next_session_plan: values.next_session_plan || null,
      clinical_observations: values.clinical_observations || null,
      clinical_hypotheses: values.clinical_hypotheses || null,
      observed_results: values.observed_results || null,
      professional_name: params.professionalName,
      professional_crefito: params.professionalCrefito || 'CREFITO nao informado',
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as ClinicalEvolution;
}

export async function listAmendments(
  professionalId: string,
  patientId?: string
): Promise<ClinicalEvolutionAmendment[]> {
  let query = supabase
    .from('clinical_evolution_amendments')
    .select('*')
    .eq('professional_id', professionalId)
    .order('created_at', { ascending: true });

  if (patientId) {
    query = query.eq('patient_id', patientId);
  }

  const { data, error } = await query;
  if (error) throw normalizeError(error);
  return (data ?? []) as ClinicalEvolutionAmendment[];
}

export async function createAmendment(params: {
  professionalId: string;
  evolutionId: string;
  patientId: string;
  professionalName: string;
  professionalCrefito: string;
  values: AmendmentFormValues;
}): Promise<ClinicalEvolutionAmendment> {
  const { data, error } = await supabase
    .from('clinical_evolution_amendments')
    .insert({
      professional_id: params.professionalId,
      evolution_id: params.evolutionId,
      patient_id: params.patientId,
      amendment_number: 1,
      justification: params.values.justification,
      additional_notes: params.values.additional_notes,
      amended_fields: { note: params.values.additional_notes },
      professional_name: params.professionalName,
      professional_crefito: params.professionalCrefito || 'CREFITO nao informado',
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as ClinicalEvolutionAmendment;
}

export async function listTreatmentPlans(professionalId: string, patientId: string): Promise<TreatmentPlan[]> {
  const { data, error } = await supabase
    .from('treatment_plans')
    .select('*')
    .eq('professional_id', professionalId)
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false });

  if (error) throw normalizeError(error);
  return (data ?? []) as TreatmentPlan[];
}

export async function createTreatmentPlan(params: {
  professionalId: string;
  clinicalRecordId: string;
  patientId: string;
  values: TreatmentPlanFormValues;
}): Promise<TreatmentPlan> {
  const { data, error } = await supabase
    .from('treatment_plans')
    .insert({
      professional_id: params.professionalId,
      clinical_record_id: params.clinicalRecordId,
      patient_id: params.patientId,
      title: params.values.title,
      clinical_objectives: params.values.clinical_objectives,
      conducts: params.values.conducts,
      frequency_description: params.values.frequency_description || null,
      start_date: params.values.start_date,
      expected_end_date: params.values.expected_end_date || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as TreatmentPlan;
}

export async function listTreatmentGoals(professionalId: string, patientId?: string): Promise<TreatmentGoal[]> {
  let query = supabase
    .from('treatment_goals')
    .select('*')
    .eq('professional_id', professionalId)
    .order('created_at', { ascending: false });

  if (patientId) {
    query = query.eq('patient_id', patientId);
  }

  const { data, error } = await query;
  if (error) throw normalizeError(error);
  return (data ?? []) as TreatmentGoal[];
}

export async function createTreatmentGoal(params: {
  professionalId: string;
  patientId: string;
  values: TreatmentGoalFormValues;
}): Promise<TreatmentGoal> {
  const { data, error } = await supabase
    .from('treatment_goals')
    .insert({
      professional_id: params.professionalId,
      patient_id: params.patientId,
      treatment_plan_id: params.values.treatment_plan_id,
      title: params.values.title,
      description: params.values.description || null,
      target_date: params.values.target_date || null,
      status: params.values.status,
      achieved_at: params.values.status === 'achieved' ? new Date().toISOString().slice(0, 10) : null,
      progress_notes: params.values.progress_notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as TreatmentGoal;
}

export async function updateTreatmentGoalStatus(
  professionalId: string,
  goalId: string,
  status: TreatmentGoal['status'],
  progressNotes?: string
): Promise<TreatmentGoal> {
  const { data, error } = await supabase
    .from('treatment_goals')
    .update({
      status,
      achieved_at: status === 'achieved' ? new Date().toISOString().slice(0, 10) : null,
      ...(progressNotes !== undefined ? { progress_notes: progressNotes } : {}),
    })
    .eq('id', goalId)
    .eq('professional_id', professionalId)
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as TreatmentGoal;
}

export async function listMeasurements(professionalId: string, patientId?: string): Promise<FunctionalMeasurement[]> {
  let query = supabase
    .from('functional_measurements')
    .select('*')
    .eq('professional_id', professionalId)
    .order('measured_at', { ascending: true });

  if (patientId) {
    query = query.eq('patient_id', patientId);
  }

  const { data, error } = await query;
  if (error) throw normalizeError(error);
  return (data ?? []) as FunctionalMeasurement[];
}

export async function createMeasurement(params: {
  professionalId: string;
  clinicalRecordId: string;
  patientId: string;
  values: MeasurementFormValues;
}): Promise<FunctionalMeasurement> {
  const { values } = params;
  const { data, error } = await supabase
    .from('functional_measurements')
    .insert({
      professional_id: params.professionalId,
      clinical_record_id: params.clinicalRecordId,
      patient_id: params.patientId,
      measured_at: new Date(values.measured_at).toISOString(),
      category: values.category,
      scale_name: values.scale_name,
      numeric_value: values.numeric_value ?? null,
      max_scale_value: values.max_scale_value ?? null,
      unit: values.unit || null,
      body_region: values.body_region || null,
      category_note_type: values.category_note_type,
      notes: values.notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as FunctionalMeasurement;
}
