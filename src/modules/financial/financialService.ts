import { z } from 'zod';
import { AppError, normalizeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { validatePartialPaymentAmount } from '@/modules/financial/financialRules';
import type { Expense, FinancialTransaction, PaymentRecord } from '@/types/database';

export const transactionSchema = z.object({
  patient_id: z.string().optional().nullable(),
  institution_id: z.string().optional().nullable(),
  source_type: z.enum(['private_attendance', 'institution', 'insurance', 'package', 'other_service']),
  description: z.string().min(3, 'Informe a descricao da receita.'),
  competence_date: z.string().min(1),
  due_date: z.string().min(1),
  expected_amount: z.number().min(0),
  billed_amount: z.number().min(0.01, 'Valor faturado deve ser maior que zero.'),
  status: z.enum(['predicted', 'pending']),
  payment_condition: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export type TransactionFormValues = z.infer<typeof transactionSchema>;

export const paymentRecordSchema = z.object({
  payment_date: z.string().min(1, 'Informe a data do recebimento.'),
  amount: z.number().min(0.01, 'Valor deve ser maior que zero.'),
  payment_method: z.enum(['pix', 'cash', 'bank_transfer', 'credit_card', 'debit_card', 'boleto', 'insurance_batch', 'other']),
  reference_code: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export type PaymentRecordFormValues = z.infer<typeof paymentRecordSchema>;

export const expenseSchema = z.object({
  category: z.enum(['fuel', 'transport', 'food', 'materials', 'equipment', 'courses', 'taxes', 'other']),
  description: z.string().min(3, 'Informe a descricao da despesa.'),
  competence_date: z.string().min(1),
  due_date: z.string().min(1),
  amount: z.number().min(0.01, 'Valor deve ser maior que zero.'),
  status: z.enum(['pending', 'paid']),
  payment_method: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export type ExpenseFormValues = z.infer<typeof expenseSchema>;

export async function listFinancialTransactions(professionalId: string): Promise<FinancialTransaction[]> {
  const { data, error } = await supabase
    .from('financial_transactions')
    .select('*')
    .eq('professional_id', professionalId)
    .order('due_date', { ascending: false });

  if (error) throw normalizeError(error);
  return (data ?? []) as FinancialTransaction[];
}

export async function createFinancialTransaction(
  professionalId: string,
  values: TransactionFormValues
): Promise<FinancialTransaction> {
  // Regra: nunca cria uma transacao ja marcada como recebida automaticamente; recebimentos passam por payment_records.
  const { data, error } = await supabase
    .from('financial_transactions')
    .insert({
      professional_id: professionalId,
      patient_id: values.patient_id || null,
      institution_id: values.institution_id || null,
      source_type: values.source_type,
      description: values.description,
      competence_date: values.competence_date,
      due_date: values.due_date,
      expected_amount: values.expected_amount,
      billed_amount: values.billed_amount,
      received_amount: 0,
      status: values.status,
      payment_condition: values.payment_condition || null,
      notes: values.notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as FinancialTransaction;
}

export async function listPaymentRecords(professionalId: string, transactionId?: string): Promise<PaymentRecord[]> {
  let query = supabase
    .from('payment_records')
    .select('*')
    .eq('professional_id', professionalId)
    .order('payment_date', { ascending: false });

  if (transactionId) {
    query = query.eq('transaction_id', transactionId);
  }

  const { data, error } = await query;
  if (error) throw normalizeError(error);
  return (data ?? []) as PaymentRecord[];
}

export async function registerPaymentRecord(params: {
  professionalId: string;
  transaction: FinancialTransaction;
  values: PaymentRecordFormValues;
}): Promise<PaymentRecord> {
  const check = validatePartialPaymentAmount({
    billedAmount: Number(params.transaction.billed_amount),
    alreadyReceived: Number(params.transaction.received_amount),
    newPaymentAmount: Number(params.values.amount),
  });

  if (!check.valid) {
    throw new AppError(check.error ?? 'Valor de pagamento invalido.', 'INVALID_PAYMENT', 400);
  }

  const { data, error } = await supabase
    .from('payment_records')
    .insert({
      professional_id: params.professionalId,
      transaction_id: params.transaction.id,
      payment_date: params.values.payment_date,
      amount: params.values.amount,
      payment_method: params.values.payment_method,
      reference_code: params.values.reference_code || null,
      notes: params.values.notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as PaymentRecord;
}

export async function listExpenses(professionalId: string): Promise<Expense[]> {
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('professional_id', professionalId)
    .order('due_date', { ascending: false });

  if (error) throw normalizeError(error);
  return (data ?? []) as Expense[];
}

export async function createExpense(professionalId: string, values: ExpenseFormValues): Promise<Expense> {
  const { data, error } = await supabase
    .from('expenses')
    .insert({
      professional_id: professionalId,
      category: values.category,
      description: values.description,
      competence_date: values.competence_date,
      due_date: values.due_date,
      paid_date: values.status === 'paid' ? new Date().toISOString().slice(0, 10) : null,
      amount: values.amount,
      status: values.status,
      payment_method: values.payment_method || null,
      notes: values.notes || null,
    })
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Expense;
}

export async function markExpenseAsPaid(professionalId: string, expenseId: string): Promise<Expense> {
  const { data, error } = await supabase
    .from('expenses')
    .update({
      status: 'paid',
      paid_date: new Date().toISOString().slice(0, 10),
    })
    .eq('id', expenseId)
    .eq('professional_id', professionalId)
    .select('*')
    .single();

  if (error) throw normalizeError(error);
  return data as Expense;
}
