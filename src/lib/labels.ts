import type {
  AppointmentStatus,
  AssessmentType,
  AttendanceModality,
  BillingModel,
  ClinicalNoteCategory,
  ContactType,
  DocumentType,
  ExpenseCategory,
  ExpenseStatus,
  FinancialSourceType,
  FinancialStatus,
  LgpdLegalBasis,
  MeasurementCategory,
  PatientStatus,
  PaymentMethod,
  TreatmentGoalStatus,
  TreatmentPlanStatus,
} from '@/types/database';

export const MODALITY_LABELS: Record<AttendanceModality, string> = {
  home_care: 'Home Care (Domiciliar)',
  ilpi: 'ILPI / Casa de Repouso',
  private_office: 'Consultorio Particular',
  insurance: 'Convenio',
  partnership: 'Parceria',
};

export const PATIENT_STATUS_LABELS: Record<PatientStatus, string> = {
  active: 'Ativo',
  inactive: 'Inativo',
  monitoring: 'Em Acompanhamento',
  discharged: 'Alta Fisioterapeutica',
};

export const CONTACT_TYPE_LABELS: Record<ContactType, string> = {
  legal_guardian: 'Responsavel Legal',
  emergency: 'Contato de Emergencia',
  family: 'Familiar',
  caregiver: 'Cuidador',
};

export const BILLING_MODEL_LABELS: Record<BillingModel, string> = {
  per_session: 'Por Sessao',
  percentage: 'Porcentagem (%)',
  package: 'Pacote',
  fixed_monthly: 'Valor Fixo Mensal',
  custom_agreement: 'Acordo Personalizado',
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Agendado',
  confirmed: 'Confirmado',
  completed: 'Realizado',
  cancelled: 'Cancelado',
  no_show: 'Falta',
  rescheduled: 'Reagendado',
};

export const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  initial: 'Avaliacao Inicial',
  reassessment: 'Reavaliacao',
  discharge: 'Avaliacao de Alta',
};

export const TREATMENT_PLAN_STATUS_LABELS: Record<TreatmentPlanStatus, string> = {
  active: 'Ativo',
  completed: 'Concluido',
  suspended: 'Suspenso',
  revised: 'Revisado',
};

export const TREATMENT_GOAL_STATUS_LABELS: Record<TreatmentGoalStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Em Andamento',
  achieved: 'Alcancada',
  not_achieved: 'Nao Alcancada',
};

export const MEASUREMENT_CATEGORY_LABELS: Record<MeasurementCategory, string> = {
  pain: 'Dor',
  mobility: 'Mobilidade',
  strength: 'Forca Muscular',
  balance: 'Equilibrio',
  gait: 'Marcha',
  rom: 'Amplitude de Movimento (ADM)',
  custom_scale: 'Escala Personalizada',
};

export const CLINICAL_NOTE_CATEGORY_LABELS: Record<ClinicalNoteCategory, string> = {
  observation: 'Observacao Clinica',
  hypothesis: 'Hipotese Fisioterapeutica',
  observed_result: 'Resultado Observado',
};

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  registration_form: 'Ficha Cadastral',
  initial_assessment: 'Avaliacao Inicial',
  evolution_report: 'Evolucao Clinica',
  physio_report: 'Relatorio Fisioterapeutico',
  monitoring_report: 'Relatorio de Acompanhamento',
  comparative_report: 'Relatorio Comparativo de Evolucao',
  therapeutic_plan: 'Plano Terapeutico',
  monthly_report: 'Relatorio Mensal',
  institution_report: 'Relatorio por Instituicao',
  financial_report: 'Relatorio Financeiro',
  discharge_report: 'Relatorio de Alta',
  exam_attachment: 'Exame / Anexo',
  consent_form: 'Termo de Consentimento',
  other: 'Outro',
};

export const FINANCIAL_SOURCE_LABELS: Record<FinancialSourceType, string> = {
  private_attendance: 'Atendimento Particular',
  institution: 'Instituicao / ILPI',
  insurance: 'Convenio',
  package: 'Pacote',
  other_service: 'Outros Servicos',
};

export const FINANCIAL_STATUS_LABELS: Record<FinancialStatus, string> = {
  predicted: 'Previsto',
  pending: 'A Receber',
  partially_paid: 'Recebido Parcialmente',
  paid: 'Recebido',
  overdue: 'Inadimplente / Vencido',
  cancelled: 'Cancelado',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX',
  cash: 'Dinheiro',
  bank_transfer: 'Transferencia Bancaria',
  credit_card: 'Cartao de Credito',
  debit_card: 'Cartao de Debito',
  boleto: 'Boleto',
  insurance_batch: 'Repasse Convenio',
  other: 'Outro',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  fuel: 'Combustivel',
  transport: 'Transporte',
  food: 'Alimentacao',
  materials: 'Materiais',
  equipment: 'Equipamentos',
  courses: 'Cursos',
  taxes: 'Impostos',
  other: 'Outras Despesas',
};

export const EXPENSE_STATUS_LABELS: Record<ExpenseStatus, string> = {
  pending: 'Pendente',
  paid: 'Paga',
  overdue: 'Vencida',
  cancelled: 'Cancelada',
};

export const LGPD_BASIS_LABELS: Record<LgpdLegalBasis, string> = {
  health_protection: 'Tutela da Saude (Art. 7, VIII / Art. 11, II, f)',
  explicit_consent: 'Consentimento Explicito do Titular/Responsavel',
  contract_execution: 'Execucao de Contrato / Prestacao de Servico',
  legal_obligation: 'Cumprimento de Obrigacao Legal/Regulatoria',
};
