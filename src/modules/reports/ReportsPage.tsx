import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileBarChart2, FileDown } from 'lucide-react';
import { ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { exportRowsToCsv } from '@/lib/csv/csvExport';
import { MODALITY_LABELS, PATIENT_STATUS_LABELS } from '@/lib/labels';
import { listAppointments } from '@/modules/appointments/appointmentService';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  listAmendments,
  listAssessments,
  listEvolutions,
  listMeasurements,
  listTreatmentGoals,
  listTreatmentPlans,
} from '@/modules/clinical-records/clinicalService';
import { listExpenses, listFinancialTransactions } from '@/modules/financial/financialService';
import { listInstitutionPatients, listInstitutions } from '@/modules/institutions/institutionService';
import { listPatients } from '@/modules/patients/patientService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';

export function ReportsPage() {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';

  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [periodMonth, setPeriodMonth] = useState(new Date().toISOString().slice(0, 7));

  const patientsQuery = useQuery({ queryKey: ['patients', profId], queryFn: () => listPatients(profId), enabled: Boolean(profId) });
  const institutionsQuery = useQuery({ queryKey: ['institutions', profId], queryFn: () => listInstitutions(profId), enabled: Boolean(profId) });
  const linksQuery = useQuery({ queryKey: ['institution_patients', profId], queryFn: () => listInstitutionPatients(profId), enabled: Boolean(profId) });
  const appointmentsQuery = useQuery({ queryKey: ['appointments', profId], queryFn: () => listAppointments(profId), enabled: Boolean(profId) });
  const txQuery = useQuery({ queryKey: ['financial_transactions', profId], queryFn: () => listFinancialTransactions(profId), enabled: Boolean(profId) });
  const expQuery = useQuery({ queryKey: ['expenses', profId], queryFn: () => listExpenses(profId), enabled: Boolean(profId) });

  const patients = patientsQuery.data ?? [];
  const institutions = institutionsQuery.data ?? [];
  const activePatientId = selectedPatientId || patients[0]?.id || '';
  const activeInstitutionId = selectedInstitutionId || institutions[0]?.id || '';

  const getPdfContext = async () => {
    const [pdfMod, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    return { pdfMod, ctx: { profile, logoDataUrl, signatureDataUrl } };
  };

  const handlePatientDoc = async (
    kind:
      | 'ficha'
      | 'avaliacao'
      | 'evolucao'
      | 'fisioterapeutico'
      | 'acompanhamento'
      | 'comparativo'
      | 'plano'
      | 'alta'
  ) => {
    const patient = patients.find((p) => p.id === activePatientId);
    if (!patient) return;

    const [{ pdfMod, ctx }, assessments, evolutions, amendments, measurements, plans, goals] = await Promise.all([
      getPdfContext(),
      listAssessments(profId, patient.id),
      listEvolutions(profId, patient.id),
      listAmendments(profId, patient.id),
      listMeasurements(profId, patient.id),
      listTreatmentPlans(profId, patient.id),
      listTreatmentGoals(profId, patient.id),
    ]);

    switch (kind) {
      case 'ficha':
        pdfMod.generatePatientRegistrationPdf(patient, ctx);
        break;
      case 'avaliacao':
        if (assessments[0]) {
          pdfMod.generateAssessmentPdf(patient, assessments[0], ctx);
        }
        break;
      case 'evolucao':
        pdfMod.generateEvolutionsPdf(patient, evolutions, amendments, ctx);
        break;
      case 'plano':
        pdfMod.generateTherapeuticPlanPdf(patient, plans, goals, ctx);
        break;
      case 'fisioterapeutico':
        pdfMod.generateClinicalSummaryReportPdf({
          reportTitle: 'Relatorio Fisioterapeutico',
          patient,
          assessments,
          measurements,
          evolutionsCount: evolutions.length,
          ctx,
        });
        break;
      case 'acompanhamento':
        pdfMod.generateClinicalSummaryReportPdf({
          reportTitle: 'Relatorio de Acompanhamento',
          patient,
          assessments,
          measurements,
          evolutionsCount: evolutions.length,
          ctx,
        });
        break;
      case 'comparativo':
        pdfMod.generateClinicalSummaryReportPdf({
          reportTitle: 'Relatorio Comparativo de Evolucao',
          patient,
          assessments,
          measurements,
          evolutionsCount: evolutions.length,
          ctx,
        });
        break;
      case 'alta':
        pdfMod.generateClinicalSummaryReportPdf({
          reportTitle: 'Relatorio de Alta Fisioterapeutica',
          patient,
          assessments,
          measurements,
          evolutionsCount: evolutions.length,
          dischargeNotes: patient.therapeutic_objectives || 'Alta registrada conforme evolucao clinica.',
          ctx,
        });
        break;
    }
  };

  const handleMonthlyPdf = async () => {
    const { pdfMod, ctx } = await getPdfContext();
    const appts = (appointmentsQuery.data ?? []).filter((a) => a.scheduled_start.startsWith(periodMonth));
    const names = Object.fromEntries(patients.map((p) => [p.id, p.full_name]));
    pdfMod.generateMonthlyAttendanceReportPdf({
      periodLabel: periodMonth,
      appointments: appts,
      patientNamesById: names,
      ctx,
    });
  };

  const handleInstitutionPdf = async () => {
    const inst = institutions.find((i) => i.id === activeInstitutionId);
    if (!inst) return;
    const { pdfMod, ctx } = await getPdfContext();
    pdfMod.generateInstitutionReportPdf({
      institution: inst,
      linkedPatientsCount: (linksQuery.data ?? []).filter((l) => l.institution_id === inst.id && l.is_active).length,
      appointments: (appointmentsQuery.data ?? []).filter((a) => a.institution_id === inst.id),
      transactions: (txQuery.data ?? []).filter((t) => t.institution_id === inst.id),
      ctx,
    });
  };

  const handleFinancialPdf = async () => {
    const { pdfMod, ctx } = await getPdfContext();
    pdfMod.generateFinancialReportPdf({
      periodLabel: periodMonth,
      transactions: (txQuery.data ?? []).filter((t) => t.competence_date.startsWith(periodMonth)),
      expenses: (expQuery.data ?? []).filter((e) => e.competence_date.startsWith(periodMonth)),
      ctx,
    });
  };

  const handleExportPatientsCsv = () => {
    exportRowsToCsv(
      'pacientes-fisiogest.csv',
      ['Nome', 'Telefone', 'Modalidade', 'Status', 'Inicio', 'Valor Acordado'],
      patients.map((p) => [
        p.full_name,
        p.phone,
        MODALITY_LABELS[p.modality],
        PATIENT_STATUS_LABELS[p.status],
        p.start_date,
        p.agreed_value,
      ])
    );
  };

  const patientMap = useMemo(() => new Map(patients.map((p) => [p.id, p.full_name])), [patients]);

  if (patientsQuery.isLoading) return <LoadingState label="Preparando central de relatorios..." />;
  if (patientsQuery.error) return <ErrorState error={patientsQuery.error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central de Documentos e Relatorios"
        subtitle="Emissao de PDFs estruturados com identificacao profissional, CREFITO, logotipo e assinatura, alem de exportacao CSV."
      />

      {/* Documentos Individuais do Paciente */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileBarChart2 className="h-4 w-4 text-sky-600" />
            Documentos Clinicos por Paciente (PDF)
          </CardTitle>
          <CardDescription>Selecione um paciente para gerar seus documentos individuais.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-md space-y-1.5">
            <Label>Paciente</Label>
            <NativeSelect value={activePatientId} onChange={(e) => setSelectedPatientId(e.target.value)}>
              {patients.length === 0 ? <option value="">Nenhum paciente cadastrado</option> : null}
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Button variant="outline" disabled={!activePatientId} onClick={() => void handlePatientDoc('ficha')}>
              <FileDown className="h-4 w-4" />
              Ficha Cadastral
            </Button>
            <Button variant="outline" disabled={!activePatientId} onClick={() => void handlePatientDoc('avaliacao')}>
              <FileDown className="h-4 w-4" />
              Avaliacao Inicial/Atual
            </Button>
            <Button variant="outline" disabled={!activePatientId} onClick={() => void handlePatientDoc('evolucao')}>
              <FileDown className="h-4 w-4" />
              Evolucao Clinica
            </Button>
            <Button
              variant="outline"
              disabled={!activePatientId}
              onClick={() => void handlePatientDoc('fisioterapeutico')}
            >
              <FileDown className="h-4 w-4" />
              Relatorio Fisioterapeutico
            </Button>
            <Button
              variant="outline"
              disabled={!activePatientId}
              onClick={() => void handlePatientDoc('acompanhamento')}
            >
              <FileDown className="h-4 w-4" />
              Relatorio Acompanhamento
            </Button>
            <Button variant="outline" disabled={!activePatientId} onClick={() => void handlePatientDoc('comparativo')}>
              <FileDown className="h-4 w-4" />
              Comparativo de Evolucao
            </Button>
            <Button variant="outline" disabled={!activePatientId} onClick={() => void handlePatientDoc('plano')}>
              <FileDown className="h-4 w-4" />
              Plano Terapeutico
            </Button>
            <Button variant="outline" disabled={!activePatientId} onClick={() => void handlePatientDoc('alta')}>
              <FileDown className="h-4 w-4" />
              Relatorio de Alta
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Relatorios Gerenciais, Institucionais e Financeiros */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Relatorios Gerenciais por Periodo</CardTitle>
            <CardDescription>Selecione o mes de competencia para emissao.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-w-xs space-y-1.5">
              <Label>Mes de Competencia</Label>
              <Input type="month" value={periodMonth} onChange={(e) => setPeriodMonth(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void handleMonthlyPdf()}>
                <FileDown className="h-4 w-4" />
                Relatorio Mensal (PDF)
              </Button>
              <Button variant="secondary" onClick={() => void handleFinancialPdf()}>
                <FileDown className="h-4 w-4" />
                Relatorio Financeiro (PDF)
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Relatorios por Instituicao e Planilhas CSV</CardTitle>
            <CardDescription>Exportacao para planilhas e prestacao de contas institucional.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-w-xs space-y-1.5">
              <Label>Instituicao / ILPI</Label>
              <NativeSelect value={activeInstitutionId} onChange={(e) => setSelectedInstitutionId(e.target.value)}>
                {institutions.length === 0 ? <option value="">Nenhuma instituicao</option> : null}
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={!activeInstitutionId} onClick={() => void handleInstitutionPdf()}>
                <FileDown className="h-4 w-4" />
                Relatorio Instituicao (PDF)
              </Button>
              <Button variant="outline" onClick={handleExportPatientsCsv}>
                <Download className="h-4 w-4" />
                Exportar Pacientes ({patientMap.size}) CSV
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
