import { describe, expect, it } from 'vitest';
import { computeEndDateTime, detectAppointmentConflict } from '@/modules/appointments/scheduleRules';
import { computeEffectiveSessionBilling } from '@/modules/institutions/billingRules';
import type { Appointment, Institution, InstitutionPatient } from '@/types/database';

const mkAppt = (start: string, end: string, status: Appointment['status'] = 'scheduled'): Appointment => ({
  id: `a-${start}`,
  professional_id: 'prof-1',
  patient_id: 'pat-1',
  institution_id: null,
  scheduled_start: start,
  scheduled_end: end,
  duration_minutes: 50,
  modality: 'home_care',
  location_address: null,
  expected_value: 150,
  status,
  cancellation_reason: null,
  rescheduled_from_id: null,
  notes: null,
  completed_at: null,
  created_at: start,
  updated_at: start,
});

describe('Agenda e Prevencao de Conflitos', () => {
  it('detecta sobreposicao entre horarios ativos e ignora cancelados/reagendados', () => {
    const existing: Appointment[] = [
      mkAppt('2026-12-22T14:00:00Z', '2026-12-22T14:50:00Z', 'scheduled'),
      mkAppt('2026-12-22T16:00:00Z', '2026-12-22T16:50:00Z', 'cancelled'),
    ];

    const conflict = detectAppointmentConflict({
      candidateStart: new Date('2026-12-22T14:30:00Z'),
      candidateEnd: computeEndDateTime('2026-12-22T14:30:00Z', 50),
      existingAppointments: existing,
    });
    expect(conflict).not.toBeNull();

    const freeAt16 = detectAppointmentConflict({
      candidateStart: new Date('2026-12-22T16:00:00Z'),
      candidateEnd: computeEndDateTime('2026-12-22T16:00:00Z', 50),
      existingAppointments: existing,
    });
    expect(freeAt16).toBeNull();
  });
});

describe('Regras de Cobranca por Instituicao', () => {
  const instBase: Institution = {
    id: 'inst-1',
    professional_id: 'prof-1',
    name: 'ILPI Esperanca',
    cnpj: null,
    address: {},
    phone: null,
    contact_person: null,
    email: null,
    commercial_info: null,
    payment_terms: null,
    billing_model: 'percentage',
    billing_value: 200,
    billing_percentage: 70,
    contract_notes: null,
    status: 'active',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };

  it('calcula cobranca percentual e respeita valor customizado por paciente', () => {
    const resPct = computeEffectiveSessionBilling({ baseSessionValue: 200, institution: instBase });
    expect(resPct.billedAmount).toBe(140);
    expect(resPct.appliedModel).toBe('percentage');

    const linkOverride: InstitutionPatient = {
      id: 'lk-1',
      professional_id: 'prof-1',
      institution_id: 'inst-1',
      patient_id: 'pat-1',
      start_date: '2026-12-01',
      end_date: null,
      custom_session_value: 110,
      billing_model_override: 'per_session',
      is_active: true,
      notes: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    };

    const resOverride = computeEffectiveSessionBilling({
      baseSessionValue: 200,
      institution: instBase,
      link: linkOverride,
    });
    expect(resOverride.billedAmount).toBe(110);
    expect(resOverride.appliedModel).toBe('per_session');
  });
});
