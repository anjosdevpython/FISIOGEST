import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, FileDown, FileSpreadsheet, Link2, Plus, Unlink } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { getErrorMessage } from '@/lib/errors';
import { formatCurrency } from '@/lib/formatters';
import { BILLING_MODEL_LABELS } from '@/lib/labels';
import { listAppointments } from '@/modules/appointments/appointmentService';
import { useAuth } from '@/modules/auth/AuthContext';
import { createFinancialTransaction, listFinancialTransactions } from '@/modules/financial/financialService';
import { computeEffectiveSessionBilling } from '@/modules/institutions/billingRules';
import {
  createInstitution,
  institutionSchema,
  linkPatientToInstitution,
  listInstitutionPatients,
  listInstitutions,
  unlinkPatientFromInstitution,
  type InstitutionFormValues,
} from '@/modules/institutions/institutionService';
import { listPatients } from '@/modules/patients/patientService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';
import type { Institution } from '@/types/database';

export function InstitutionsPage() {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [linkTarget, setLinkTarget] = useState<Institution | null>(null);
  const [consolidateTarget, setConsolidateTarget] = useState<Institution | null>(null);
  const [consolidateMonth, setConsolidateMonth] = useState(new Date().toISOString().slice(0, 7));
  const [linkPatientId, setLinkPatientId] = useState('');
  const [linkCustomValue, setLinkCustomValue] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const institutionsQuery = useQuery({ queryKey: ['institutions', profId], queryFn: () => listInstitutions(profId), enabled: Boolean(profId) });
  const linksQuery = useQuery({ queryKey: ['institution_patients', profId], queryFn: () => listInstitutionPatients(profId), enabled: Boolean(profId) });
  const patientsQuery = useQuery({ queryKey: ['patients', profId], queryFn: () => listPatients(profId), enabled: Boolean(profId) });
  const appointmentsQuery = useQuery({ queryKey: ['appointments', profId], queryFn: () => listAppointments(profId), enabled: Boolean(profId) });
  const txQuery = useQuery({ queryKey: ['financial_transactions', profId], queryFn: () => listFinancialTransactions(profId), enabled: Boolean(profId) });

  const form = useForm<InstitutionFormValues>({
    resolver: zodResolver(institutionSchema),
    defaultValues: {
      name: '',
      cnpj: '',
      phone: '',
      contact_person: '',
      email: '',
      commercial_info: '',
      payment_terms: '',
      billing_model: 'per_session',
      billing_value: 120,
      billing_percentage: undefined,
      contract_notes: '',
      status: 'active',
      address: { street: '', number: '', city: '', state: '' },
    },
  });

  const createMutation = useMutation({
    mutationFn: (vals: InstitutionFormValues) => createInstitution(profId, vals),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['institutions', profId] });
      setCreateOpen(false);
      form.reset();
      setFormError(null);
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const linkMutation = useMutation({
    mutationFn: () => {
      if (!linkTarget || !linkPatientId) throw new Error('Selecione o paciente.');
      return linkPatientToInstitution({
        professionalId: profId,
        institutionId: linkTarget.id,
        patientId: linkPatientId,
        startDate: new Date().toISOString().slice(0, 10),
        customSessionValue: linkCustomValue ? Number(linkCustomValue) : null,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['institution_patients', profId] });
      setLinkPatientId('');
      setLinkCustomValue('');
      setLinkTarget(null);
      setFormError(null);
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const unlinkMutation = useMutation({
    mutationFn: (linkId: string) => unlinkPatientFromInstitution(profId, linkId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['institution_patients', profId] });
    },
  });

  const consolidateMutation = useMutation({
    mutationFn: async (inst: Institution) => {
      const txApptIds = new Set(transactions.map((t) => t.appointment_id).filter(Boolean));
      const pendingAppts = appointments.filter(
        (a) =>
          a.institution_id === inst.id &&
          a.status === 'completed' &&
          a.scheduled_start.startsWith(consolidateMonth) &&
          !txApptIds.has(a.id)
      );

      let totalAmount = 0;
      if (inst.billing_model === 'fixed_monthly') {
        totalAmount = Number(inst.billing_value || 0);
      } else {
        for (const appt of pendingAppts) {
          const lk = links.find((l) => l.institution_id === inst.id && l.patient_id === appt.patient_id && l.is_active);
          const { billedAmount } = computeEffectiveSessionBilling({
            baseSessionValue: Number(appt.expected_value || 0),
            institution: inst,
            link: lk ?? null,
          });
          totalAmount += billedAmount;
        }
      }

      if (totalAmount <= 0) {
        throw new Error('Nao ha atendimentos realizados sem faturamento ou valor configurado para este mes.');
      }

      return createFinancialTransaction(profId, {
        institution_id: inst.id,
        source_type: 'institution',
        description: `Fechamento Mensal ${consolidateMonth} - ${inst.name} (${pendingAppts.length} sessoes)`,
        competence_date: `${consolidateMonth}-01`,
        due_date: new Date().toISOString().slice(0, 10),
        expected_amount: Number(totalAmount.toFixed(2)),
        billed_amount: Number(totalAmount.toFixed(2)),
        status: 'pending',
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['financial_transactions', profId] });
      setConsolidateTarget(null);
      showToast('Faturamento consolidado da instituicao gerado em Contas a Receber.');
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const institutions = institutionsQuery.data ?? [];
  const links = linksQuery.data ?? [];
  const patients = patientsQuery.data ?? [];
  const appointments = appointmentsQuery.data ?? [];
  const transactions = txQuery.data ?? [];

  const patientMap = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);

  const handleExportInstitutionPdf = async (inst: Institution) => {
    const instLinks = links.filter((l) => l.institution_id === inst.id && l.is_active);
    const instAppts = appointments.filter((a) => a.institution_id === inst.id);
    const instTx = transactions.filter((t) => t.institution_id === inst.id);

    const [{ generateInstitutionReportPdf }, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);

    generateInstitutionReportPdf({
      institution: inst,
      linkedPatientsCount: instLinks.length,
      appointments: instAppts,
      transactions: instTx,
      ctx: { profile, logoDataUrl, signatureDataUrl },
    });
  };

  if (institutionsQuery.isLoading) return <LoadingState label="Carregando instituicoes e ILPIs..." />;
  if (institutionsQuery.error) return <ErrorState error={institutionsQuery.error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Instituicoes e Casas de Repouso (ILPIs)"
        subtitle="Gerencie contratos, modelos de cobranca, pacientes vinculados e faturamento por instituicao."
        actions={
          <Button
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nova Instituicao
          </Button>
        }
      />

      {institutions.length === 0 ? (
        <EmptyState
          title="Nenhuma instituicao cadastrada"
          description="Cadastre casas de repouso, ILPIs, clinicas parceiras ou convenios para vincular pacientes e controlar repasses."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Building2 className="h-4 w-4" />
              Cadastrar Instituicao
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {institutions.map((inst) => {
            const activeLinks = links.filter((l) => l.institution_id === inst.id && l.is_active);
            const instAppts = appointments.filter((a) => a.institution_id === inst.id);
            const completedCount = instAppts.filter((a) => a.status === 'completed').length;
            const pendingCount = instAppts.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length;
            const instTx = transactions.filter((t) => t.institution_id === inst.id && t.status !== 'cancelled');
            const billed = instTx.reduce((s, t) => s + Number(t.billed_amount || 0), 0);
            const received = instTx.reduce((s, t) => s + Number(t.received_amount || 0), 0);

            return (
              <Card key={inst.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>{inst.name}</CardTitle>
                      <CardDescription>
                        {BILLING_MODEL_LABELS[inst.billing_model]} —{' '}
                        {inst.billing_model === 'percentage'
                          ? `${inst.billing_percentage ?? 0}%`
                          : formatCurrency(inst.billing_value)}
                        {inst.cnpj ? ` | CNPJ: ${inst.cnpj}` : ''}
                      </CardDescription>
                    </div>
                    <Badge variant={inst.status === 'active' ? 'success' : 'neutral'}>
                      {inst.status === 'active' ? 'Ativa' : 'Inativa'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-4">
                    <div>
                      <p className="text-slate-500">Pacientes</p>
                      <p className="text-sm font-bold text-slate-900">{activeLinks.length}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Realizados / Pend.</p>
                      <p className="text-sm font-bold text-slate-900">
                        {completedCount} / {pendingCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Previsto/Faturado</p>
                      <p className="text-sm font-bold text-sky-700">{formatCurrency(billed)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Recebido</p>
                      <p className="text-sm font-bold text-emerald-700">{formatCurrency(received)}</p>
                    </div>
                  </div>

                  {activeLinks.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase text-slate-500">Pacientes Vinculados</p>
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {activeLinks.map((lk) => (
                          <div key={lk.id} className="flex items-center justify-between px-3 py-2 text-xs">
                            <span className="font-medium text-slate-800">
                              {patientMap.get(lk.patient_id)?.full_name ?? 'Paciente'}
                              {lk.custom_session_value !== null
                                ? ` (${formatCurrency(lk.custom_session_value)}/sessao)`
                                : ''}
                            </span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => unlinkMutation.mutate(lk.id)}
                              title="Desvincular paciente"
                            >
                              <Unlink className="h-3.5 w-3.5 text-slate-500" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setFormError(null);
                        setLinkTarget(inst);
                      }}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      Vincular Paciente
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void handleExportInstitutionPdf(inst)}>
                      <FileDown className="h-3.5 w-3.5" />
                      Relatorio PDF
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setFormError(null);
                        setConsolidateTarget(inst);
                      }}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Consolidar Mes
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Nova Instituicao */}
      <Modal open={createOpen} onOpenChange={setCreateOpen}>
        <ModalContent title="Cadastrar Instituicao / ILPI" maxWidthClass="max-w-2xl">
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}

          <form onSubmit={form.handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label>Nome da Instituicao *</Label>
                <Input {...form.register('name')} />
              </div>
              <div className="space-y-1">
                <Label>CNPJ</Label>
                <Input {...form.register('cnpj')} />
              </div>
              <div className="space-y-1">
                <Label>Responsavel / Contato</Label>
                <Input {...form.register('contact_person')} />
              </div>
              <div className="space-y-1">
                <Label>Telefone</Label>
                <Input {...form.register('phone')} />
              </div>
              <div className="space-y-1">
                <Label>E-mail</Label>
                <Input type="email" {...form.register('email')} />
              </div>
              <div className="space-y-1">
                <Label>Modelo de Cobranca</Label>
                <NativeSelect {...form.register('billing_model')}>
                  <option value="per_session">Por Sessao</option>
                  <option value="percentage">Porcentagem do Atendimento (%)</option>
                  <option value="package">Pacote</option>
                  <option value="fixed_monthly">Valor Fixo Mensal</option>
                  <option value="custom_agreement">Acordo Personalizado</option>
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Valor Base (R$)</Label>
                <Input type="number" step="0.01" {...form.register('billing_value', { valueAsNumber: true })} />
              </div>
              {form.watch('billing_model') === 'percentage' ? (
                <div className="space-y-1">
                  <Label>Percentual (%)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    max={100}
                    {...form.register('billing_percentage', {
                      setValueAs: (v: string) => (v === '' ? null : Number(v)),
                    })}
                  />
                </div>
              ) : null}
              <div className="space-y-1 sm:col-span-2">
                <Label>Condicoes de Pagamento / Acordos</Label>
                <Textarea rows={2} {...form.register('payment_terms')} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Salvando...' : 'Salvar Instituicao'}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* Modal Vincular Paciente */}
      <Modal open={Boolean(linkTarget)} onOpenChange={(o) => !o && setLinkTarget(null)}>
        <ModalContent title={`Vincular Paciente — ${linkTarget?.name ?? ''}`}>
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Paciente</Label>
              <NativeSelect value={linkPatientId} onChange={(e) => setLinkPatientId(e.target.value)}>
                <option value="">Selecione um paciente...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Valor Especifico por Sessao (opcional)</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="Deixe em branco para usar regra da instituicao"
                value={linkCustomValue}
                onChange={(e) => setLinkCustomValue(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setLinkTarget(null)}>
                Cancelar
              </Button>
              <Button onClick={() => linkMutation.mutate()} disabled={linkMutation.isPending}>
                {linkMutation.isPending ? 'Vinculando...' : 'Vincular'}
              </Button>
            </div>
          </div>
        </ModalContent>
      </Modal>

      {/* Modal Faturamento Consolidado Mensal ILPI */}
      <Modal open={Boolean(consolidateTarget)} onOpenChange={(o) => !o && setConsolidateTarget(null)}>
        <ModalContent
          title={`Consolidar Faturamento — ${consolidateTarget?.name ?? ''}`}
          description="Gera uma fatura unica em Contas a Receber somando sessoes concluidas ainda nao faturadas no mes."
        >
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          ) : null}
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Mes de Competencia</Label>
              <Input type="month" value={consolidateMonth} onChange={(e) => setConsolidateMonth(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConsolidateTarget(null)}>
                Cancelar
              </Button>
              <Button
                variant="secondary"
                disabled={consolidateMutation.isPending || !consolidateTarget}
                onClick={() => consolidateTarget && consolidateMutation.mutate(consolidateTarget)}
              >
                {consolidateMutation.isPending ? 'Consolidando...' : 'Gerar Fatura Consolidada'}
              </Button>
            </div>
          </div>
        </ModalContent>
      </Modal>
    </div>
  );
}
