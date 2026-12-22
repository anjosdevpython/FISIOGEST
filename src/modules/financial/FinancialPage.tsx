import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, DollarSign, Download, FileDown, Plus, Receipt, TrendingDown, TrendingUp } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/FeedbackStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal, ModalContent } from '@/components/ui/dialog';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { DataTableWrapper, TableBody, TableCell, TableHead, TableHeaderCell } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { exportRowsToCsv } from '@/lib/csv/csvExport';
import { getErrorMessage } from '@/lib/errors';
import { formatCurrency, formatDate } from '@/lib/formatters';
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_STATUS_LABELS,
  FINANCIAL_SOURCE_LABELS,
  FINANCIAL_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from '@/lib/labels';
import { useAuth } from '@/modules/auth/AuthContext';
import { calculateFinancialSummary } from '@/modules/financial/financialRules';
import {
  createExpense,
  createFinancialTransaction,
  expenseSchema,
  listExpenses,
  listFinancialTransactions,
  listPaymentRecords,
  markExpenseAsPaid,
  paymentRecordSchema,
  registerPaymentRecord,
  transactionSchema,
  type ExpenseFormValues,
  type PaymentRecordFormValues,
  type TransactionFormValues,
} from '@/modules/financial/financialService';
import { listInstitutions } from '@/modules/institutions/institutionService';
import { listPatients } from '@/modules/patients/patientService';
import { getAssetDataUrl } from '@/modules/settings/settingsService';
import type { FinancialTransaction } from '@/types/database';

