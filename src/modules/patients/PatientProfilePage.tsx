import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, CheckCircle2, Clock, FileDown, MapPin, MessageCircle, Package, Plus, ShieldAlert } from 'lucide-react';
import { ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTableWrapper, TableBody, TableCell, TableHead, TableHeaderCell } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { getErrorMessage } from '@/lib/errors';
import { calculateAge, formatCurrency, formatDate, formatDateTime } from '@/lib/formatters';
import {
  APPOINTMENT_STATUS_LABELS,
  FINANCIAL_STATUS_LABELS,
  MODALITY_LABELS,
  PATIENT_STATUS_LABELS,
} from '@/lib/labels';
import { buildMapsUrl, buildWhatsAppUrl } from '@/lib/quickActions';
import { listAppointments } from '@/modules/appointments/appointmentService';
import { useAuth } from '@/modules/auth/AuthContext';
import { buildClinicalTimeline, computeGoalSummary, isReassessmentOverdue } from '@/modules/clinical-records/clinicalDomain';
import {
  getClinicalRecordByPatient,
  listAmendments,
  listAssessments,
  listEvolutions,
  listMeasurements,
  listTreatmentGoals,
  listTreatmentPlans,
} from '@/modules/clinical-records/clinicalService';
import { PatientAssessmentsTab } from '@/modules/clinical-records/components/PatientAssessmentsTab';
import { PatientEvolutionsTab } from '@/modules/clinical-records/components/PatientEvolutionsTab';
import { PatientTreatmentPlanTab } from '@/modules/clinical-records/components/PatientTreatmentPlanTab';
import { PatientDocumentsTab } from '@/modules/documents/components/PatientDocumentsTab';
import { listDocuments } from '@/modules/documents/documentService';
import { listFinancialTransactions, registerPaymentRecord } from '@/modules/financial/financialService';
import { listConsentRecords } from '@/modules/lgpd/lgpdService';
import {
  PatientClinicalHistoryTab,
  PatientPersonalTab,
} from '@/modules/patients/components/PatientPersonalAndClinicalTabs';
import {
  createPatientPackage,
  getPackageRemainingSessions,
  listPatientPackages,
} from '@/modules/patients/packageService';
import { getPatientById, listPatientContacts } from '@/modules/patients/patientService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';
import type { FinancialTransaction } from '@/types/database';

