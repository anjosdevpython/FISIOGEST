import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildMapsUrl, buildWhatsAppUrl, EVOLUTION_SNIPPETS } from '@/lib/quickActions';
import { generateRecurringSlots } from '@/modules/appointments/scheduleRules';
import {
  BARTHEL_ITEMS,
  BERG_ITEMS,
  compareAssessments,
  MRC_ITEMS,
  sumProtocolScores,
} from '@/modules/clinical-records/clinicalProtocols';
import {
  getPackageRemainingSessions,
  isPackageLowBalance,
  packageSchema,
} from '@/modules/patients/packageService';
import type { Appointment, Assessment } from '@/types/database';

const mkAssessment = (overrides: Partial<Assessment>): Assessment => ({
  id: 'a-1',
  professional_id: 'prof-1',
  clinical_record_id: 'cr-1',
  patient_id: 'pat-1',
  assessment_type: 'initial',
  assessment_date: '2026-11-01T10:00:00Z',
  anamnesis: { complaint: 'Dor lombar' },
  functional_assessment: { summary: 'Dificuldade para sentar' },
  mobility_assessment: { summary: 'Reduzida' },
  muscle_strength: { summary: 'MRC 3/5' },
  balance_assessment: { summary: 'Berg 36/56' },
  gait_assessment: { summary: 'Claudicante' },
  range_of_motion: { summary: 'Flexao 45 graus' },
  pain_assessment: { eva: 8, location: 'Lombar' },
  clinical_observations: 'Rigidez matinal',
  clinical_hypotheses: 'Sobrecarga mecanica',
  observed_results: 'Limitacao funcional',
  therapeutic_objectives: 'Alivio de dor',
  treatment_plan_summary: 'Cinesioterapia',
  professional_name: 'Cristiane',
  professional_crefito: 'CREFITO-3/123456-F',
  created_at: '2026-11-01T10:00:00Z',
  updated_at: '2026-11-01T10:00:00Z',
  ...overrides,
});

describe('Estudo Clinico: Protocolos e Comparador Lado a Lado', () => {
  it('contem itens estruturados para Berg (14), Barthel (10) e MRC (6) e soma escores corretamente', () => {
    expect(BERG_ITEMS).toHaveLength(14);
    expect(BARTHEL_ITEMS).toHaveLength(10);
    expect(MRC_ITEMS).toHaveLength(6);

    expect(sumProtocolScores({ b1: 4, b2: 3, b3: 4 })).toBe(11);
  });

  it('compara duas avaliacoes e calcula corretamente o delta da escala EVA', () => {
    const initial = mkAssessment({ id: 'a-1', pain_assessment: { eva: 8 } });
    const reassessment = mkAssessment({
      id: 'a-2',
      assessment_type: 'reassessment',
      assessment_date: '2026-12-01T10:00:00Z',
      pain_assessment: { eva: 3 },
      mobility_assessment: { summary: 'Independente' },
    });

    const result = compareAssessments(initial, reassessment);
    expect(result.painDelta).toBe(-5);
    const mobilityRow = result.rows.find((r) => r.domain === 'Mobilidade');
    expect(mobilityRow?.changed).toBe(true);
    expect(mobilityRow?.valueA).toBe('Reduzida');
    expect(mobilityRow?.valueB).toBe('Independente');
  });
});

describe('Recorrencia de Agenda, Pacotes e Atalhos Home Care', () => {
  it('gera slots recorrentes semanais e sinaliza conflitos existentes', () => {
    const existing: Appointment[] = [
      {
        id: 'ap-1',
        professional_id: 'prof-1',
        patient_id: 'pat-1',
        institution_id: null,
        scheduled_start: '2026-12-29T09:00:00',
        scheduled_end: '2026-12-29T09:50:00',
        duration_minutes: 50,
        modality: 'home_care',
        location_address: null,
        expected_value: 150,
        status: 'scheduled',
        cancellation_reason: null,
        rescheduled_from_id: null,
        notes: null,
        completed_at: null,
        created_at: '2026-12-22T09:00:00',
        updated_at: '2026-12-22T09:00:00',
      },
    ];

    // 2026-12-22 e terca-feira (day 2)
    const slots = generateRecurringSlots({
      firstStart: new Date('2026-12-22T09:00:00'),
      durationMinutes: 50,
      intervalWeeks: 1,
      weekdays: [2],
      occurrences: 3,
      existingAppointments: existing,
    });

    expect(slots).toHaveLength(3);
    expect(slots[0].hasConflict).toBe(false);
    expect(slots[1].hasConflict).toBe(true); // 2026-12-29 conflita
    expect(slots[2].hasConflict).toBe(false);
  });

  it('calcula saldo restante e alerta de renovacao de pacotes', () => {
    expect(getPackageRemainingSessions({ total_sessions: 10, used_sessions: 8 })).toBe(2);
    expect(isPackageLowBalance({ total_sessions: 10, used_sessions: 8, status: 'active' })).toBe(true);
    expect(isPackageLowBalance({ total_sessions: 10, used_sessions: 3, status: 'active' })).toBe(false);

    const parsed = packageSchema.safeParse({
      patient_id: '0de6d14a-3dd2-4a4a-8d0e-6ac31fd15bd2',
      title: 'Pacote 10 sessoes',
      total_sessions: 10,
      package_value: 1200,
      start_date: '2026-12-22',
      create_financial: true,
    });
    expect(parsed.success).toBe(true);
  });

  it('gera URLs nativas de GPS e WhatsApp sem API paga e possui snippets clinicos', () => {
    expect(buildMapsUrl({ street: 'Av Paulista', number: '1000', city: 'Sao Paulo' })).toContain(
      'https://www.google.com/maps/search/?api=1&query='
    );
    expect(buildWhatsAppUrl('(11) 99999-8888', 'Ola')).toBe('https://wa.me/5511999998888?text=Ola');
    expect(EVOLUTION_SNIPPETS.length).toBeGreaterThanOrEqual(5);
  });

  it('garante RLS e funcao atomica na migration 0004 de pacotes', () => {
    const sql = fs.readFileSync(path.resolve('supabase/migrations/0004_packages_and_enhancements.sql'), 'utf-8');
    expect(sql).toContain('ALTER TABLE public.patient_packages ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.consume_package_session');
  });
});
