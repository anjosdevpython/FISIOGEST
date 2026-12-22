import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, FileDown, LineChart as LineChartIcon, Plus, Target } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { formatDate, formatDateTime } from '@/lib/formatters';
import { CLINICAL_NOTE_CATEGORY_LABELS, MEASUREMENT_CATEGORY_LABELS } from '@/lib/labels';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  buildClinicalTimeline,
  computeGoalSummary,
  isReassessmentOverdue,
} from '@/modules/clinical-records/clinicalDomain';
import {
  createMeasurement,
  getClinicalRecordByPatient,
  listAmendments,
  listAssessments,
  listEvolutions,
  listMeasurements,
  listTreatmentGoals,
  measurementSchema,
  type MeasurementFormValues,
} from '@/modules/clinical-records/clinicalService';
import { listPatients } from '@/modules/patients/patientService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';
import type { MeasurementCategory } from '@/types/database';

export function ClinicalTrackingPage() {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();

  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<MeasurementCategory>('pain');

  const patientsQuery = useQuery({
    queryKey: ['patients', profId],
    queryFn: () => listPatients(profId),
    enabled: Boolean(profId),
  });

  const activePatientId = selectedPatientId || patientsQuery.data?.[0]?.id || '';
  const selectedPatient = patientsQuery.data?.find((p) => p.id === activePatientId) ?? null;

  const recordQuery = useQuery({
    queryKey: ['clinical_record', profId, activePatientId],
    queryFn: () => getClinicalRecordByPatient(profId, activePatientId),
    enabled: Boolean(profId && activePatientId),
  });

  const assessmentsQuery = useQuery({
    queryKey: ['assessments', profId, activePatientId],
    queryFn: () => listAssessments(profId, activePatientId),
    enabled: Boolean(profId && activePatientId),
  });

  const evolutionsQuery = useQuery({
    queryKey: ['evolutions', profId, activePatientId],
    queryFn: () => listEvolutions(profId, activePatientId),
    enabled: Boolean(profId && activePatientId),
  });

  const amendmentsQuery = useQuery({
    queryKey: ['amendments', profId, activePatientId],
    queryFn: () => listAmendments(profId, activePatientId),
    enabled: Boolean(profId && activePatientId),
  });

  const measurementsQuery = useQuery({
    queryKey: ['measurements', profId, activePatientId],
    queryFn: () => listMeasurements(profId, activePatientId),
    enabled: Boolean(profId && activePatientId),
  });

  const goalsQuery = useQuery({
    queryKey: ['treatment_goals', profId, activePatientId],
    queryFn: () => listTreatmentGoals(profId, activePatientId),
    enabled: Boolean(profId && activePatientId),
  });

  const form = useForm<MeasurementFormValues>({
    resolver: zodResolver(measurementSchema),
    defaultValues: {
      measured_at: new Date().toISOString().slice(0, 16),
      category: 'pain',
      scale_name: 'EVA',
      numeric_value: 5,
      max_scale_value: 10,
      unit: 'pts',
      body_region: '',
      category_note_type: 'observed_result',
      notes: '',
    },
  });

  const addMeasurementMutation = useMutation({
    mutationFn: (vals: MeasurementFormValues) => {
      if (!recordQuery.data) throw new Error('Prontuario nao encontrado.');
      return createMeasurement({
        professionalId: profId,
        clinicalRecordId: recordQuery.data.id,
        patientId: activePatientId,
        values: vals,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['measurements', profId, activePatientId] });
      form.reset({
        measured_at: new Date().toISOString().slice(0, 16),
        category: selectedCategory,
        scale_name: selectedCategory === 'pain' ? 'EVA' : 'Escala Funcional',
        numeric_value: 0,
        max_scale_value: 10,
        unit: 'pts',
        body_region: '',
        category_note_type: 'observed_result',
        notes: '',
      });
    },
  });

  const measurements = measurementsQuery.data ?? [];
  const goals = goalsQuery.data ?? [];
  const assessments = assessmentsQuery.data ?? [];
  const evolutions = evolutionsQuery.data ?? [];
  const amendments = amendmentsQuery.data ?? [];

  const chartData = useMemo(() => {
    return measurements
      .filter((m) => m.category === selectedCategory && m.numeric_value !== null)
      .map((m) => ({
        date: formatDate(m.measured_at),
        valor: Number(m.numeric_value),
        escala: m.scale_name,
      }));
  }, [measurements, selectedCategory]);

  const timeline = useMemo(
    () =>
      buildClinicalTimeline({
        assessments,
        evolutions,
        amendments,
        appointments: [],
        measurements,
        goals,
      }),
    [assessments, evolutions, amendments, measurements, goals]
  );

  const goalSummary = computeGoalSummary(goals);
  const overdue = isReassessmentOverdue(recordQuery.data);

  const handleComparativePdf = async () => {
    if (!selectedPatient) return;
    const [{ generateClinicalSummaryReportPdf }, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    generateClinicalSummaryReportPdf({
      reportTitle: 'Relatorio Comparativo de Evolucao',
      patient: selectedPatient,
      assessments,
      measurements,
      evolutionsCount: evolutions.length,
      ctx: { profile, logoDataUrl, signatureDataUrl },
    });
  };

  if (patientsQuery.isLoading) return <LoadingState label="Carregando central clinica..." />;
  if (patientsQuery.error) return <ErrorState error={patientsQuery.error} />;
  if ((patientsQuery.data ?? []).length === 0) {
    return (
      <EmptyState
        title="Cadastre um paciente primeiro"
        description="A Central de Acompanhamento Clinico exibe graficos comparativos, escalas e metas por paciente."
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central de Acompanhamento Clinico"
        subtitle="Estudo individual, escalas configuraveis, metas e graficos comparativos sem substituicao da avaliacao profissional."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              className="w-64"
              value={activePatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              aria-label="Selecionar paciente"
            >
              {(patientsQuery.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </NativeSelect>
            <Button variant="outline" size="sm" onClick={() => void handleComparativePdf()}>
              <FileDown className="h-4 w-4" />
              PDF Comparativo
            </Button>
          </div>
        }
      />

      {overdue ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertCircle className="h-4 w-4 text-amber-600" />
          <span>
            Reavaliacao vencida em {formatDate(recordQuery.data?.next_reassessment_date)}. Recomenda-se registrar nova
            reavaliacao comparativa.
          </span>
        </div>
      ) : null}

      {/* Resumo de metas e avaliacoes */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Metas Alcancadas</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl text-emerald-700">
              <Target className="h-5 w-5" />
              {goalSummary.achieved} / {goalSummary.total}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">{goalSummary.pending} pendentes ou em andamento</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Comparacao de Avaliacoes</CardDescription>
            <CardTitle className="text-2xl">{assessments.length} registradas</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Ultima: {assessments[0] ? formatDate(assessments[0].assessment_date) : 'Nenhuma'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Medicoes Funcionais</CardDescription>
            <CardTitle className="text-2xl">{measurements.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Dor, mobilidade, forca, equilibrio e ADM</CardContent>
        </Card>
      </div>

      {/* Grafico comparativo e registro de medicao */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <LineChartIcon className="h-4 w-4 text-sky-600" />
                  Evolucao Quantitativa por Dominio
                </CardTitle>
                <CardDescription>Comparativo longitudinal das escalas registradas</CardDescription>
              </div>
              <NativeSelect
                className="w-52"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as MeasurementCategory)}
              >
                {Object.entries(MEASUREMENT_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </CardHeader>
          <CardContent className="h-72">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Nenhuma medicao numerica registrada para {MEASUREMENT_CATEGORY_LABELS[selectedCategory]}.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="valor"
                    name={MEASUREMENT_CATEGORY_LABELS[selectedCategory]}
                    stroke="#0284c7"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Registrar Medicao / Observacao</CardTitle>
            <CardDescription>Diferencie observacoes, hipoteses e resultados observados.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={form.handleSubmit((v) => addMeasurementMutation.mutate(v))} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Dominio</Label>
                  <NativeSelect {...form.register('category')}>
                    {Object.entries(MEASUREMENT_CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label>Categoria do Registro</Label>
                  <NativeSelect {...form.register('category_note_type')}>
                    <option value="observed_result">Resultado Observado</option>
                    <option value="observation">Observacao Clinica</option>
                    <option value="hypothesis">Hipotese Fisioterapeutica</option>
                  </NativeSelect>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1 col-span-2">
                  <Label>Escala / Teste *</Label>
                  <Input placeholder="Ex: EVA, Berg, TUG, MRC" {...form.register('scale_name')} />
                </div>
                <div className="space-y-1">
                  <Label>Valor</Label>
                  <Input
                    type="number"
                    step="0.1"
                    {...form.register('numeric_value', { setValueAs: (v: string) => (v === '' ? null : Number(v)) })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Data/Hora</Label>
                  <Input type="datetime-local" {...form.register('measured_at')} />
                </div>
                <div className="space-y-1">
                  <Label>Regiao Corporal</Label>
                  <Input placeholder="Opcional" {...form.register('body_region')} />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Notas Clinicas</Label>
                <Textarea rows={2} {...form.register('notes')} />
              </div>

              <Button type="submit" className="w-full" disabled={addMeasurementMutation.isPending}>
                <Plus className="h-4 w-4" />
                {addMeasurementMutation.isPending ? 'Registrando...' : 'Registrar Medicao'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Historico de Medicoes e Linha do Tempo */}
      <Card>
        <CardHeader>
          <CardTitle>Historico de Escalas, Observacoes e Hipoteses</CardTitle>
        </CardHeader>
        <CardContent>
          {measurements.length === 0 && timeline.length === 0 ? (
            <p className="text-sm text-slate-500">Sem registros clinicos para este paciente ainda.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {measurements.slice().reverse().map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {m.scale_name} ({MEASUREMENT_CATEGORY_LABELS[m.category]})
                      </span>
                      <Badge variant={m.category_note_type === 'hypothesis' ? 'warning' : 'default'}>
                        {CLINICAL_NOTE_CATEGORY_LABELS[m.category_note_type]}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      {formatDateTime(m.measured_at)} {m.body_region ? `| Regiao: ${m.body_region}` : ''}{' '}
                      {m.notes ? `| ${m.notes}` : ''}
                    </p>
                  </div>
                  <span className="text-base font-bold text-sky-700">
                    {m.numeric_value !== null ? `${m.numeric_value}${m.max_scale_value ? `/${m.max_scale_value}` : ''} ${m.unit ?? ''}` : '-'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