export function PatientProfilePage() {
  const { id: patientId = '' } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [payFeedback, setPayFeedback] = useState<string | null>(null);
  const [pkgTitle, setPkgTitle] = useState('Pacote 10 sessoes');
  const [pkgSessions, setPkgSessions] = useState('10');
  const [pkgValue, setPkgValue] = useState('1200');

  const patientQuery = useQuery({
    queryKey: ['patient', profId, patientId],
    queryFn: () => getPatientById(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const contactsQuery = useQuery({
    queryKey: ['patient_contacts', profId, patientId],
    queryFn: () => listPatientContacts(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const recordQuery = useQuery({
    queryKey: ['clinical_record', profId, patientId],
    queryFn: () => getClinicalRecordByPatient(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const assessmentsQuery = useQuery({
    queryKey: ['assessments', profId, patientId],
    queryFn: () => listAssessments(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const evolutionsQuery = useQuery({
    queryKey: ['evolutions', profId, patientId],
    queryFn: () => listEvolutions(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const amendmentsQuery = useQuery({
    queryKey: ['amendments', profId, patientId],
    queryFn: () => listAmendments(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const plansQuery = useQuery({
    queryKey: ['treatment_plans', profId, patientId],
    queryFn: () => listTreatmentPlans(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const goalsQuery = useQuery({
    queryKey: ['treatment_goals', profId, patientId],
    queryFn: () => listTreatmentGoals(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const measurementsQuery = useQuery({
    queryKey: ['measurements', profId, patientId],
    queryFn: () => listMeasurements(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const appointmentsQuery = useQuery({
    queryKey: ['appointments', profId],
    queryFn: () => listAppointments(profId),
    enabled: Boolean(profId),
  });

  const documentsQuery = useQuery({
    queryKey: ['documents', profId, patientId],
    queryFn: () => listDocuments(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const consentsQuery = useQuery({
    queryKey: ['consents', profId, patientId],
    queryFn: () => listConsentRecords(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const txQuery = useQuery({
    queryKey: ['financial_transactions', profId],
    queryFn: () => listFinancialTransactions(profId),
    enabled: Boolean(profId),
  });

  const packagesQuery = useQuery({
    queryKey: ['patient_packages', profId, patientId],
    queryFn: () => listPatientPackages(profId, patientId),
    enabled: Boolean(profId && patientId),
  });

  const createPackageMutation = useMutation({
    mutationFn: () =>
      createPatientPackage(profId, {
        patient_id: patientId,
        title: pkgTitle,
        total_sessions: Number(pkgSessions || 10),
        package_value: Number(pkgValue || 0),
        start_date: new Date().toISOString().slice(0, 10),
        create_financial: true,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient_packages', profId, patientId] });
      void queryClient.invalidateQueries({ queryKey: ['patient_packages', profId] });
      void queryClient.invalidateQueries({ queryKey: ['financial_transactions', profId] });
      showToast('Pacote criado e lancado no financeiro.');
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const quickReceiveMutation = useMutation({
    mutationFn: (tx: FinancialTransaction) => {
      const open = Number((Number(tx.billed_amount) - Number(tx.received_amount)).toFixed(2));
      return registerPaymentRecord({
        professionalId: profId,
        transaction: tx,
        values: {
          payment_date: new Date().toISOString().slice(0, 10),
          amount: open,
          payment_method: 'pix',
          notes: 'Quitacao registrada no perfil do paciente.',
        },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['financial_transactions', profId] });
      setPayFeedback('Recebimento registrado com sucesso.');
    },
  });

  const patient = patientQuery.data;
  const clinicalRecord = recordQuery.data ?? null;
  const assessments = assessmentsQuery.data ?? [];
  const evolutions = evolutionsQuery.data ?? [];
  const amendments = amendmentsQuery.data ?? [];
  const plans = plansQuery.data ?? [];
  const goals = goalsQuery.data ?? [];
  const measurements = measurementsQuery.data ?? [];
  const patientAppointments = useMemo(
    () => (appointmentsQuery.data ?? []).filter((a) => a.patient_id === patientId),
    [appointmentsQuery.data, patientId]
  );
  const patientTransactions = useMemo(
    () => (txQuery.data ?? []).filter((t) => t.patient_id === patientId),
    [txQuery.data, patientId]
  );

  const timeline = useMemo(
    () =>
      buildClinicalTimeline({
        assessments,
        evolutions,
        amendments,
        appointments: patientAppointments,
        measurements,
        goals,
      }),
    [assessments, evolutions, amendments, patientAppointments, measurements, goals]
  );

  const goalSummary = useMemo(() => computeGoalSummary(goals), [goals]);
  const overdueReassessment = isReassessmentOverdue(clinicalRecord);

  const handleGeneratePhysioReport = async () => {
    if (!patient) return;
    const [{ generateClinicalSummaryReportPdf }, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    generateClinicalSummaryReportPdf({
      reportTitle: 'Relatorio Fisioterapeutico',
      patient,
      assessments,
      measurements,
      evolutionsCount: evolutions.length,
      ctx: { profile, logoDataUrl, signatureDataUrl },
    });
  };

  if (patientQuery.isLoading) return <LoadingState label="Carregando prontuario completo do paciente..." />;
  if (patientQuery.error || !patient) return <ErrorState error={patientQuery.error} />;

  const age = calculateAge(patient.birth_date);
  const mapsUrl = buildMapsUrl(patient.address);
  const waUrl = buildWhatsAppUrl(patient.phone, `Ola ${patient.full_name.split(' ')[0]}, tudo bem?`);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link to="/pacientes" className="inline-flex items-center gap-1 text-sky-600 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Voltar para Pacientes
        </Link>
      </div>

      <PageHeader
        title={patient.full_name}
        subtitle={`Prontuario: ${clinicalRecord?.record_number ?? '-'} | ${MODALITY_LABELS[patient.modality]}${age !== null ? ` | ${age} anos` : ''}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge variant={patient.status === 'active' ? 'success' : 'neutral'}>
              {PATIENT_STATUS_LABELS[patient.status]}
            </Badge>
            {overdueReassessment ? <Badge variant="warning">Reavaliacao Vencida</Badge> : null}
            {mapsUrl ? (
              <Button asChild variant="outline" size="sm">
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                  <MapPin className="h-4 w-4 text-sky-600" />
                  Rota GPS
                </a>
              </Button>
            ) : null}
            {waUrl ? (
              <Button asChild variant="outline" size="sm">
                <a href={waUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  WhatsApp
                </a>
              </Button>
            ) : null}
            <Button variant="outline" size="sm" onClick={() => void handleGeneratePhysioReport()}>
              <FileDown className="h-4 w-4" />
              Relatorio Fisioterapeutico PDF
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="resumo">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="resumo">1. Resumo</TabsTrigger>
          <TabsTrigger value="cadastrais">2. Dados Cadastrais</TabsTrigger>
          <TabsTrigger value="historico">3. Historico Clinico</TabsTrigger>
          <TabsTrigger value="avaliacoes">4. Avaliacoes ({assessments.length})</TabsTrigger>
          <TabsTrigger value="evolucoes">5. Evolucoes ({evolutions.length})</TabsTrigger>
          <TabsTrigger value="atendimentos">6. Atendimentos ({patientAppointments.length})</TabsTrigger>
          <TabsTrigger value="plano">7. Plano Terapeutico</TabsTrigger>
          <TabsTrigger value="documentos">8. Documentos</TabsTrigger>
          <TabsTrigger value="financeiro">9. Financeiro</TabsTrigger>
          <TabsTrigger value="timeline">10. Linha do Tempo</TabsTrigger>
        </TabsList>

        {/* 1. Resumo */}
        <TabsContent value="resumo" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Sessoes Realizadas</CardDescription>
                <CardTitle className="text-2xl">
                  {patientAppointments.filter((a) => a.status === 'completed').length}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">{evolutions.length} evolucoes registradas</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Metas Terapeuticas</CardDescription>
                <CardTitle className="text-2xl">
                  {goalSummary.achieved}/{goalSummary.total}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">{goalSummary.pending} pendentes</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Proxima Reavaliacao</CardDescription>
                <CardTitle className="text-xl">{formatDate(clinicalRecord?.next_reassessment_date)}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Intervalo: {clinicalRecord?.reassessment_interval_days ?? 30} dias
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Valor Acordado</CardDescription>
                <CardTitle className="text-2xl">{formatCurrency(patient.agreed_value)}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Frequencia: {patient.attendance_frequency || '-'}
              </CardContent>
            </Card>
          </div>

          {patient.allergies || patient.medical_restrictions ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">Alertas Clinicos e Restricoes</p>
                {patient.medical_restrictions ? <p>Restricoes medicas: {patient.medical_restrictions}</p> : null}
                {patient.allergies ? <p>Alergias informadas: {patient.allergies}</p> : null}
              </div>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Sintese do Caso</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="font-semibold text-slate-700">Diagnostico Medico Informado</p>
                <p className="text-slate-600">{patient.medical_diagnosis || '-'}</p>
              </div>
              <div>
                <p className="font-semibold text-slate-700">Queixa Principal</p>
                <p className="text-slate-600">{patient.chief_complaint || '-'}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="font-semibold text-slate-700">Objetivos Terapeuticos</p>
                <p className="text-slate-600">{patient.therapeutic_objectives || '-'}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Dados Cadastrais */}
        <TabsContent value="cadastrais">
          <PatientPersonalTab patient={patient} contacts={contactsQuery.data ?? []} />
        </TabsContent>

        {/* 3. Historico Clinico */}
        <TabsContent value="historico">
          <PatientClinicalHistoryTab patient={patient} />
        </TabsContent>

        {/* 4. Avaliacoes */}
        <TabsContent value="avaliacoes">
          <PatientAssessmentsTab patient={patient} clinicalRecord={clinicalRecord} assessments={assessments} />
        </TabsContent>

        {/* 5. Evolucoes */}
        <TabsContent value="evolucoes">
          <PatientEvolutionsTab
            patient={patient}
            clinicalRecord={clinicalRecord}
            evolutions={evolutions}
            amendments={amendments}
          />
        </TabsContent>

        {/* 6. Atendimentos */}
        <TabsContent value="atendimentos">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Historico de Atendimentos</CardTitle>
                <Button asChild size="sm" variant="outline">
                  <Link to="/agenda">
                    <Calendar className="h-4 w-4" />
                    Abrir Agenda
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {patientAppointments.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum atendimento registrado para este paciente.</p>
              ) : (
                <DataTableWrapper>
                  <TableHead>
                    <tr>
                      <TableHeaderCell>Data e Hora</TableHeaderCell>
                      <TableHeaderCell>Modalidade</TableHeaderCell>
                      <TableHeaderCell>Valor Previsto</TableHeaderCell>
                      <TableHeaderCell>Status</TableHeaderCell>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {patientAppointments.map((a) => (
                      <tr key={a.id}>
                        <TableCell>{formatDateTime(a.scheduled_start)}</TableCell>
                        <TableCell>{MODALITY_LABELS[a.modality]}</TableCell>
                        <TableCell>{formatCurrency(a.expected_value)}</TableCell>
                        <TableCell>
                          <Badge variant={a.status === 'completed' ? 'success' : 'default'}>
                            {APPOINTMENT_STATUS_LABELS[a.status]}
                          </Badge>
                        </TableCell>
                      </tr>
                    ))}
                  </TableBody>
                </DataTableWrapper>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 7. Plano Terapeutico */}
        <TabsContent value="plano">
          <PatientTreatmentPlanTab
            patient={patient}
            clinicalRecord={clinicalRecord}
            plans={plans}
            goals={goals}
          />
        </TabsContent>

        {/* 8. Documentos e LGPD */}
        <TabsContent value="documentos">
          <PatientDocumentsTab
            patient={patient}
            documents={documentsQuery.data ?? []}
            consents={consentsQuery.data ?? []}
          />
        </TabsContent>

        {/* 9. Financeiro */}
        <TabsContent value="financeiro" className="space-y-4">
          {payFeedback ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              {payFeedback}
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-4 w-4 text-sky-600" />
                Pacotes de Sessoes e Saldo
              </CardTitle>
              <CardDescription>
                Controle sessoes contratadas vs. consumidas para pacientes recorrentes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {packagesQuery.data?.migrationMissing ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Para habilitar o controle de pacotes no banco, execute a migration{' '}
                  <code>supabase/migrations/0004_packages_and_enhancements.sql</code> no SQL Editor do Supabase.
                </div>
              ) : (
                <>
                  {(packagesQuery.data?.packages ?? []).length === 0 ? (
                    <p className="text-sm text-slate-500">Nenhum pacote cadastrado para este paciente.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(packagesQuery.data?.packages ?? []).map((pkg) => {
                        const remaining = getPackageRemainingSessions(pkg);
                        return (
                          <div key={pkg.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900">{pkg.title}</span>
                              <Badge variant={pkg.status === 'active' ? 'success' : 'neutral'}>
                                {pkg.used_sessions}/{pkg.total_sessions} usadas
                              </Badge>
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                              Restam {remaining} sessoes | Valor: {formatCurrency(pkg.package_value)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-4 items-end">
                    <div className="space-y-1">
                      <Label>Titulo do Pacote</Label>
                      <Input value={pkgTitle} onChange={(e) => setPkgTitle(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label>Sessoes</Label>
                      <Input type="number" min={1} value={pkgSessions} onChange={(e) => setPkgSessions(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label>Valor (R$)</Label>
                      <Input type="number" step="0.01" value={pkgValue} onChange={(e) => setPkgValue(e.target.value)} />
                    </div>
                    <Button
                      size="sm"
                      disabled={createPackageMutation.isPending}
                      onClick={() => createPackageMutation.mutate()}
                    >
                      <Plus className="h-4 w-4" />
                      Criar Pacote
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lancamentos Financeiros do Paciente</CardTitle>
              <CardDescription>
                Atendimentos concluidos geram titulos pendentes; baixas parciais ou totais exigem registro de recebimento.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {patientTransactions.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhuma movimentacao financeira para este paciente.</p>
              ) : (
                <DataTableWrapper>
                  <TableHead>
                    <tr>
                      <TableHeaderCell>Vencimento</TableHeaderCell>
                      <TableHeaderCell>Descricao</TableHeaderCell>
                      <TableHeaderCell>Faturado</TableHeaderCell>
                      <TableHeaderCell>Recebido</TableHeaderCell>
                      <TableHeaderCell>Status</TableHeaderCell>
                      <TableHeaderCell className="text-right">Acao</TableHeaderCell>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {patientTransactions.map((tx) => {
                      const open = Number((Number(tx.billed_amount) - Number(tx.received_amount)).toFixed(2));
                      return (
                        <tr key={tx.id}>
                          <TableCell>{formatDate(tx.due_date)}</TableCell>
                          <TableCell>{tx.description}</TableCell>
                          <TableCell>{formatCurrency(tx.billed_amount)}</TableCell>
                          <TableCell>{formatCurrency(tx.received_amount)}</TableCell>
                          <TableCell>
                            <Badge variant={tx.status === 'paid' ? 'success' : 'warning'}>
                              {FINANCIAL_STATUS_LABELS[tx.status]}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {open > 0 && tx.status !== 'cancelled' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={quickReceiveMutation.isPending}
                                onClick={() => quickReceiveMutation.mutate(tx)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Quitar ({formatCurrency(open)})
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-400">Quitado</span>
                            )}
                          </TableCell>
                        </tr>
                      );
                    })}
                  </TableBody>
                </DataTableWrapper>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 10. Linha do Tempo */}
        <TabsContent value="timeline">
          <Card>
            <CardHeader>
              <CardTitle>Linha do Tempo Clinica Unificada</CardTitle>
              <CardDescription>
                Ordem cronologica reversa de avaliacoes, evolucoes imutaveis, aditamentos, medicoes e metas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {timeline.length === 0 ? (
                <p className="text-sm text-slate-500">Sem eventos clinicos registrados ate o momento.</p>
              ) : (
                <div className="space-y-4 border-l-2 border-sky-200 pl-4">
                  {timeline.map((ev) => (
                    <div key={ev.id} className="relative rounded-lg border border-slate-200 bg-white p-3">
                      <span className="absolute -left-[23px] top-4 h-3 w-3 rounded-full border-2 border-white bg-sky-600" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{ev.title}</span>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          {ev.badge ? <Badge>{ev.badge}</Badge> : null}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {formatDateTime(ev.date)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{ev.subtitle}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
