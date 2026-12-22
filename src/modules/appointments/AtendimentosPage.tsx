import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isToday } from 'date-fns';
import { CheckCircle2, ClipboardCheck, FileEdit } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/errors';
import { formatCurrency, formatDateTime } from '@/lib/formatters';
import { MODALITY_LABELS } from '@/lib/labels';
import { completeAppointmentAtomically, listAppointments } from '@/modules/appointments/appointmentService';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  createEvolution,
  evolutionSchema,
  listClinicalRecords,
  listEvolutions,
  type EvolutionFormValues,
} from '@/modules/clinical-records/clinicalService';
import { listPatients } from '@/modules/patients/patientService';
import type { Appointment } from '@/types/database';

export function AtendimentosPage() {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();

  const [evolveTarget, setEvolveTarget] = useState<Appointment | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const appointmentsQuery = useQuery({ queryKey: ['appointments', profId], queryFn: () => listAppointments(profId), enabled: Boolean(profId) });
  const patientsQuery = useQuery({ queryKey: ['patients', profId], queryFn: () => listPatients(profId), enabled: Boolean(profId) });
  const evolutionsQuery = useQuery({ queryKey: ['evolutions', profId], queryFn: () => listEvolutions(profId), enabled: Boolean(profId) });
  const recordsQuery = useQuery({ queryKey: ['clinical_records', profId], queryFn: () => listClinicalRecords(profId), enabled: Boolean(profId) });

  const patientMap = useMemo(() => new Map((patientsQuery.data ?? []).map((p) => [p.id, p])), [patientsQuery.data]);
  const recordByPatient = useMemo(() => new Map((recordsQuery.data ?? []).map((r) => [r.patient_id, r])), [recordsQuery.data]);
  const evolvedAppointmentIds = useMemo(
    () => new Set((evolutionsQuery.data ?? []).map((e) => e.appointment_id).filter(Boolean)),
    [evolutionsQuery.data]
  );

  const evoForm = useForm<EvolutionFormValues>({
    resolver: zodResolver(evolutionSchema),
    defaultValues: {
      session_datetime: new Date().toISOString().slice(0, 16),
      reported_complaints: '',
      observed_condition: '',
      procedures_performed: '',
      exercises_applied: '',
      attendance_response: 'Boa tolerancia ao atendimento',
      intercurrences: '',
      conducts: '',
      orientations: '',
      next_session_plan: '',
    },
  });

  const completeMutation = useMutation({
    mutationFn: (appt: Appointment) =>
      completeAppointmentAtomically({
        appointmentId: appt.id,
        createFinancial: true,
        billedAmount: appt.expected_value,
      }),
    onSuccess: (_data, appt) => {
      void queryClient.invalidateQueries({ queryKey: ['appointments', profId] });
      void queryClient.invalidateQueries({ queryKey: ['financial_transactions', profId] });
      setFeedback('Atendimento concluido e titulo financeiro gerado (pendente de recebimento).');
      openQuickEvolution(appt);
    },
    onError: (err) => setFeedback(getErrorMessage(err)),
  });

  const evoMutation = useMutation({
    mutationFn: (vals: EvolutionFormValues) => {
      if (!evolveTarget) throw new Error('Atendimento nao selecionado.');
      const rec = recordByPatient.get(evolveTarget.patient_id);
      if (!rec) throw new Error('Prontuario do paciente nao encontrado.');
      return createEvolution({
        professionalId: profId,
        clinicalRecordId: rec.id,
        patientId: evolveTarget.patient_id,
        professionalName: profile?.full_name || user?.email || 'Fisioterapeuta',
        professionalCrefito: profile?.crefito || 'CREFITO nao informado',
        values: { ...vals, appointment_id: evolveTarget.id },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['evolutions', profId] });
      setEvolveTarget(null);
      evoForm.reset();
      setFeedback('Evolucao clinica salva e vinculada ao atendimento com seguranca.');
    },
    onError: (err) => setFeedback(getErrorMessage(err)),
  });

  const openQuickEvolution = (appt: Appointment) => {
    evoForm.reset({
      session_datetime: new Date(appt.scheduled_start).toISOString().slice(0, 16),
      appointment_id: appt.id,
      reported_complaints: '',
      observed_condition: '',
      procedures_performed: '',
      exercises_applied: '',
      attendance_response: 'Boa tolerancia ao atendimento',
      intercurrences: '',
      conducts: '',
      orientations: '',
      next_session_plan: '',
    });
    setEvolveTarget(appt);
  };

  const todayAppointments = useMemo(
    () =>
      (appointmentsQuery.data ?? []).filter(
        (a) => isToday(new Date(a.scheduled_start)) && a.status !== 'cancelled' && a.status !== 'rescheduled'
      ),
    [appointmentsQuery.data]
  );

  const pendingEvolutionAppointments = useMemo(
    () =>
      (appointmentsQuery.data ?? []).filter(
        (a) => a.status === 'completed' && !evolvedAppointmentIds.has(a.id)
      ),
    [appointmentsQuery.data, evolvedAppointmentIds]
  );

  if (appointmentsQuery.isLoading || patientsQuery.isLoading) {
    return <LoadingState label="Carregando atendimentos..." />;
  }
  if (appointmentsQuery.error) return <ErrorState error={appointmentsQuery.error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Atendimentos e Evolucao Rapida"
        subtitle="Interface agil para atendimentos domiciliares (Home Care): conclua a sessao e registre a evolucao em poucos toques."
      />

      {feedback ? (
        <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">{feedback}</div>
      ) : null}

      {/* Secao 1: Atendimentos de Hoje */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-sky-600" />
            Atendimentos de Hoje ({todayAppointments.length})
          </CardTitle>
          <CardDescription>Acao rapida em campo para concluir sessoes e gerar lancamento a receber.</CardDescription>
        </CardHeader>
        <CardContent>
          {todayAppointments.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum atendimento programado para hoje.</p>
          ) : (
            <div className="space-y-3">
              {todayAppointments.map((appt) => {
                const pat = patientMap.get(appt.patient_id);
                const hasEvo = evolvedAppointmentIds.has(appt.id);
                return (
                  <div
                    key={appt.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Link to={`/pacientes/${appt.patient_id}`} className="font-semibold text-sky-700 hover:underline">
                          {pat?.full_name ?? 'Paciente'}
                        </Link>
                        <Badge variant={appt.status === 'completed' ? 'success' : 'default'}>
                          {appt.status === 'completed' ? 'Realizado' : 'Agendado'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {formatDateTime(appt.scheduled_start)} | {MODALITY_LABELS[appt.modality]} |{' '}
                        {formatCurrency(appt.expected_value)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {appt.status !== 'completed' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={completeMutation.isPending}
                          onClick={() => completeMutation.mutate(appt)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Concluir e Evoluir
                        </Button>
                      ) : !hasEvo ? (
                        <Button size="sm" onClick={() => openQuickEvolution(appt)}>
                          <FileEdit className="h-4 w-4" />
                          Registrar Evolucao
                        </Button>
                      ) : (
                        <Badge variant="success">Evolucao Concluida</Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Secao 2: Atendimentos Concluidos Pendentes de Evolucao */}
      <Card>
        <CardHeader>
          <CardTitle>Pendentes de Evolucao Clinica ({pendingEvolutionAppointments.length})</CardTitle>
          <CardDescription>
            Sessoes ja marcadas como realizadas que ainda nao possuem evolucao vinculada no prontuario.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pendingEvolutionAppointments.length === 0 ? (
            <EmptyState
              title="Nenhuma evolucao pendente"
              description="Todos os atendimentos concluidos estao devidamente evoluidos."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingEvolutionAppointments.map((appt) => {
                const pat = patientMap.get(appt.patient_id);
                return (
                  <div key={appt.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-medium text-slate-900">{pat?.full_name ?? 'Paciente'}</p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(appt.scheduled_start)} — {MODALITY_LABELS[appt.modality]}
                      </p>
                    </div>
                    <Button size="sm" onClick={() => openQuickEvolution(appt)}>
                      <FileEdit className="h-4 w-4" />
                      Evoluir Agora
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Evolucao Rapida */}
      <Modal open={Boolean(evolveTarget)} onOpenChange={(o) => !o && setEvolveTarget(null)}>
        <ModalContent
          title={`Evolucao Rapida — ${patientMap.get(evolveTarget?.patient_id ?? '')?.full_name ?? ''}`}
          description="Registro imutavel vinculado automaticamente ao atendimento."
          maxWidthClass="max-w-2xl"
        >
          <form onSubmit={evoForm.handleSubmit((v) => evoMutation.mutate(v))} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Queixas Relatadas *</Label>
                <Textarea rows={2} placeholder="Dor, fadiga, relato do paciente..." {...evoForm.register('reported_complaints')} />
              </div>
              <div className="space-y-1">
                <Label>Condicao Observada *</Label>
                <Textarea rows={2} placeholder="Sinais vitais, postura, edema..." {...evoForm.register('observed_condition')} />
              </div>
              <div className="space-y-1">
                <Label>Procedimentos Realizados *</Label>
                <Textarea rows={2} placeholder="Cinesioterapia, mobilizacao, TENS..." {...evoForm.register('procedures_performed')} />
              </div>
              <div className="space-y-1">
                <Label>Exercicios Aplicados *</Label>
                <Textarea rows={2} placeholder="Alongamentos, fortalecimento, marcha..." {...evoForm.register('exercises_applied')} />
              </div>
              <div className="space-y-1">
                <Label>Resposta ao Atendimento *</Label>
                <Input {...evoForm.register('attendance_response')} />
              </div>
              <div className="space-y-1">
                <Label>Condutas *</Label>
                <Input {...evoForm.register('conducts')} />
              </div>
              <div className="space-y-1">
                <Label>Orientacoes</Label>
                <Input {...evoForm.register('orientations')} />
              </div>
              <div className="space-y-1">
                <Label>Proxima Sessao</Label>
                <Input {...evoForm.register('next_session_plan')} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEvolveTarget(null)}>
                Depois
              </Button>
              <Button type="submit" variant="secondary" disabled={evoMutation.isPending}>
                {evoMutation.isPending ? 'Salvando...' : 'Salvar Evolucao'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
