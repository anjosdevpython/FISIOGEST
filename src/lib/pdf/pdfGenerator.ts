import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatAddress, formatCurrency, formatDate, formatDateTime } from '@/lib/formatters';
import {
  APPOINTMENT_STATUS_LABELS,
  ASSESSMENT_TYPE_LABELS,
  BILLING_MODEL_LABELS,
  EXPENSE_CATEGORY_LABELS,
  FINANCIAL_SOURCE_LABELS,
  FINANCIAL_STATUS_LABELS,
  MODALITY_LABELS,
  PATIENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  TREATMENT_GOAL_STATUS_LABELS,
} from '@/lib/labels';
import type {
  Appointment,
  Assessment,
  ClinicalEvolution,
  ClinicalEvolutionAmendment,
  Expense,
  FinancialTransaction,
  FunctionalMeasurement,
  Institution,
  Patient,
  PaymentRecord,
  Profile,
  TreatmentGoal,
  TreatmentPlan,
} from '@/types/database';

export interface PdfGenerationContext {
  profile: Profile | null;
  logoDataUrl?: string | null;
  signatureDataUrl?: string | null;
}

function hexToRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex) return fallback;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return fallback;
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return fallback;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function createBasePdf(title: string, subtitle: string, ctx: PdfGenerationContext): { doc: jsPDF; startY: number; primaryColor: [number, number, number] } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const primaryColor = hexToRgb(ctx.profile?.preferences?.report_primary_color as string | undefined, [2, 132, 199]);

  // Faixa superior com identidade visual
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, 210, 26, 'F');

  let textX = 14;
  if (ctx.logoDataUrl) {
    try {
      doc.addImage(ctx.logoDataUrl, 'PNG', 12, 4, 18, 18);
      textX = 34;
    } catch {
      // ignora imagem invalida sem quebrar geracao
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(ctx.profile?.full_name || 'FisioGest - Fisioterapia', textX, 11);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const crefitoLine = [
    ctx.profile?.crefito ? `CREFITO: ${ctx.profile.crefito}` : null,
    ctx.profile?.phone ? `Tel: ${ctx.profile.phone}` : null,
    ctx.profile?.email || null,
  ]
    .filter(Boolean)
    .join('  |  ');
  doc.text(crefitoLine || 'Plataforma Profissional de Fisioterapia', textX, 17);
  doc.text(`Emitido em: ${formatDateTime(new Date())}`, textX, 22);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 14, 36);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 14, 42);

  return { doc, startY: 48, primaryColor };
}

function finalizePdf(doc: jsPDF, ctx: PdfGenerationContext, filename: string, includeSignature = true): void {
  const pageCount = doc.getNumberOfPages();
  const footerText =
    (ctx.profile?.preferences?.report_footer_text as string | undefined) ||
    'Documento emitido eletronicamente via FisioGest.';

  if (includeSignature) {
    doc.setPage(pageCount);
    const pageHeight = doc.internal.pageSize.getHeight();
    const sigY = pageHeight - 36;

    if (ctx.signatureDataUrl) {
      try {
        doc.addImage(ctx.signatureDataUrl, 'PNG', 75, sigY - 14, 60, 14);
      } catch {
        // ignora assinatura invalida
      }
    }

    doc.setDrawColor(148, 163, 184);
    doc.line(60, sigY, 150, sigY);
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(ctx.profile?.full_name || 'Fisioterapeuta Responsavel', 105, sigY + 5, { align: 'center' });
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`CREFITO: ${ctx.profile?.crefito || '-'}`, 105, sigY + 9, { align: 'center' });
  }

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(footerText, 14, pageHeight - 8);
    doc.text(`Pagina ${i} de ${pageCount}`, 196, pageHeight - 8, { align: 'right' });
  }

  doc.save(filename);
}

