import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, startOfMonth, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/formatters';
import { MODALITY_LABELS } from '@/lib/labels';
import { listAppointments } from '@/modules/appointments/appointmentService';
import { useAuth } from '@/modules/auth/AuthContext';
import { isReassessmentOverdue } from '@/modules/clinical-records/clinicalDomain';
import {
  listClinicalRecords,
  listEvolutions,
  listMeasurements,
} from '@/modules/clinical-records/clinicalService';
import { calculateFinancialSummary } from '@/modules/financial/financialRules';
import { listExpenses, listFinancialTransactions } from '@/modules/financial/financialService';
import { listInstitutions } from '@/modules/institutions/institutionService';
import { listPatients } from '@/modules/patients/patientService';

const CHART_COLORS = ['#0284c7', '#059669', '#0ea5e9', '#10b981', '#6366f1'];

export function DashboardPage() {
  const { user } = useAuth();
  const profId = user?.id ?? '';

  const patientsQuery = useQuery({
    queryKey: ['patients', profId],
    queryFn: () => listPatients(profId),
    enabled: Boolean(profId),
  });

  const appointmentsQuery = useQuery({
    queryKey: ['appointments', profId],
    queryFn: () => listAppointments(profId),
    enabled: Boolean(profId),
  });

  const evolutionsQuery = useQuery({
    queryKey: ['evolutions', profId],
    queryFn: () => listEvolutions(profId),
    enabled: Boolean(profId),
  });

  const recordsQuery = useQuery({
    queryKey: ['clinical_records', profId],
    queryFn: () => listClinicalRecords(profId),
    enabled: Boolean(profId),
  });

  const measurementsQuery = useQuery({
    queryKey: ['measurements', profId],
    queryFn: () => listMeasurements(profId),
    enabled: Boolean(profId),
  });

  const institutionsQuery = useQuery({
    queryKey: ['institutions', profId],
    queryFn: () => listInstitutions(profId),
    enabled: Boolean(profId),
  });

  const transactionsQuery = useQuery({
    queryKey: ['financial_transactions', profId],
    queryFn: () => listFinancialTransactions(profId),
    enabled: Boolean(profId),
  });

  const expensesQuery = useQuery({
    queryKey: ['expenses', profId],
    queryFn: () => listExpenses(profId),
    enabled: Boolean(profId),
  });

  const isLoading =
    patientsQuery.isLoading ||
    appointmentsQuery.isLoading ||
    transactionsQuery.isLoading ||
    expensesQuery.isLoading;

  const firstError =
    patientsQuery.error || appointmentsQuery.error || transactionsQuery.error || expensesQuery.error;

  const patients = patientsQuery.data ?? [];
  const appointments = appointmentsQuery.data ?? [];
  const evolutions = evolutionsQuery.data ?? [];
  const records = recordsQuery.data ?? [];
  const measurements = measurementsQuery.data ?? [];
  const institutions = institutionsQuery.data ?? [];
  const transactions = transactionsQuery.data ?? [];
  const expenses = expensesQuery.data ?? [];

  const metrics = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);

    const activePatients = patients.filter((p) => p.status === 'active').length;
    const inactivePatients = patients.filter((p) => p.status === 'inactive').length;
    const monitoringPatients = patients.filter((p) => p.status === 'monitoring').length;

    const monthAppointments = appointments.filter((a) => new Date(a.scheduled_start) >= monthStart);
    const completedThisMonth = monthAppointments.filter((a) => a.status === 'completed').length;
    const scheduledCount = appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length;
    const cancelledThisMonth = monthAppointments.filter((a) => a.status === 'cancelled').length;

    const evolvedAppointmentIds = new Set(evolutions.map((e) => e.appointment_id).filter(Boolean));
    const pendingEvolutions = appointments.filter(
      (a) => a.status === 'completed' && !evolvedAppointmentIds.has(a.id)
    ).length;

    const monthTx = transactions.filter((t) => new Date(`${t.competence_date}T12:00:00`) >= monthStart);
    const monthExp = expenses.filter((e) => new Date(`${e.competence_date}T12:00:00`) >= monthStart);
    const monthFinancial = calculateFinancialSummary(monthTx, monthExp, now);

    const upcomingAppointments = appointments
      .filter((a) => (a.status === 'scheduled' || a.status === 'confirmed') && new Date(a.scheduled_start) >= now)
      .slice(0, 6);

    const pendingReassessments = records.filter((r) => isReassessmentOverdue(r, now));

    // Serie mensal dos ultimos 6 meses
    const monthlySeries = Array.from({ length: 6 }, (_, idx) => {
      const refMonth = subMonths(monthStart, 5 - idx);
      const key = format(refMonth, 'yyyy-MM');
      const label = format(refMonth, 'MMM/yy', { locale: ptBR });

      const monthAppts = appointments.filter((a) => a.scheduled_start.slice(0, 7) === key);
      const realized = monthAppts.filter((a) => a.status === 'completed').length;
      const cancelled = monthAppts.filter((a) => a.status === 'cancelled' || a.status === 'no_show').length;

      const revenue = transactions
        .filter((t) => t.status !== 'cancelled' && t.competence_date.slice(0, 7) === key)
        .reduce((acc, t) => acc + Number(t.billed_amount || 0), 0);

      const received = transactions
        .filter((t) => t.status !== 'cancelled' && t.competence_date.slice(0, 7) === key)
        .reduce((acc, t) => acc + Number(t.received_amount || 0), 0);

      const expTotal = expenses
        .filter((e) => e.status !== 'cancelled' && e.competence_date.slice(0, 7) === key)
        .reduce((acc, e) => acc + Number(e.amount || 0), 0);

      return { label, realized, cancelled, revenue, received, expenses: expTotal };
    });

    // Distribuicao por modalidade
    const modalityMap = new Map<string, number>();
    for (const p of patients) {
      const label = MODALITY_LABELS[p.modality];
      modalityMap.set(label, (modalityMap.get(label) ?? 0) + 1);
    }
    const modalityData = Array.from(modalityMap.entries()).map(([name, value]) => ({ name, value }));

    // Atendimentos por instituicao
    const instNameById = new Map(institutions.map((i) => [i.id, i.name]));
    const instCounts = new Map<string, number>();
    for (const a of appointments) {
      if (a.status !== 'completed') continue;
      const name = a.institution_id ? (instNameById.get(a.institution_id) ?? 'Instituicao') : 'Particular / Home Care';
      instCounts.set(name, (instCounts.get(name) ?? 0) + 1);
    }
    const institutionData = Array.from(instCounts.entries()).map(([name, atendimentos]) => ({ name, atendimentos }));

    // Evolucao clinica media (EVA / escalas numericas) por mes
    const painByMonth = new Map<string, { sum: number; count: number }>();
    for (const m of measurements) {
      if (m.category === 'pain' && m.numeric_value !== null) {
        const key = m.measured_at.slice(0, 7);
        const cur = painByMonth.get(key) ?? { sum: 0, count: 0 };
        painByMonth.set(key, { sum: cur.sum + Number(m.numeric_value), count: cur.count + 1 });
      }
    }
    const clinicalProgressData = Array.from(painByMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, v]) => ({
        month,
        mediaEva: Number((v.sum / v.count).toFixed(1)),
      }));

    return {
      activePatients,
      inactivePatients,
      monitoringPatients,
      completedThisMonth,
      scheduledCount,
      cancelledThisMonth,
      pendingEvolutions,
      monthFinancial,
      upcomingAppointments,
      pendingReassessments,
      monthlySeries,
      modalityData,
      institutionData,
      clinicalProgressData,
    };
  }, [patients, appointments, evolutions, records, measurements, institutions, transactions, expenses]);

  const patientNameById = useMemo(() => new Map(patients.map((p) => [p.id, p.full_name])), [patients]);

  if (isLoading) return <LoadingState label="Calculando indicadores reais do dashboard..." />;
  if (firstError) return <ErrorState error={firstError} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Clinico e Financeiro"
        subtitle="Indicadores calculados em tempo real a partir dos registros do banco de dados."
        actions={
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/pacientes">Novo Paciente</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/agenda">Agendar Atendimento</Link>
            </Button>
          </div>
        }
      />

      {/* KPIs Principais */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Pacientes</CardDescription>
              <Users className="h-4 w-4 text-sky-600" />
            </div>
            <CardTitle className="text-2xl">{metrics.activePatients} ativos</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {metrics.monitoringPatients} em acompanhamento | {metrics.inactivePatients} inativos
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Atendimentos (Mes)</CardDescription>
              <Activity className="h-4 w-4 text-emerald-600" />
            </div>
            <CardTitle className="text-2xl">{metrics.completedThisMonth} realizados</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {metrics.scheduledCount} agendados | {metrics.cancelledThisMonth} cancelados |{' '}
            <span className={metrics.pendingEvolutions > 0 ? 'font-semibold text-amber-700' : ''}>
              {metrics.pendingEvolutions} sem evolucao
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Faturamento e Caixa (Mes)</CardDescription>
              <DollarSign className="h-4 w-4 text-sky-600" />
            </div>
            <CardTitle className="text-2xl">{formatCurrency(metrics.monthFinancial.billedRevenue)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Recebido: {formatCurrency(metrics.monthFinancial.receivedRevenue)} | A receber:{' '}
            {formatCurrency(metrics.monthFinancial.receivableAmount)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Resultado Financeiro (Mes)</CardDescription>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <CardTitle
              className={`text-2xl ${
                metrics.monthFinancial.netCashResult >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {formatCurrency(metrics.monthFinancial.netCashResult)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Despesas no mes: {formatCurrency(metrics.monthFinancial.totalExpenses)}
          </CardContent>
        </Card>
      </div>

      {/* Alertas operacionais: Pendencias de evolucao e reavaliacoes */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-sky-600" />
                Proximos Atendimentos
              </CardTitle>
              <Link to="/agenda" className="text-xs font-medium text-sky-600 hover:underline">
                Ver agenda completa
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {metrics.upcomingAppointments.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum atendimento futuro agendado no momento.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {metrics.upcomingAppointments.map((appt) => (
                  <li key={appt.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-slate-900">
                        {patientNameById.get(appt.patient_id) ?? 'Paciente'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(appt.scheduled_start)} — {MODALITY_LABELS[appt.modality]}
                      </p>
                    </div>
                    <Badge variant={appt.status === 'confirmed' ? 'success' : 'default'}>
                      {appt.status === 'confirmed' ? 'Confirmado' : 'Agendado'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-amber-600" />
                Reavaliacoes Pendentes e Evolucoes
              </CardTitle>
              <Link to="/acompanhamento" className="text-xs font-medium text-sky-600 hover:underline">
                Acompanhamento
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {metrics.pendingEvolutions > 0 ? (
              <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span>{metrics.pendingEvolutions} atendimento(s) concluido(s) aguardando evolucao clinica.</span>
                </div>
                <Link to="/atendimentos" className="font-semibold underline">
                  Evoluir
                </Link>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Todas as sessoes concluidas possuem evolucao registrada.</span>
              </div>
            )}

            {metrics.pendingReassessments.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma reavaliacao vencida no momento.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {metrics.pendingReassessments.slice(0, 5).map((rec) => (
                  <li key={rec.id} className="flex items-center justify-between py-2 text-sm">
                    <Link
                      to={`/pacientes/${rec.patient_id}`}
                      className="font-medium text-sky-700 hover:underline"
                    >
                      {patientNameById.get(rec.patient_id) ?? rec.record_number}
                    </Link>
                    <Badge variant="warning">Venceu em {formatDate(rec.next_reassessment_date)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 6 Graficos Reais */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Evolucao Mensal dos Atendimentos</CardTitle>
            <CardDescription>Realizados vs. Cancelados/Faltas (ultimos 6 meses)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="realized" name="Realizados" fill="#0284c7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cancelled" name="Cancelados/Faltas" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Faturamento, Recebimentos e Despesas</CardTitle>
            <CardDescription>Comparativo financeiro mensal (R$)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metrics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(val) => formatCurrency(Number(val))} />
                <Legend />
                <Line type="monotone" dataKey="revenue" name="Faturado" stroke="#0284c7" strokeWidth={2} />
                <Line type="monotone" dataKey="received" name="Recebido" stroke="#059669" strokeWidth={2} />
                <Line type="monotone" dataKey="expenses" name="Despesas" stroke="#dc2626" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pacientes por Modalidade</CardTitle>
            <CardDescription>Home Care, ILPIs, Particular e Convenios</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {metrics.modalityData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Cadastre pacientes para visualizar a distribuicao por modalidade.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={metrics.modalityData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {metrics.modalityData.map((entry, idx) => (
                      <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Atendimentos por Instituicao & Evolucao da Dor (EVA)</CardTitle>
            <CardDescription>Distribuicao institucional e media de dor registrada</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 h-64">
            <div className="h-full">
              {metrics.institutionData.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">
                  Sem atendimentos concluidos vinculados ainda.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.institutionData} layout="vertical">
                    <XAxis type="number" fontSize={11} allowDecimals={false} />
                    <YAxis dataKey="name" type="category" width={90} fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="atendimentos" fill="#059669" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="h-full">
              {metrics.clinicalProgressData.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">
                  Registre medicoes de EVA para acompanhar a curva clinica.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={metrics.clinicalProgressData}>
                    <XAxis dataKey="month" fontSize={11} />
                    <YAxis domain={[0, 10]} fontSize={11} />
                    <Tooltip />
                    <Line type="monotone" dataKey="mediaEva" name="Media EVA" stroke="#0284c7" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
