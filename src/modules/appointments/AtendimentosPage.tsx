import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isToday } from 'date-fns';
import { CheckCircle2, ClipboardCheck, FileEdit, MapPin, MessageCircle, Plus, Sparkles } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { getErrorMessage } from '@/lib/errors';
import { formatCurrency, formatDateTime } from '@/lib/formatters';
import { MODALITY_LABELS } from '@/lib/labels';
import { buildMapsUrl, buildWhatsAppUrl, EVOLUTION_SNIPPETS } from '@/lib/quickActions';
import {
  completeAppointmentAtomically,
  listAppointments,
} from '@/modules/appointments/appointmentService';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  createEvolution,
  evolutionSchema,
  listClinicalRecords,
  listEvolutions,
  type EvolutionFormValues,
} from '@/modules/clinical-records/clinicalService';
import { createFinancialTransaction } from '@/modules/financial/financialService';
import {
  consumePackageSession,
  getPackageRemainingSessions,
  isPackageLowBalance,
  listPatientPackages,
} from '@/modules/patients/packageService';
import { listPatients } from '@/modules/patients/patientService';
import type { Appointment } from '@/types/database';

type WalkInBillingMode = 'none' | 'charge' | 'package';

export function AtendimentosPage() {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [evolveTarget, setEvolveTarget] = useState<Appointment | null>(null);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInPatientId, setWalkInPatientId] = useState('');
  const [walkInBillingMode, setWalkInBillingMode] = useState<WalkInBillingMode>('none');
  const [walkInChargeAmount, setWalkInChargeAmount] = useState('150');
  const [walkInPackageId, setWalkInPackageId] = useState('');

  const appointmentsQuery = useQuery({ queryKey: ['appointments', profId], queryFn: () => listAppointments(profId), enabled: Boolean(profId) });
  const patientsQuery = useQuery({ queryKey: ['patients', profId], queryFn: () => listPatients(profId), enabled: Boolean(profId) });
  const evolutionsQuery = useQuery({ queryKey: ['evolutions', profId], queryFn: () => listEvolutions(profId), enabled: Boolean(profId) });
  const recordsQuery = useQuery({ queryKey: ['clinical_records', profId], queryFn: () => listClinicalRecords(profId), enabled: Boolean(profId) });
  const packagesQuery = useQuery({ queryKey: ['patient_packages', profId], queryFn: () => listPatientPackages(profId), enabled: Boolean(profId) });

  const patients = useMemo(() => patientsQuery.data ?? [], [patientsQuery.data]);
  const patientMap = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
  const recordByPatient = useMemo(() => new Map((recordsQuery.data ?? []).map((r) => [r.patient_id, r])), [recordsQuery.data]);
  const evolvedAppointmentIds = useMemo(
    () => new Set((evolutionsQuery.data ?? []).map((e) => e.appointment_id).filter(Boolean)),
    [evolutionsQuery.data]
  );

  const packages = useMemo(() => packagesQuery.data?.packages ?? [], [packagesQuery.data]);
  const activePackagesForWalkIn = useMemo(
    () => packages.filter((pkg) => pkg.patient_id === walkInPatientId && pkg.status === 'active'),
    [packages, walkInPatientId]
  );
  const lowBalancePackages = useMemo(() => packages.filter((p) => isPackageLowBalance(p)), [packages]);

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

  const walkInForm = useForm<EvolutionFormValues>({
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
      showToast('Atendimento concluido e titulo a receber gerado.');
      openQuickEvolution(appt);
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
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
      showToast('Evolucao clinica salva e vinculada ao atendimento.');
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
  });

  const walkInMutation = useMutation({
    mutationFn: async (vals: EvolutionFormValues) => {
      const targetPat = patientMap.get(walkInPatientId);
      const rec = recordByPatient.get(walkInPatientId);
      if (!targetPat || !rec) throw new Error('Selecione um paciente com prontuario valido.');

      if (walkInBillingMode === 'package') {
        if (!walkInPackageId) throw new Error('Selecione o pacote ativo do paciente.');
        await consumePackageSession(walkInPackageId);
      }

      const evo = await createEvolution({
        professionalId: profId,
        clinicalRecordId: rec.id,
        patientId: targetPat.id,
        professionalName: profile?.full_name || user?.email || 'Fisioterapeuta',
        professionalCrefito: profile?.crefito || 'CREFITO nao informado',
        values: { ...vals, appointment_id: null },
      });

      if (walkInBillingMode === 'charge' && Number(walkInChargeAmount) > 0) {
        await createFinancialTransaction(profId, {
          patient_id: targetPat.id,
          source_type: targetPat.modality === 'insurance' ? 'insurance' : 'private_attendance',
          description: `Atendimento Avulso - ${targetPat.full_name}`,
          competence_date: vals.session_datetime.slice(0, 10),
          due_date: vals.session_datetime.slice(0, 10),
          expected_amount: Number(walkInChargeAmount),
          billed_amount: Number(walkInChargeAmount),
          status: 'pending',
        });
      }

      return evo;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['evolutions', profId] });
      void queryClient.invalidateQueries({ queryKey: ['financial_transactions', profId] });
      void queryClient.invalidateQueries({ queryKey: ['patient_packages', profId] });
      setWalkInOpen(false);
      walkInForm.reset();
      showToast('Atendimento avulso e evolucao registrados com sucesso.');
    },
    onError: (err) => showToast(getErrorMessage(err), 'error'),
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

  const appendSnippet = (
    targetForm: typeof evoForm,
    field: 'procedures_performed' | 'exercises_applied' | 'conducts',
    text: string
  ) => {
    const cur = targetForm.getValues(field) || '';
    targetForm.setValue(field, cur ? `${cur}\n${text}` : text, { shouldDirty: true });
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
        subtitle="Atendimento de hoje, sessoes pendentes e registro avulso para pacientes recorrentes."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              const firstPat = patients[0];
              setWalkInPatientId(firstPat?.id ?? '');
              setWalkInChargeAmount(String(firstPat?.agreed_value ?? 150));
              setWalkInBillingMode('none');
              setWalkInOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Atendimento Avulso (Sem Agenda)
          </Button>
        }
      />

      {lowBalancePackages.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">Pacotes com saldo baixo para renovacao:</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {lowBalancePackages.map((pkg) => (
              <li key={pkg.id}>
                {patientMap.get(pkg.patient_id)?.full_name ?? 'Paciente'} — {pkg.title}: restam{' '}
                {getPackageRemainingSessions(pkg)} de {pkg.total_sessions} sessoes.
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Secao 1: Atendimentos de Hoje */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-sky-600" />
            Atendimentos de Hoje ({todayAppointments.length})
          </CardTitle>
          <CardDescription>Acao rapida em campo com rota GPS, WhatsApp e evolucao com 1 toque.</CardDescription>
        </CardHeader>
        <CardContent>
          {todayAppointments.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nenhum atendimento agendado para hoje. Use "Atendimento Avulso" para pacientes recorrentes sem horario fixo.
            </p>
          ) : (
            <div className="space-y-3">
              {todayAppointments.map((appt) => {
                const pat = patientMap.get(appt.patient_id);
                const hasEvo = evolvedAppointmentIds.has(appt.id);
                const mapsUrl = buildMapsUrl(appt.location_address || pat?.address);
                const waUrl = buildWhatsAppUrl(
                  pat?.phone,
                  `Ola ${pat?.full_name?.split(' ')[0] ?? ''}, estou a caminho para o atendimento de fisioterapia.`
                );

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
                      {mapsUrl ? (
                        <Button asChild size="sm" variant="outline">
                          <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                            <MapPin className="h-3.5 w-3.5 text-sky-600" />
                            Rota
                          </a>
                        </Button>
                      ) : null}
                      {waUrl ? (
                        <Button asChild size="sm" variant="outline">
                          <a href={waUrl} target="_blank" rel="noopener noreferrer">
                            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                            WhatsApp
                          </a>
                        </Button>
                      ) : null}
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

      {/* Secao 2: Pendentes de Evolucao */}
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

      {/* Modal Evolucao Rapida (com Snippets) */}
      <Modal open={Boolean(evolveTarget)} onOpenChange={(o) => !o && setEvolveTarget(null)}>
        <ModalContent
          title={`Evolucao Rapida — ${patientMap.get(evolveTarget?.patient_id ?? '')?.full_name ?? ''}`}
          description="Use os atalhos abaixo para preencher rapidamente em atendimentos Home Care."
          maxWidthClass="max-w-2xl"
        >
          <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 p-2.5">
            <span className="flex items-center gap-1 text-xs font-semibold text-slate-600 mr-1">
              <Sparkles className="h-3.5 w-3.5 text-sky-600" />
              Inserir rapido:
            </span>
            {EVOLUTION_SNIPPETS.map((sn) => (
              <button
                key={sn.label}
                type="button"
                onClick={() => appendSnippet(evoForm, sn.field, sn.text)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
              >
                + {sn.label}
              </button>
            ))}
          </div>

          <form onSubmit={evoForm.handleSubmit((v) => evoMutation.mutate(v))} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Queixas Relatadas *</Label>
                <Textarea rows={2} {...evoForm.register('reported_complaints')} />
              </div>
              <div className="space-y-1">
                <Label>Condicao Observada *</Label>
                <Textarea rows={2} {...evoForm.register('observed_condition')} />
              </div>
              <div className="space-y-1">
                <Label>Procedimentos Realizados *</Label>
                <Textarea rows={2} {...evoForm.register('procedures_performed')} />
              </div>
              <div className="space-y-1">
                <Label>Exercicios Aplicados *</Label>
                <Textarea rows={2} {...evoForm.register('exercises_applied')} />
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

      {/* Modal Atendimento Avulso (Pacientes Recorrentes sem Agendamento) */}
      <Modal open={walkInOpen} onOpenChange={setWalkInOpen}>
        <ModalContent
          title="Atendimento Avulso (Sem Agendamento)"
          description="Ideal para pacientes mensalistas, de pacote ou ILPIs atendidos sem horario fixo previo."
          maxWidthClass="max-w-3xl"
        >
          <div className="mb-3 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Paciente *</Label>
              <NativeSelect
                value={walkInPatientId}
                onChange={(e) => {
                  const id = e.target.value;
                  setWalkInPatientId(id);
                  const pat = patientMap.get(id);
                  if (pat) setWalkInChargeAmount(String(pat.agreed_value));
                  setWalkInPackageId('');
                }}
              >
                <option value="">Selecione...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Regra Financeira desta Sessao</Label>
              <NativeSelect
                value={walkInBillingMode}
                onChange={(e) => setWalkInBillingMode(e.target.value as WalkInBillingMode)}
              >
                <option value="none">Mensalista / Sem cobranca extra</option>
                <option value="charge">Gerar titulo a receber avulso</option>
                <option value="package">Abater 1 sessao de pacote ativo</option>
              </NativeSelect>
            </div>
            {walkInBillingMode === 'charge' ? (
              <div className="space-y-1">
                <Label>Valor a Faturar (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={walkInChargeAmount}
                  onChange={(e) => setWalkInChargeAmount(e.target.value)}
                />
              </div>
            ) : walkInBillingMode === 'package' ? (
              <div className="space-y-1">
                <Label>Pacote Ativo</Label>
                <NativeSelect value={walkInPackageId} onChange={(e) => setWalkInPackageId(e.target.value)}>
                  <option value="">Selecione o pacote...</option>
                  {activePackagesForWalkIn.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.title} ({getPackageRemainingSessions(pkg)}/{pkg.total_sessions} rest.)
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ) : (
              <div className="flex items-end pb-2 text-xs text-slate-500">
                Registra apenas a evolucao clinica no prontuario.
              </div>
            )}
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 p-2">
            <span className="text-xs font-semibold text-slate-600 mr-1">Inserir rapido:</span>
            {EVOLUTION_SNIPPETS.map((sn) => (
              <button
                key={sn.label}
                type="button"
                onClick={() => appendSnippet(walkInForm, sn.field, sn.text)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
              >
                + {sn.label}
              </button>
            ))}
          </div>

          <form onSubmit={walkInForm.handleSubmit((v) => walkInMutation.mutate(v))} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Data e Horario *</Label>
                <Input type="datetime-local" {...walkInForm.register('session_datetime')} />
              </div>
              <div className="space-y-1">
                <Label>Intercorrencias</Label>
                <Input {...walkInForm.register('intercurrences')} />
              </div>
              <div className="space-y-1">
                <Label>Queixas Relatadas *</Label>
                <Textarea rows={2} {...walkInForm.register('reported_complaints')} />
              </div>
              <div className="space-y-1">
                <Label>Condicao Observada *</Label>
                <Textarea rows={2} {...walkInForm.register('observed_condition')} />
              </div>
              <div className="space-y-1">
                <Label>Procedimentos Realizados *</Label>
                <Textarea rows={2} {...walkInForm.register('procedures_performed')} />
              </div>
              <div className="space-y-1">
                <Label>Exercicios Aplicados *</Label>
                <Textarea rows={2} {...walkInForm.register('exercises_applied')} />
              </div>
              <div className="space-y-1">
                <Label>Resposta ao Atendimento *</Label>
                <Input {...walkInForm.register('attendance_response')} />
              </div>
              <div className="space-y-1">
                <Label>Condutas *</Label>
                <Input {...walkInForm.register('conducts')} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setWalkInOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="secondary" disabled={walkInMutation.isPending}>
                {walkInMutation.isPending ? 'Registrando...' : 'Registrar Atendimento Avulso'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