// 1. Ficha Cadastral
export function generatePatientRegistrationPdf(patient: Patient, ctx: PdfGenerationContext): void {
  const { doc, startY, primaryColor } = createBasePdf(
    'Ficha Cadastral do Paciente',
    `Paciente: ${patient.full_name}`,
    ctx
  );

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Campo', 'Informacao']],
    body: [
      ['Nome Completo', patient.full_name],
      ['Data de Nascimento', formatDate(patient.birth_date)],
      ['CPF', patient.cpf || '-'],
      ['Telefone', patient.phone || '-'],
      ['E-mail', patient.email || '-'],
      ['Endereco', formatAddress(patient.address)],
      ['Modalidade', MODALITY_LABELS[patient.modality]],
      ['Status', PATIENT_STATUS_LABELS[patient.status]],
      ['Inicio do Acompanhamento', formatDate(patient.start_date)],
      ['Frequencia', patient.attendance_frequency || '-'],
      ['Valor Acordado', formatCurrency(patient.agreed_value)],
      ['Responsavel Financeiro', patient.financial_responsible_name || '-'],
      ['Diagnostico Medico Informado', patient.medical_diagnosis || '-'],
      ['Queixa Principal', patient.chief_complaint || '-'],
      ['Comorbidades', patient.comorbidities || '-'],
      ['Alergias Informadas', patient.allergies || '-'],
      ['Restricoes Medicas', patient.medical_restrictions || '-'],
    ],
  });

  finalizePdf(doc, ctx, `ficha-cadastral-${patient.full_name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}

// 2. Avaliacao Inicial / Reavaliacao / Alta
export function generateAssessmentPdf(patient: Patient, assessment: Assessment, ctx: PdfGenerationContext): void {
  const typeLabel = ASSESSMENT_TYPE_LABELS[assessment.assessment_type];
  const { doc, startY, primaryColor } = createBasePdf(
    typeLabel,
    `Paciente: ${patient.full_name}  |  Data: ${formatDateTime(assessment.assessment_date)}`,
    ctx
  );

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Dominio Clinico', 'Registro']],
    body: [
      ['Queixa / HDA', `${String(assessment.anamnesis?.complaint || '-')} | ${String(assessment.anamnesis?.hda || '')}`],
      ['Avaliacao Funcional', String(assessment.functional_assessment?.summary || '-')],
      ['Mobilidade', String(assessment.mobility_assessment?.summary || '-')],
      ['Forca Muscular', String(assessment.muscle_strength?.summary || '-')],
      ['Equilibrio', String(assessment.balance_assessment?.summary || '-')],
      ['Marcha', String(assessment.gait_assessment?.summary || '-')],
      ['Amplitude de Movimento (ADM)', String(assessment.range_of_motion?.summary || '-')],
      [
        'Dor (EVA)',
        assessment.pain_assessment?.eva !== null && assessment.pain_assessment?.eva !== undefined
          ? `${String(assessment.pain_assessment.eva)}/10 (${String(assessment.pain_assessment.location || 'Local nao informado')})`
          : '-',
      ],
      ['Observacoes Clinicas', assessment.clinical_observations || '-'],
      ['Hipoteses Fisioterapeuticas', assessment.clinical_hypotheses || '-'],
      ['Resultados Observados', assessment.observed_results || '-'],
      ['Objetivos Terapeuticos', assessment.therapeutic_objectives || '-'],
      ['Plano de Tratamento', assessment.treatment_plan_summary || '-'],
    ],
  });

  finalizePdf(doc, ctx, `avaliacao-${patient.full_name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}

// 3. Evolucao Clinica (com aditamentos preservados)
export function generateEvolutionsPdf(
  patient: Patient,
  evolutions: ClinicalEvolution[],
  amendments: ClinicalEvolutionAmendment[],
  ctx: PdfGenerationContext
): void {
  const { doc, startY, primaryColor } = createBasePdf(
    'Relatorio de Evolucao Clinica',
    `Paciente: ${patient.full_name}  |  Total de sessoes: ${evolutions.length}`,
    ctx
  );

  const rows = evolutions.map((ev) => {
    const evAmendments = amendments
      .filter((a) => a.evolution_id === ev.id)
      .map((a) => `[Aditamento #${a.amendment_number} em ${formatDateTime(a.created_at)}]: ${a.additional_notes} (Just.: ${a.justification})`)
      .join('\n');

    return [
      formatDateTime(ev.session_datetime),
      `Queixas: ${ev.reported_complaints}\nCondicao: ${ev.observed_condition}\nProcedimentos: ${ev.procedures_performed}\nExercicios: ${ev.exercises_applied}\nResposta: ${ev.attendance_response}\nCondutas: ${ev.conducts}${evAmendments ? `\n${evAmendments}` : ''}`,
      `${ev.professional_name}\n${ev.professional_crefito}`,
    ];
  });

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Data/Hora', 'Registro Clinico e Aditamentos', 'Responsavel']],
    body: rows.length > 0 ? rows : [['-', 'Nenhuma evolucao registrada.', '-']],
    columnStyles: {
      0: { cellWidth: 32 },
      1: { cellWidth: 112 },
      2: { cellWidth: 38 },
    },
  });

  finalizePdf(doc, ctx, `evolucoes-${patient.full_name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}

// 4. Plano Terapeutico
export function generateTherapeuticPlanPdf(
  patient: Patient,
  plans: TreatmentPlan[],
  goals: TreatmentGoal[],
  ctx: PdfGenerationContext
): void {
  const { doc, startY, primaryColor } = createBasePdf(
    'Plano Terapeutico e Metas',
    `Paciente: ${patient.full_name}`,
    ctx
  );

  const planRows = plans.map((p) => [
    p.title,
    p.clinical_objectives,
    p.conducts,
    p.frequency_description || '-',
    formatDate(p.start_date),
  ]);

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Plano', 'Objetivos', 'Condutas', 'Frequencia', 'Inicio']],
    body: planRows.length > 0 ? planRows : [['-', 'Nenhum plano cadastrado.', '-', '-', '-']],
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 20;

  autoTable(doc, {
    startY: lastY + 8,
    headStyles: { fillColor: [5, 150, 105] },
    head: [['Meta Terapeutica', 'Prazo', 'Status', 'Observacoes']],
    body:
      goals.length > 0
        ? goals.map((g) => [
            g.title,
            formatDate(g.target_date),
            TREATMENT_GOAL_STATUS_LABELS[g.status],
            g.progress_notes || '-',
          ])
        : [['-', '-', '-', 'Nenhuma meta registrada.']],
  });

  finalizePdf(doc, ctx, `plano-terapeutico-${patient.full_name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}

// 5. Relatorio Fisioterapeutico / Acompanhamento / Comparativo / Alta
export function generateClinicalSummaryReportPdf(params: {
  reportTitle: string;
  patient: Patient;
  assessments: Assessment[];
  measurements: FunctionalMeasurement[];
  evolutionsCount: number;
  dischargeNotes?: string;
  ctx: PdfGenerationContext;
}): void {
  const { doc, startY, primaryColor } = createBasePdf(
    params.reportTitle,
    `Paciente: ${params.patient.full_name}  |  Modalidade: ${MODALITY_LABELS[params.patient.modality]}`,
    params.ctx
  );

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Resumo Clinico', 'Detalhes']],
    body: [
      ['Diagnostico Medico Informado', params.patient.medical_diagnosis || '-'],
      ['Objetivos Terapeuticos', params.patient.therapeutic_objectives || '-'],
      ['Total de Evolucoes Registradas', String(params.evolutionsCount)],
      ['Total de Avaliacoes Realizadas', String(params.assessments.length)],
      ...(params.dischargeNotes ? [['Conclusao / Alta Fisioterapeutica', params.dischargeNotes]] : []),
    ],
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 30;

  autoTable(doc, {
    startY: lastY + 8,
    headStyles: { fillColor: [5, 150, 105] },
    head: [['Data', 'Escala / Teste', 'Valor', 'Observacao']],
    body:
      params.measurements.length > 0
        ? params.measurements.map((m) => [
            formatDate(m.measured_at),
            m.scale_name,
            m.numeric_value !== null ? `${m.numeric_value}${m.max_scale_value ? `/${m.max_scale_value}` : ''} ${m.unit ?? ''}` : '-',
            m.notes || '-',
          ])
        : [['-', 'Sem medicoes funcionais registradas.', '-', '-']],
  });

  finalizePdf(
    doc,
    params.ctx,
    `${params.reportTitle.toLowerCase().replace(/\s+/g, '-')}-${params.patient.full_name.toLowerCase().replace(/\s+/g, '-')}.pdf`
  );
}

// 6. Relatorio Mensal de Atendimentos
export function generateMonthlyAttendanceReportPdf(params: {
  periodLabel: string;
  appointments: Appointment[];
  patientNamesById: Record<string, string>;
  ctx: PdfGenerationContext;
}): void {
  const { doc, startY, primaryColor } = createBasePdf(
    'Relatorio Mensal de Atendimentos',
    `Periodo: ${params.periodLabel}  |  Registros: ${params.appointments.length}`,
    params.ctx
  );

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Data/Hora', 'Paciente', 'Modalidade', 'Status', 'Valor Previsto']],
    body:
      params.appointments.length > 0
        ? params.appointments.map((a) => [
            formatDateTime(a.scheduled_start),
            params.patientNamesById[a.patient_id] || 'Paciente',
            MODALITY_LABELS[a.modality],
            APPOINTMENT_STATUS_LABELS[a.status],
            formatCurrency(a.expected_value),
          ])
        : [['-', 'Nenhum atendimento no periodo.', '-', '-', '-']],
  });

  finalizePdf(doc, params.ctx, `relatorio-mensal-${params.periodLabel.replace(/[^a-zA-Z0-9-]/g, '-')}.pdf`);
}