export function FinancialPage() {
  const { user, profile } = useAuth();
  const profId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<FinancialTransaction | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const txQuery = useQuery({ queryKey: ['financial_transactions', profId], queryFn: () => listFinancialTransactions(profId), enabled: Boolean(profId) });
  const expQuery = useQuery({ queryKey: ['expenses', profId], queryFn: () => listExpenses(profId), enabled: Boolean(profId) });
  const patientsQuery = useQuery({ queryKey: ['patients', profId], queryFn: () => listPatients(profId), enabled: Boolean(profId) });
  const institutionsQuery = useQuery({ queryKey: ['institutions', profId], queryFn: () => listInstitutions(profId), enabled: Boolean(profId) });

  const txForm = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      source_type: 'private_attendance',
      description: '',
      competence_date: new Date().toISOString().slice(0, 10),
      due_date: new Date().toISOString().slice(0, 10),
      expected_amount: 150,
      billed_amount: 150,
      status: 'pending',
    },
  });

  const payForm = useForm<PaymentRecordFormValues>({
    resolver: zodResolver(paymentRecordSchema),
    defaultValues: {
      payment_date: new Date().toISOString().slice(0, 10),
      amount: 0,
      payment_method: 'pix',
      reference_code: '',
      notes: '',
    },
  });

  const expForm = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      category: 'fuel',
      description: '',
      competence_date: new Date().toISOString().slice(0, 10),
      due_date: new Date().toISOString().slice(0, 10),
      amount: 50,
      status: 'pending',
    },
  });

  const invalidateFin = () => {
    void queryClient.invalidateQueries({ queryKey: ['financial_transactions', profId] });
    void queryClient.invalidateQueries({ queryKey: ['expenses', profId] });
  };

  const createTxMutation = useMutation({
    mutationFn: (v: TransactionFormValues) => createFinancialTransaction(profId, v),
    onSuccess: () => {
      invalidateFin();
      setTxModalOpen(false);
      txForm.reset();
      setFormError(null);
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const payMutation = useMutation({
    mutationFn: (v: PaymentRecordFormValues) => {
      if (!payTarget) throw new Error('Lancamento nao selecionado.');
      return registerPaymentRecord({ professionalId: profId, transaction: payTarget, values: v });
    },
    onSuccess: () => {
      invalidateFin();
      setPayTarget(null);
      payForm.reset();
      setFormError(null);
      showToast('Recebimento registrado com sucesso.');
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const createExpMutation = useMutation({
    mutationFn: (v: ExpenseFormValues) => createExpense(profId, v),
    onSuccess: () => {
      invalidateFin();
      setExpModalOpen(false);
      expForm.reset();
      setFormError(null);
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const markExpPaidMutation = useMutation({
    mutationFn: (id: string) => markExpenseAsPaid(profId, id),
    onSuccess: invalidateFin,
  });

  const filteredTx = useMemo(() => {
    const list = txQuery.data ?? [];
    if (!monthFilter) return list;
    return list.filter((t) => t.competence_date.startsWith(monthFilter) || t.due_date.startsWith(monthFilter));
  }, [txQuery.data, monthFilter]);

  const filteredExp = useMemo(() => {
    const list = expQuery.data ?? [];
    if (!monthFilter) return list;
    return list.filter((e) => e.competence_date.startsWith(monthFilter) || e.due_date.startsWith(monthFilter));
  }, [expQuery.data, monthFilter]);

  const summary = useMemo(() => calculateFinancialSummary(filteredTx, filteredExp), [filteredTx, filteredExp]);

  const openPaymentModal = (tx: FinancialTransaction) => {
    const openBalance = Number((Number(tx.billed_amount) - Number(tx.received_amount)).toFixed(2));
    setFormError(null);
    payForm.reset({
      payment_date: new Date().toISOString().slice(0, 10),
      amount: openBalance,
      payment_method: 'pix',
      reference_code: '',
      notes: '',
    });
    setPayTarget(tx);
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `financeiro-${monthFilter || 'geral'}.csv`,
      ['Tipo', 'Vencimento', 'Descricao', 'Origem/Categoria', 'Faturado/Valor', 'Recebido', 'Status'],
      [
        ...filteredTx.map((t) => [
          'Receita',
          t.due_date,
          t.description,
          FINANCIAL_SOURCE_LABELS[t.source_type],
          t.billed_amount,
          t.received_amount,
          FINANCIAL_STATUS_LABELS[t.status],
        ]),
        ...filteredExp.map((e) => [
          'Despesa',
          e.due_date,
          e.description,
          EXPENSE_CATEGORY_LABELS[e.category],
          e.amount,
          e.status === 'paid' ? e.amount : 0,
          EXPENSE_STATUS_LABELS[e.status],
        ]),
      ]
    );
  };

  const handleExportPdf = async () => {
    const [{ generateFinancialReportPdf }, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    generateFinancialReportPdf({
      periodLabel: monthFilter || 'Todos os periodos',
      transactions: filteredTx,
      expenses: filteredExp,
      ctx: { profile, logoDataUrl, signatureDataUrl },
    });
  };

  const handleReceiptPdf = async (tx: FinancialTransaction) => {
    const [{ generatePaymentReceiptPdf }, payments, logoDataUrl, signatureDataUrl] = await Promise.all([
      import('@/lib/pdf/pdfGenerator'),
      listPaymentRecords(profId, tx.id),
      getAssetDataUrl('professional-assets', profile?.logo_path ?? null),
      getAssetDataUrl('professional-assets', profile?.signature_path ?? null),
    ]);
    const patName = tx.patient_id ? patientsQuery.data?.find((p) => p.id === tx.patient_id)?.full_name : undefined;
    const instName = tx.institution_id ? institutionsQuery.data?.find((i) => i.id === tx.institution_id)?.name : undefined;
    generatePaymentReceiptPdf({
      transaction: tx,
      payments,
      payerName: patName || instName || 'Cliente / Pagador',
      ctx: { profile, logoDataUrl, signatureDataUrl },
    });
    showToast('Recibo PDF gerado.');
  };

  if (txQuery.isLoading || expQuery.isLoading) return <LoadingState label="Carregando modulo financeiro..." />;
  if (txQuery.error || expQuery.error) return <ErrorState error={txQuery.error || expQuery.error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestao Financeira"
        subtitle="Controle de contas a receber, recebimentos parciais, inadimplencia, despesas e fechamento mensal."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-40 bg-white"
              aria-label="Filtrar competencia"
            />
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleExportPdf()}>
              <FileDown className="h-4 w-4" />
              PDF
            </Button>
            <Button size="sm" onClick={() => setTxModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Receita
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setExpModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Despesa
            </Button>
          </div>
        }
      />

      {/* Indicadores Financeiros Distintos */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Faturamento Realizado / Previsto</CardDescription>
            <CardTitle className="text-xl text-sky-700">{formatCurrency(summary.billedRevenue)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Previsto total: {formatCurrency(summary.predictedRevenue)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Efetivamente Recebido</CardDescription>
            <CardTitle className="flex items-center gap-1.5 text-xl text-emerald-700">
              <TrendingUp className="h-4 w-4" />
              {formatCurrency(summary.receivedRevenue)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            A receber: {formatCurrency(summary.receivableAmount)} | Vencido: {formatCurrency(summary.overdueAmount)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Despesas (Pagas / Pendentes)</CardDescription>
            <CardTitle className="flex items-center gap-1.5 text-xl text-red-600">
              <TrendingDown className="h-4 w-4" />
              {formatCurrency(summary.totalExpenses)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Pagas: {formatCurrency(summary.paidExpenses)} | Pendentes: {formatCurrency(summary.pendingExpenses)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Resultado Caixa (Recebido - Pago)</CardDescription>
            <CardTitle className={`text-xl ${summary.netCashResult >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatCurrency(summary.netCashResult)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Resultado competencia: {formatCurrency(summary.accrualResult)}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="receivables">
        <TabsList>
          <TabsTrigger value="receivables">Receitas e Contas a Receber ({filteredTx.length})</TabsTrigger>
          <TabsTrigger value="expenses">Despesas ({filteredExp.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="receivables">
          {filteredTx.length === 0 ? (
            <EmptyState
              title="Nenhuma receita neste periodo"
              description="Atendimentos concluidos geram titulos a receber automaticamente ou lance manualmente."
            />
          ) : (
            <DataTableWrapper>
              <TableHead>
                <tr>
                  <TableHeaderCell>Vencimento</TableHeaderCell>
                  <TableHeaderCell>Descricao</TableHeaderCell>
                  <TableHeaderCell>Origem</TableHeaderCell>
                  <TableHeaderCell>Faturado</TableHeaderCell>
                  <TableHeaderCell>Recebido</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Recebimento</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {filteredTx.map((tx) => {
                  const open = Number((Number(tx.billed_amount) - Number(tx.received_amount)).toFixed(2));
                  return (
                    <tr key={tx.id}>
                      <TableCell>{formatDate(tx.due_date)}</TableCell>
                      <TableCell className="font-medium text-slate-900">{tx.description}</TableCell>
                      <TableCell>{FINANCIAL_SOURCE_LABELS[tx.source_type]}</TableCell>
                      <TableCell>{formatCurrency(tx.billed_amount)}</TableCell>
                      <TableCell className="font-semibold text-emerald-700">
                        {formatCurrency(tx.received_amount)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            tx.status === 'paid'
                              ? 'success'
                              : tx.status === 'overdue'
                                ? 'danger'
                                : tx.status === 'partially_paid'
                                  ? 'default'
                                  : 'warning'
                          }
                        >
                          {FINANCIAL_STATUS_LABELS[tx.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1.5">
                          {Number(tx.received_amount) > 0 ? (
                            <Button size="sm" variant="outline" onClick={() => void handleReceiptPdf(tx)}>
                              <Receipt className="h-3.5 w-3.5" />
                              Recibo PDF
                            </Button>
                          ) : null}
                          {open > 0 && tx.status !== 'cancelled' ? (
                            <Button size="sm" variant="secondary" onClick={() => openPaymentModal(tx)}>
                              <DollarSign className="h-3.5 w-3.5" />
                              Receber
                            </Button>
                          ) : (
                            <span className="self-center text-xs text-slate-400">Quitado</span>
                          )}
                        </div>
                      </TableCell>
                    </tr>
                  );
                })}
              </TableBody>
            </DataTableWrapper>
          )}
        </TabsContent>

        <TabsContent value="expenses">
          {filteredExp.length === 0 ? (
            <EmptyState
              title="Nenhuma despesa registrada neste periodo"
              description="Controle combustivel, transporte, materiais, equipamentos, cursos e impostos."
            />
          ) : (
            <DataTableWrapper>
              <TableHead>
                <tr>
                  <TableHeaderCell>Vencimento</TableHeaderCell>
                  <TableHeaderCell>Categoria</TableHeaderCell>
                  <TableHeaderCell>Descricao</TableHeaderCell>
                  <TableHeaderCell>Valor</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Acao</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {filteredExp.map((exp) => (
                  <tr key={exp.id}>
                    <TableCell>{formatDate(exp.due_date)}</TableCell>
                    <TableCell>{EXPENSE_CATEGORY_LABELS[exp.category]}</TableCell>
                    <TableCell className="font-medium text-slate-900">{exp.description}</TableCell>
                    <TableCell className="font-semibold text-red-600">{formatCurrency(exp.amount)}</TableCell>
                    <TableCell>
                      <Badge variant={exp.status === 'paid' ? 'success' : 'warning'}>
                        {EXPENSE_STATUS_LABELS[exp.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {exp.status !== 'paid' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => markExpPaidMutation.mutate(exp.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Marcar Paga
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">Pago em {formatDate(exp.paid_date)}</span>
                      )}
                    </TableCell>
                  </tr>
                ))}
              </TableBody>
            </DataTableWrapper>
          )}
        </TabsContent>
      </Tabs>

      {/* Modal Nova Receita */}
      <Modal open={txModalOpen} onOpenChange={setTxModalOpen}>
        <ModalContent title="Lancar Nova Receita">
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{formError}</div>
          ) : null}
          <form onSubmit={txForm.handleSubmit((v) => createTxMutation.mutate(v))} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Origem</Label>
                <NativeSelect {...txForm.register('source_type')}>
                  {Object.entries(FINANCIAL_SOURCE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Status Inicial</Label>
                <NativeSelect {...txForm.register('status')}>
                  <option value="pending">A Receber (Faturado)</option>
                  <option value="predicted">Previsto</option>
                </NativeSelect>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Descricao *</Label>
                <Input placeholder="Ex: Pacote 10 sessoes domiciliares" {...txForm.register('description')} />
              </div>
              <div className="space-y-1">
                <Label>Paciente (opcional)</Label>
                <NativeSelect {...txForm.register('patient_id')}>
                  <option value="">Nenhum</option>
                  {(patientsQuery.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Instituicao (opcional)</Label>
                <NativeSelect {...txForm.register('institution_id')}>
                  <option value="">Nenhuma</option>
                  {(institutionsQuery.data ?? []).map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Valor Faturado (R$) *</Label>
                <Input type="number" step="0.01" {...txForm.register('billed_amount', { valueAsNumber: true })} />
              </div>
              <div className="space-y-1">
                <Label>Data de Vencimento *</Label>
                <Input type="date" {...txForm.register('due_date')} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setTxModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createTxMutation.isPending}>
                Salvar Receita
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* Modal Recebimento Parcial/Total */}
      <Modal open={Boolean(payTarget)} onOpenChange={(o) => !o && setPayTarget(null)}>
        <ModalContent
          title="Registrar Recebimento"
          description={`Saldo em aberto: ${formatCurrency(
            payTarget ? Number(payTarget.billed_amount) - Number(payTarget.received_amount) : 0
          )}`}
        >
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{formError}</div>
          ) : null}
          <form onSubmit={payForm.handleSubmit((v) => payMutation.mutate(v))} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Valor Recebido (R$) *</Label>
                <Input type="number" step="0.01" {...payForm.register('amount', { valueAsNumber: true })} />
              </div>
              <div className="space-y-1">
                <Label>Data do Recebimento *</Label>
                <Input type="date" {...payForm.register('payment_date')} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Forma de Pagamento</Label>
                <NativeSelect {...payForm.register('payment_method')}>
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Observacoes / Comprovante</Label>
                <Textarea rows={2} {...payForm.register('notes')} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="secondary" disabled={payMutation.isPending}>
                Confirmar Recebimento
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* Modal Nova Despesa */}
      <Modal open={expModalOpen} onOpenChange={setExpModalOpen}>
        <ModalContent title="Lancar Nova Despesa">
          {formError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{formError}</div>
          ) : null}
          <form onSubmit={expForm.handleSubmit((v) => createExpMutation.mutate(v))} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Categoria</Label>
                <NativeSelect {...expForm.register('category')}>
                  {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <NativeSelect {...expForm.register('status')}>
                  <option value="pending">Pendente</option>
                  <option value="paid">Paga</option>
                </NativeSelect>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Descricao *</Label>
                <Input placeholder="Ex: Combustivel deslocamento Home Care" {...expForm.register('description')} />
              </div>
              <div className="space-y-1">
                <Label>Valor (R$) *</Label>
                <Input type="number" step="0.01" {...expForm.register('amount', { valueAsNumber: true })} />
              </div>
              <div className="space-y-1">
                <Label>Vencimento *</Label>
                <Input type="date" {...expForm.register('due_date')} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setExpModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createExpMutation.isPending}>
                Salvar Despesa
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
