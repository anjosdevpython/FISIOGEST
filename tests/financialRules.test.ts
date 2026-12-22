import { describe, expect, it } from 'vitest';
import { calculateFinancialSummary, validatePartialPaymentAmount } from '@/modules/financial/financialRules';
import type { Expense, FinancialTransaction } from '@/types/database';

const baseTx = (overrides: Partial<FinancialTransaction>): FinancialTransaction => ({
  id: 'tx-1',
  professional_id: 'prof-1',
  patient_id: 'pat-1',
  institution_id: null,
  appointment_id: null,
  source_type: 'private_attendance',
  description: 'Sessao Fisioterapia',
  competence_date: '2026-12-01',
  due_date: '2026-12-10',
  expected_amount: 150,
  billed_amount: 150,
  received_amount: 0,
  status: 'pending',
  payment_condition: null,
  notes: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  ...overrides,
});

const baseExp = (overrides: Partial<Expense>): Expense => ({
  id: 'exp-1',
  professional_id: 'prof-1',
  category: 'fuel',
  description: 'Combustivel',
  competence_date: '2026-12-05',
  due_date: '2026-12-05',
  paid_date: null,
  amount: 80,
  status: 'pending',
  payment_method: null,
  notes: null,
  created_at: '2026-12-05T10:00:00Z',
  updated_at: '2026-12-05T10:00:00Z',
  ...overrides,
});

describe('Regras Financeiras', () => {
  it('diferencia corretamente previsto, faturado, recebido, a receber, vencido e despesas', () => {
    const transactions: FinancialTransaction[] = [
      baseTx({ id: 't1', expected_amount: 200, billed_amount: 200, received_amount: 200, status: 'paid' }),
      baseTx({ id: 't2', expected_amount: 150, billed_amount: 150, received_amount: 50, status: 'partially_paid', due_date: '2026-12-28' }),
      baseTx({ id: 't3', expected_amount: 180, billed_amount: 180, received_amount: 0, status: 'pending', due_date: '2026-12-05' }),
      baseTx({ id: 't4', expected_amount: 100, billed_amount: 100, received_amount: 0, status: 'predicted', due_date: '2026-12-30' }),
    ];

    const expenses: Expense[] = [
      baseExp({ id: 'e1', amount: 120, status: 'paid', paid_date: '2026-12-10' }),
      baseExp({ id: 'e2', amount: 60, status: 'pending' }),
    ];

    const summary = calculateFinancialSummary(transactions, expenses, new Date('2026-12-20T12:00:00Z'));

    expect(summary.predictedRevenue).toBe(630);
    expect(summary.billedRevenue).toBe(530); // exclui 'predicted'
    expect(summary.receivedRevenue).toBe(250);
    expect(summary.receivableAmount).toBe(280); // 100 de t2 + 180 de t3
    expect(summary.overdueAmount).toBe(180); // t3 venceu em 2026-12-05
    expect(summary.paidExpenses).toBe(120);
    expect(summary.pendingExpenses).toBe(60);
    expect(summary.netCashResult).toBe(130); // 250 recebido - 120 pago
    expect(summary.accrualResult).toBe(350); // 530 faturado - 180 despesas totais
  });

  it('valida recebimentos parciais e bloqueia valor acima do saldo em aberto', () => {
    const partialOk = validatePartialPaymentAmount({
      billedAmount: 300,
      alreadyReceived: 100,
      newPaymentAmount: 150,
    });
    expect(partialOk.valid).toBe(true);
    expect(partialOk.remainingAfter).toBe(50);

    const overflow = validatePartialPaymentAmount({
      billedAmount: 300,
      alreadyReceived: 100,
      newPaymentAmount: 250,
    });
    expect(overflow.valid).toBe(false);
    expect(overflow.error).toContain('excede o saldo em aberto');
  });
});