// 7. Relatorio por Instituicao
export function generateInstitutionReportPdf(params: {
  institution: Institution;
  linkedPatientsCount: number;
  appointments: Appointment[];
  transactions: FinancialTransaction[];
  ctx: PdfGenerationContext;
}): void {
  const { doc, startY, primaryColor } = createBasePdf(
    `Relatorio por Instituicao: ${params.institution.name}`,
    `Modelo de Cobranca: ${BILLING_MODEL_LABELS[params.institution.billing_model]}  |  CNPJ: ${params.institution.cnpj || '-'}`,
    params.ctx
  );

  const realizedCount = params.appointments.filter((a) => a.status === 'completed').length;
  const scheduledCount = params.appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length;
  const billedTotal = params.transactions.reduce((acc, t) => acc + Number(t.billed_amount || 0), 0);
  const receivedTotal = params.transactions.reduce((acc, t) => acc + Number(t.received_amount || 0), 0);

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Indicador da Instituicao', 'Valor']],
    body: [
      ['Pacientes Vinculados', String(params.linkedPatientsCount)],
      ['Atendimentos Realizados', String(realizedCount)],
      ['Atendimentos Agendados / Pendentes', String(scheduledCount)],
      ['Valores Faturados / Previstos', formatCurrency(billedTotal)],
      ['Valores Efetivamente Recebidos', formatCurrency(receivedTotal)],
      ['Saldo a Receber', formatCurrency(Math.max(0, billedTotal - receivedTotal))],
    ],
  });

  finalizePdf(doc, params.ctx, `relatorio-instituicao-${params.institution.name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}

// 8. Relatorio Financeiro
export function generateFinancialReportPdf(params: {
  periodLabel: string;
  transactions: FinancialTransaction[];
  expenses: Expense[];
  ctx: PdfGenerationContext;
}): void {
  const { doc, startY, primaryColor } = createBasePdf(
    'Relatorio Financeiro e Fluxo de Caixa',
    `Periodo de referencia: ${params.periodLabel}`,
    params.ctx
  );

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Vencimento', 'Descricao', 'Origem', 'Faturado', 'Recebido', 'Status']],
    body:
      params.transactions.length > 0
        ? params.transactions.map((t) => [
            formatDate(t.due_date),
            t.description,
            FINANCIAL_SOURCE_LABELS[t.source_type],
            formatCurrency(t.billed_amount),
            formatCurrency(t.received_amount),
            FINANCIAL_STATUS_LABELS[t.status],
          ])
        : [['-', 'Sem receitas registradas.', '-', '-', '-', '-']],
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 25;

  autoTable(doc, {
    startY: lastY + 8,
    headStyles: { fillColor: [220, 38, 38] },
    head: [['Vencimento', 'Categoria', 'Descricao da Despesa', 'Valor', 'Status']],
    body:
      params.expenses.length > 0
        ? params.expenses.map((e) => [
            formatDate(e.due_date),
            EXPENSE_CATEGORY_LABELS[e.category],
            e.description,
            formatCurrency(e.amount),
            e.status === 'paid' ? 'Paga' : 'Pendente',
          ])
        : [['-', '-', 'Sem despesas registradas.', '-', '-']],
  });

  finalizePdf(doc, params.ctx, `relatorio-financeiro-${params.periodLabel.replace(/[^a-zA-Z0-9-]/g, '-')}.pdf`, false);
}

// 9. Recibo Individual de Pagamento
export function generatePaymentReceiptPdf(params: {
  transaction: FinancialTransaction;
  payments: PaymentRecord[];
  payerName: string;
  ctx: PdfGenerationContext;
}): void {
  const { doc, startY, primaryColor } = createBasePdf(
    'Recibo de Prestacao de Servicos Fisioterapeuticos',
    `Referente a: ${params.transaction.description}`,
    params.ctx
  );

  const totalPaid = params.payments.reduce((acc, p) => acc + Number(p.amount || 0), 0);

  autoTable(doc, {
    startY,
    headStyles: { fillColor: primaryColor },
    head: [['Dados do Recibo', 'Informacao']],
    body: [
      ['Pagador / Paciente / Instituicao', params.payerName],
      ['Profissional Emitente', params.ctx.profile?.full_name || '-'],
      ['CREFITO', params.ctx.profile?.crefito || '-'],
      ['CPF / CNPJ Emitente', params.ctx.profile?.cpf_cnpj || '-'],
      ['Valor Total Faturado', formatCurrency(params.transaction.billed_amount)],
      ['Valor Total Recebido', formatCurrency(totalPaid)],
      ['Chave PIX / Dados Bancarios', String(params.ctx.profile?.bank_details?.pix_key || params.ctx.profile?.bank_details?.bank_name || '-')],
    ],
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 35;

  autoTable(doc, {
    startY: lastY + 8,
    headStyles: { fillColor: [5, 150, 105] },
    head: [['Data Recebimento', 'Forma de Pagamento', 'Valor', 'Referencia / Obs']],
    body:
      params.payments.length > 0
        ? params.payments.map((p) => [
            formatDate(p.payment_date),
            PAYMENT_METHOD_LABELS[p.payment_method],
            formatCurrency(p.amount),
            p.reference_code || p.notes || '-',
          ])
        : [['-', '-', '-', 'Nenhum recebimento lancado ainda.']],
  });

  finalizePdf(doc, params.ctx, `recibo-${params.transaction.id.slice(0, 8)}.pdf`, true);
}
