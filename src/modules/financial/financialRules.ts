import type { Expense, FinancialTransaction } from '@/types/database';

export interface FinancialSummary {
  predictedRevenue: number;
  billedRevenue: number;
  receivedRevenue: number;
  receivableAmount: number;
  overdueAmount: number;
  paidExpenses: number;
  pendingExpenses: number;
  totalExpenses: number;
  netCashResult: number; // Recebido efetivo - Despesas pagas
  accrualResult: number; // Faturado - Despesas totais
}

export function calculateFinancialSummary(
  transactions: FinancialTransaction[],
  expenses: Expense[],
  referenceDate = new Date()
): FinancialSummary {
  const todayIso = referenceDate.toISOString().slice(0, 10);

  let predictedRevenue = 0;
  let billedRevenue = 0;
  let receivedRevenue = 0;
  let receivableAmount = 0;
  let overdueAmount = 0;

  for (const tx of transactions) {
    if (tx.status === 'cancelled') continue;

    predictedRevenue += Number(tx.expected_amount || 0);
    if (tx.status !== 'predicted') {
      billedRevenue += Number(tx.billed_amount || 0);
    }

    const received = Number(tx.received_amount || 0);
    receivedRevenue += received;

    const openBalance = Math.max(0, Number(tx.billed_amount || 0) - received);
    if (tx.status !== 'predicted' && openBalance > 0) {
      receivableAmount += openBalance;
      if (tx.status === 'overdue' || tx.due_date < todayIso) {
        overdueAmount += openBalance;
      }
    }
  }

  let paidExpenses = 0;
  let pendingExpenses = 0;

  for (const exp of expenses) {
    if (exp.status === 'cancelled') continue;
    const amount = Number(exp.amount || 0);
    if (exp.status === 'paid') {
      paidExpenses += amount;
    } else {
      pendingExpenses += amount;
    }
  }

  return {
    predictedRevenue: Number(predictedRevenue.toFixed(2)),
    billedRevenue: Number(billedRevenue.toFixed(2)),
    receivedRevenue: Number(receivedRevenue.toFixed(2)),
    receivableAmount: Number(receivableAmount.toFixed(2)),
    overdueAmount: Number(overdueAmount.toFixed(2)),
    paidExpenses: Number(paidExpenses.toFixed(2)),
    pendingExpenses: Number(pendingExpenses.toFixed(2)),
    totalExpenses: Number((paidExpenses + pendingExpenses).toFixed(2)),
    netCashResult: Number((receivedRevenue - paidExpenses).toFixed(2)),
    accrualResult: Number((billedRevenue - (paidExpenses + pendingExpenses)).toFixed(2)),
  };
}

export function validatePartialPaymentAmount(params: {
  billedAmount: number;
  alreadyReceived: number;
  newPaymentAmount: number;
}): { valid: boolean; remainingAfter: number; error?: string } {
  const { billedAmount, alreadyReceived, newPaymentAmount } = params;
  if (newPaymentAmount <= 0) {
    return { valid: false, remainingAfter: billedAmount - alreadyReceived, error: 'Valor do recebimento deve ser maior que zero.' };
  }
  const remainingBefore = Number((billedAmount - alreadyReceived).toFixed(2));
  if (newPaymentAmount > remainingBefore) {
    return {
      valid: false,
      remainingAfter: remainingBefore,
      error: `O valor informado excede o saldo em aberto (${remainingBefore.toFixed(2)}).`,
    };
  }
  return {
    valid: true,
    remainingAfter: Number((remainingBefore - newPaymentAmount).toFixed(2)),
  };
}
