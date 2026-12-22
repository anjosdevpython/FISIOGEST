import type { Appointment } from '@/types/database';

const BLOCKING_STATUSES = new Set(['scheduled', 'confirmed', 'completed']);

export function detectAppointmentConflict(params: {
  candidateStart: Date;
  candidateEnd: Date;
  existingAppointments: Appointment[];
  ignoreAppointmentId?: string;
}): Appointment | null {
  const { candidateStart, candidateEnd, existingAppointments, ignoreAppointmentId } = params;
  const startMs = candidateStart.getTime();
  const endMs = candidateEnd.getTime();

  if (endMs <= startMs) {
    return null;
  }

  for (const appt of existingAppointments) {
    if (ignoreAppointmentId && appt.id === ignoreAppointmentId) continue;
    if (!BLOCKING_STATUSES.has(appt.status)) continue;

    const existingStart = new Date(appt.scheduled_start).getTime();
    const existingEnd = new Date(appt.scheduled_end).getTime();

    // Sobreposicao estrita [start, end)
    if (startMs < existingEnd && endMs > existingStart) {
      return appt;
    }
  }

  return null;
}

export function computeEndDateTime(startIso: string, durationMinutes: number): Date {
  const start = new Date(startIso);
  return new Date(start.getTime() + durationMinutes * 60_000);
}
