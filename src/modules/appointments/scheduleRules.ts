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

export function computeEndDateTime(startIso: string | Date, durationMinutes: number): Date {
  const start = typeof startIso === 'string' ? new Date(startIso) : startIso;
  return new Date(start.getTime() + durationMinutes * 60_000);
}

export interface RecurringSlot {
  start: Date;
  end: Date;
  hasConflict: boolean;
}

/**
 * Gera datas recorrentes semanais ou quinzenais respeitando os dias da semana escolhidos
 * (0=Dom ... 6=Sab) a partir de startDateTime.
 */
export function generateRecurringSlots(params: {
  firstStart: Date;
  durationMinutes: number;
  intervalWeeks: 1 | 2;
  weekdays: number[];
  occurrences: number;
  existingAppointments: Appointment[];
}): RecurringSlot[] {
  const targetWeekdays = params.weekdays.length > 0 ? new Set(params.weekdays) : new Set([params.firstStart.getDay()]);
  const maxOccurrences = Math.max(1, Math.min(24, params.occurrences));
  const results: RecurringSlot[] = [];

  const hours = params.firstStart.getHours();
  const minutes = params.firstStart.getMinutes();

  const cursor = new Date(params.firstStart);
  cursor.setHours(hours, minutes, 0, 0);

  // Ancora da semana inicial (domingo 00:00 da semana de firstStart)
  const baseWeekSunday = new Date(cursor);
  baseWeekSunday.setHours(0, 0, 0, 0);
  baseWeekSunday.setDate(baseWeekSunday.getDate() - baseWeekSunday.getDay());

  let safetyDays = 0;
  while (results.length < maxOccurrences && safetyDays < 365) {
    const curSunday = new Date(cursor);
    curSunday.setHours(0, 0, 0, 0);
    curSunday.setDate(curSunday.getDate() - curSunday.getDay());

    const diffWeeks = Math.round((curSunday.getTime() - baseWeekSunday.getTime()) / (7 * 24 * 60 * 60 * 1000));
    if (diffWeeks % params.intervalWeeks === 0 && targetWeekdays.has(cursor.getDay()) && cursor >= params.firstStart) {
      const start = new Date(cursor);
      const end = computeEndDateTime(start, params.durationMinutes);
      const conflict = detectAppointmentConflict({
        candidateStart: start,
        candidateEnd: end,
        existingAppointments: params.existingAppointments,
      });
      results.push({ start, end, hasConflict: Boolean(conflict) });
    }

    cursor.setDate(cursor.getDate() + 1);
    safetyDays += 1;
  }

  return results;
}
