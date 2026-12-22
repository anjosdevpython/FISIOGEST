import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Calendar as CalendarIcon, CheckCircle2, ChevronLeft, ChevronRight, Plus, RefreshCw, XCircle } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/errors';
import { formatAddress, formatCurrency, formatDateTime, formatTime } from '@/lib/formatters';
import { APPOINTMENT_STATUS_LABELS, MODALITY_LABELS } from '@/lib/labels';
import {
  appointmentFormSchema,
  completeAppointmentAtomically,
  createAppointment,
  listAppointments,
  rescheduleAppointment,
  updateAppointmentStatus,
  type AppointmentFormValues,
} from '@/modules/appointments/appointmentService';
import { useAuth } from '@/modules/auth/AuthContext';
import { listInstitutions } from '@/modules/institutions/institutionService';
import { listPatients } from '@/modules/patients/patientService';
import type { Appointment, AppointmentStatus } from '@/types/database';

type CalendarViewMode = 'day' | 'week' | 'month';

const STATUS_BADGE: Record<AppointmentStatus, 'default' | 'success' | 'warning' | 'danger' | 'neutral'> = {
  scheduled: 'default',
  confirmed: 'default',
  completed: 'success',
  cancelled: 'danger',
  no_show: 'warning',
  rescheduled: 'neutral',
};

