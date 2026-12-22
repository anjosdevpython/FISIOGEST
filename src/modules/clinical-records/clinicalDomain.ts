import type {
  Appointment,
  Assessment,
  ClinicalEvolution,
  ClinicalEvolutionAmendment,
  ClinicalRecord,
  FunctionalMeasurement,
  TreatmentGoal,
} from '@/types/database';

export interface TimelineEvent {
  id: string;
  date: string;
  kind: 'assessment' | 'evolution' | 'amendment' | 'appointment' | 'measurement' | 'goal';
  title: string;
  subtitle: string;
  badge?: string;
}

export function isReassessmentOverdue(record: ClinicalRecord | null | undefined, referenceDate = new Date()): boolean {
  if (!record || record.status !== 'active' || !record.next_reassessment_date) {
    return false;
  }
  const target = new Date(`${record.next_reassessment_date}T23:59:59`);
  return target.getTime() < referenceDate.getTime();
}

export function computeGoalSummary(goals: TreatmentGoal[]) {
  const total = goals.length;
  const achieved = goals.filter((g) => g.status === 'achieved').length;
  const pending = goals.filter((g) => g.status === 'pending' || g.status === 'in_progress').length;
  const notAchieved = goals.filter((g) => g.status === 'not_achieved').length;
  return { total, achieved, pending, notAchieved };
}

export function buildClinicalTimeline(params: {
  assessments: Assessment[];
  evolutions: ClinicalEvolution[];
  amendments: ClinicalEvolutionAmendment[];
  appointments: Appointment[];
  measurements: FunctionalMeasurement[];
  goals: TreatmentGoal[];
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const item of params.assessments) {
    events.push({
      id: `assessment-${item.id}`,
      date: item.assessment_date,
      kind: 'assessment',
      title:
        item.assessment_type === 'initial'
          ? 'Avaliacao Inicial'
          : item.assessment_type === 'discharge'
            ? 'Avaliacao de Alta'
            : 'Reavaliacao Clinica',
      subtitle: item.clinical_observations || item.therapeutic_objectives || 'Registro de avaliacao estruturada.',
      badge: item.professional_crefito,
    });
  }

  for (const item of params.evolutions) {
    events.push({
      id: `evolution-${item.id}`,
      date: item.session_datetime,
      kind: 'evolution',
      title: 'Evolucao Clinica (Imutavel)',
      subtitle: `${item.procedures_performed} — Resposta: ${item.attendance_response}`,
      badge: item.professional_crefito,
    });
  }

  for (const item of params.amendments) {
    events.push({
      id: `amendment-${item.id}`,
      date: item.created_at,
      kind: 'amendment',
      title: `Aditamento #${item.amendment_number}`,
      subtitle: `Justificativa: ${item.justification} | ${item.additional_notes}`,
      badge: 'Aditamento',
    });
  }

  for (const item of params.measurements) {
    events.push({
      id: `measurement-${item.id}`,
      date: item.measured_at,
      kind: 'measurement',
      title: `Medida Funcional: ${item.scale_name}`,
      subtitle:
        item.numeric_value !== null
          ? `Valor: ${item.numeric_value}${item.max_scale_value ? `/${item.max_scale_value}` : ''} ${item.unit ?? ''}`.trim()
          : item.notes || 'Medicao registrada',
    });
  }

  for (const item of params.goals) {
    if (item.achieved_at) {
      events.push({
        id: `goal-${item.id}`,
        date: `${item.achieved_at}T12:00:00`,
        kind: 'goal',
        title: `Meta alcancada: ${item.title}`,
        subtitle: item.progress_notes || 'Objetivo terapeutico concluido.',
      });
    }
  }

  for (const item of params.appointments) {
    if (item.status === 'cancelled' || item.status === 'no_show') {
      events.push({
        id: `appt-${item.id}`,
        date: item.scheduled_start,
        kind: 'appointment',
        title: item.status === 'cancelled' ? 'Atendimento Cancelado' : 'Falta Registrada',
        subtitle: item.cancellation_reason || 'Ocorrencia de agenda.',
      });
    }
  }

  return events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}
