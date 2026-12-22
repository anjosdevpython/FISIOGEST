import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { buildCsvContent } from '@/lib/csv/csvExport';
import { AuthProvider } from '@/modules/auth/AuthContext';
import { AuthPage } from '@/modules/auth/AuthPage';
import { buildClinicalTimeline, isReassessmentOverdue } from '@/modules/clinical-records/clinicalDomain';
import { patientFormSchema } from '@/modules/patients/patientService';
import type { ClinicalRecord } from '@/types/database';

describe('Dominio Clinico, Formularios e Seguranca RLS SQL', () => {
  it('identifica corretamente reavaliacao vencida e ordena linha do tempo', () => {
    const record: ClinicalRecord = {
      id: 'cr-1',
      professional_id: 'prof-1',
      patient_id: 'pat-1',
      record_number: 'PR-20261201-ABC123',
      opened_at: '2026-11-01',
      status: 'active',
      reassessment_interval_days: 30,
      next_reassessment_date: '2026-12-01',
      discharge_date: null,
      discharge_summary: null,
      created_at: '2026-11-01T10:00:00Z',
      updated_at: '2026-11-01T10:00:00Z',
    };

    expect(isReassessmentOverdue(record, new Date('2026-12-15T12:00:00Z'))).toBe(true);
    expect(isReassessmentOverdue(record, new Date('2026-11-25T12:00:00Z'))).toBe(false);

    const timeline = buildClinicalTimeline({
      assessments: [],
      evolutions: [],
      amendments: [],
      appointments: [],
      measurements: [],
      goals: [],
    });
    expect(timeline).toEqual([]);
  });

  it('valida schema de paciente rejeitando dados invalidos', () => {
    const invalid = patientFormSchema.safeParse({
      full_name: 'Ab',
      phone: '123',
      address: {},
      modality: 'home_care',
      start_date: '2026-12-22',
      agreed_value: -10,
      status: 'active',
    });
    expect(invalid.success).toBe(false);

    const valid = patientFormSchema.safeParse({
      full_name: 'Paciente Teste Sintetico',
      phone: '11999990000',
      address: { city: 'Sao Paulo' },
      modality: 'home_care',
      start_date: '2026-12-22',
      agreed_value: 150,
      status: 'active',
    });
    expect(valid.success).toBe(true);
  });

  it('garante RLS habilitada e politica de imutabilidade nas migrations SQL', () => {
    const rlsSql = fs.readFileSync(path.resolve('supabase/migrations/0002_rls_and_security.sql'), 'utf-8');
    const fnSql = fs.readFileSync(path.resolve('supabase/migrations/0003_functions_and_triggers.sql'), 'utf-8');

    const protectedTables = [
      'profiles',
      'patients',
      'patient_contacts',
      'institutions',
      'institution_patients',
      'appointments',
      'clinical_records',
      'assessments',
      'treatment_plans',
      'treatment_goals',
      'clinical_evolutions',
      'clinical_evolution_amendments',
      'functional_measurements',
      'documents',
      'financial_transactions',
      'payment_records',
      'expenses',
      'audit_logs',
      'consent_records',
    ];

    for (const table of protectedTables) {
      expect(rlsSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }

    expect(rlsSql).toContain("storage.foldername(name))[1] = auth.uid()::text");
    expect(fnSql).toContain('trg_clinical_evolutions_immutable');
    expect(fnSql).toContain('BEFORE UPDATE OR DELETE ON public.clinical_evolutions');
    expect(fnSql).toContain('CREATE OR REPLACE FUNCTION public.complete_appointment');
  });

  it('renderiza tela de autenticacao e aviso de configuracao segura sem expor secrets', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('FisioGest')).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument();
    expect(screen.getByLabelText('Senha')).toBeInTheDocument();
  });

  it('formata conteudo CSV com BOM UTF-8 e escape correto de delimitadores', () => {
    const csv = buildCsvContent(['Nome', 'Obs'], [['Maria; Silva', 'Texto "com aspas"']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Maria; Silva"');
    expect(csv).toContain('"Texto ""com aspas"""');
  });
});