export function AgendaPage() {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [cursorDate, setCursorDate] = useState<Date>(new Date());
  const [patientFilter, setPatientFilter] = useState('all');
  const [instFilter, setInstFilter] = useState('all');
  const [modalityFilter, setModalityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [rescheduleStart, setRescheduleStart] = useState('');
  const [rescheduleDuration, setRescheduleDuration] = useState('50');
  const [formError, setFormError] = useState<string | null>(null);

  const appointmentsQuery = useQuery({
    queryKey: ['appointments', profId],
    queryFn: () => listAppointments(profId),
    enabled: Boolean(profId),
  });
  const patientsQuery = useQuery({
    queryKey: ['patients', profId],
    queryFn: () => listPatients(profId),
    enabled: Boolean(profId),
  });
  const institutionsQuery = useQuery({
    queryKey: ['institutions', profId],
    queryFn: () => listInstitutions(profId),
    enabled: Boolean(profId),
  });

  const patients = patientsQuery.data ?? [];
  const institutions = institutionsQuery.data ?? [];
  const appointments = appointmentsQuery.data ?? [];

  const patientMap = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
  const institutionMap = useMemo(() => new Map(institutions.map((i) => [i.id, i])), [institutions]);

  const form = useForm<AppointmentFormValues>({
    resolver: zodResolver(appointmentFormSchema),
    defaultValues: {
      patient_id: '',
      institution_id: '',
      scheduled_start: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
      duration_minutes: Number(profile?.preferences?.default_duration_minutes ?? 50),
      modality: 'home_care',
      location_address: '',
      expected_value: Number(profile?.preferences?.default_session_value ?? 150),
      notes: '',
    },
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['appointments', profId] });
    void queryClient.invalidateQueries({ queryKey: ['financial_transactions', profId] });
  };

  const createMutation = useMutation({
    mutationFn: (vals: AppointmentFormValues) => createAppointment(profId, vals, appointments),
    onSuccess: () => {
      invalidateAll();
      setCreateOpen(false);
      setFormError(null);
      form.reset();
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; status: AppointmentStatus; reason?: string }) =>
      updateAppointmentStatus({
        professionalId: profId,
        appointmentId: params.id,
        status: params.status,
        cancellationReason: params.reason,
      }),
    onSuccess: invalidateAll,
  });

  const completeMutation = useMutation({
    mutationFn: (appt: Appointment) =>
      completeAppointmentAtomically({
        appointmentId: appt.id,
        createFinancial: true,
        billedAmount: appt.expected_value,
      }),
    onSuccess: invalidateAll,
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const rescheduleMutation = useMutation({
    mutationFn: () => {
      if (!rescheduleTarget) throw new Error('Agendamento nao selecionado.');
      return rescheduleAppointment({
        professionalId: profId,
        originalAppointment: rescheduleTarget,
        newStartIso: rescheduleStart,
        durationMinutes: Number(rescheduleDuration || 50),
        existingAppointments: appointments,
      });
    },
    onSuccess: () => {
      invalidateAll();
      setRescheduleTarget(null);
      setFormError(null);
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (patientFilter !== 'all' && a.patient_id !== patientFilter) return false;
      if (instFilter !== 'all' && a.institution_id !== instFilter) return false;
      if (modalityFilter !== 'all' && a.modality !== modalityFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      return true;
    });
  }, [appointments, patientFilter, instFilter, modalityFilter, statusFilter]);

  const visibleAppointments = useMemo(() => {
    if (viewMode === 'day') {
      return filteredAppointments.filter((a) => isSameDay(new Date(a.scheduled_start), cursorDate));
    }
    if (viewMode === 'week') {
      const start = startOfWeek(cursorDate, { weekStartsOn: 1 });
      const end = endOfWeek(cursorDate, { weekStartsOn: 1 });
      return filteredAppointments.filter((a) => {
        const dt = new Date(a.scheduled_start);
        return dt >= start && dt <= end;
      });
    }
    return filteredAppointments.filter((a) => isSameMonth(new Date(a.scheduled_start), cursorDate));
  }, [filteredAppointments, viewMode, cursorDate]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
    const days: Date[] = [];
    let cur = start;
    while (cur <= end) {
      days.push(cur);
      cur = addDays(cur, 1);
    }
    return days;
  }, [cursorDate]);

  const handlePatientSelect = (patientId: string) => {
    form.setValue('patient_id', patientId);
    const pat = patientMap.get(patientId);
    if (pat) {
      form.setValue('modality', pat.modality);
      form.setValue('expected_value', pat.agreed_value);
      form.setValue('location_address', formatAddress(pat.address));
    }
  };

  const navigateCursor = (dir: -1 | 1) => {
    if (viewMode === 'day') setCursorDate((d) => addDays(d, dir));
    else if (viewMode === 'week') setCursorDate((d) => addDays(d, dir * 7));
    else setCursorDate((d) => (dir === 1 ? addMonths(d, 1) : subMonths(d, 1)));
  };

  if (appointmentsQuery.isLoading || patientsQuery.isLoading) return <LoadingState label="Carregando agenda..." />;
  if (appointmentsQuery.error) return <ErrorState error={appointmentsQuery.error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agenda de Atendimentos"
        subtitle="Calendario diario, semanal e mensal com prevencao de conflitos de horarios."
        actions={
          <Button
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Novo Agendamento
          </Button>
        }
      />

      {/* Controles de visao e filtros */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => navigateCursor(-1)} aria-label="Periodo anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCursorDate(new Date())}>
              Hoje
            </Button>
            <Button variant="outline" size="icon" onClick={() => navigateCursor(1)} aria-label="Proximo periodo">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span className="ml-2 text-sm font-semibold capitalize text-slate-900">
              {viewMode === 'month'
                ? format(cursorDate, 'MMMM yyyy', { locale: ptBR })
                : viewMode === 'week'
                  ? `Semana de ${format(startOfWeek(cursorDate, { weekStartsOn: 1 }), 'dd/MM')}`
                  : format(cursorDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
            </span>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {(['day', 'week', 'month'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                  viewMode === m ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                {m === 'day' ? 'Diario' : m === 'week' ? 'Semanal' : 'Mensal'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-4">
          <NativeSelect value={patientFilter} onChange={(e) => setPatientFilter(e.target.value)}>
            <option value="all">Todos os pacientes</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={instFilter} onChange={(e) => setInstFilter(e.target.value)}>
            <option value="all">Todas as instituicoes</option>
            {institutions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value)}>
            <option value="all">Todas as modalidades</option>
            {Object.entries(MODALITY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">Todos os status</option>
            {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      {formError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{formError}</div>
      ) : null}

      {/* Grade Mensal ou Lista Diaria/Semanal */}
      {viewMode === 'month' ? (
        <Card>
          <CardContent className="p-3">
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 pb-2">
              {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthDays.map((day) => {
                const dayAppts = visibleAppointments.filter((a) => isSameDay(new Date(a.scheduled_start), day));
                const inMonth = isSameMonth(day, cursorDate);
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => {
                      setCursorDate(day);
                      setViewMode('day');
                    }}
                    className={`min-h-[82px] rounded-lg border p-1.5 text-left transition-colors cursor-pointer ${
                      inMonth ? 'bg-white hover:bg-sky-50/40' : 'bg-slate-50 text-slate-400'
                    }`}
                  >
                    <div className="text-xs font-semibold">{format(day, 'd')}</div>
                    <div className="mt-1 space-y-1">
                      {dayAppts.slice(0, 3).map((a) => (
                        <div
                          key={a.id}
                          className="truncate rounded bg-sky-100 px-1 py-0.5 text-[10px] font-medium text-sky-800"
                        >
                          {formatTime(a.scheduled_start)} {patientMap.get(a.patient_id)?.full_name?.split(' ')[0]}
                        </div>
                      ))}
                      {dayAppts.length > 3 ? (
                        <div className="text-[10px] text-slate-500">+{dayAppts.length - 3} mais</div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : visibleAppointments.length === 0 ? (
        <EmptyState
          title="Sem agendamentos neste periodo"
          description="Clique em Novo Agendamento para reservar um horario."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <CalendarIcon className="h-4 w-4" />
              Agendar Atendimento
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleAppointments.map((appt) => {
            const patient = patientMap.get(appt.patient_id);
            const institution = appt.institution_id ? institutionMap.get(appt.institution_id) : null;
            const isActionable = appt.status === 'scheduled' || appt.status === 'confirmed';

            return (
              <Card key={appt.id}>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {formatDateTime(appt.scheduled_start)} ({appt.duration_minutes} min)
                      </span>
                      <Badge variant={STATUS_BADGE[appt.status]}>{APPOINTMENT_STATUS_LABELS[appt.status]}</Badge>
                    </div>
                    <p className="text-sm font-medium text-sky-700">
                      {patient?.full_name ?? 'Paciente'} — {MODALITY_LABELS[appt.modality]}
                      {institution ? ` (${institution.name})` : ''}
                    </p>
                    <p className="text-xs text-slate-500">
                      Local: {appt.location_address || '-'} | Valor previsto: {formatCurrency(appt.expected_value)}
                    </p>
                  </div>

                  {isActionable ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={completeMutation.isPending}
                        onClick={() => completeMutation.mutate(appt)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Realizado
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setFormError(null);
                          setRescheduleTarget(appt);
                          setRescheduleStart(format(new Date(appt.scheduled_start), "yyyy-MM-dd'T'HH:mm"));
                          setRescheduleDuration(String(appt.duration_minutes));
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reagendar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => statusMutation.mutate({ id: appt.id, status: 'no_show', reason: 'Falta' })}
                      >
                        Falta
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          statusMutation.mutate({ id: appt.id, status: 'cancelled', reason: 'Cancelado' })
                        }
                      >
                        <XCircle className="h-3.5 w-3.5 text-red-600" />
                        Cancelar
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Novo Agendamento */}
      <Modal open={createOpen} onOpenChange={setCreateOpen}>
        <ModalContent
          title="Agendar Atendimento"
          description="O sistema verifica automaticamente conflitos de horario para evitar sobreposicao."
        >
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}

          <form onSubmit={form.handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label>Paciente *</Label>
                <NativeSelect
                  value={form.watch('patient_id')}
                  onChange={(e) => handlePatientSelect(e.target.value)}
                >
                  <option value="">Selecione um paciente...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Data e Horario *</Label>
                <Input type="datetime-local" {...form.register('scheduled_start')} />
              </div>
              <div className="space-y-1">
                <Label>Duracao (min)</Label>
                <Input type="number" {...form.register('duration_minutes', { valueAsNumber: true })} />
              </div>
              <div className="space-y-1">
                <Label>Modalidade</Label>
                <NativeSelect {...form.register('modality')}>
                  {Object.entries(MODALITY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Instituicao (opcional)</Label>
                <NativeSelect {...form.register('institution_id')}>
                  <option value="">Nenhuma (Particular/Home Care)</option>
                  {institutions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Valor Previsto (R$)</Label>
                <Input type="number" step="0.01" {...form.register('expected_value', { valueAsNumber: true })} />
              </div>
              <div className="space-y-1">
                <Label>Endereco / Local</Label>
                <Input {...form.register('location_address')} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Observacoes</Label>
                <Textarea rows={2} {...form.register('notes')} />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Agendando...' : 'Confirmar Agendamento'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* Modal Reagendar */}
      <Modal open={Boolean(rescheduleTarget)} onOpenChange={(open) => !open && setRescheduleTarget(null)}>
        <ModalContent title="Reagendar Atendimento" description="O horario anterior sera liberado automaticamente.">
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nova Data e Horario</Label>
              <Input
                type="datetime-local"
                value={rescheduleStart}
                onChange={(e) => setRescheduleStart(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Duracao (minutos)</Label>
              <Input
                type="number"
                value={rescheduleDuration}
                onChange={(e) => setRescheduleDuration(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setRescheduleTarget(null)}>
                Cancelar
              </Button>
              <Button onClick={() => rescheduleMutation.mutate()} disabled={rescheduleMutation.isPending}>
                {rescheduleMutation.isPending ? 'Salvando...' : 'Confirmar Reagendamento'}
              </Button>
            </div>
          </div>
        </ModalContent>
      </Modal>
    </div>
  );
}
