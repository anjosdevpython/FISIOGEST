import type { Assessment, MeasurementCategory } from '@/types/database';

export interface ProtocolItemOption {
  label: string;
  score: number;
}

export interface ProtocolItem {
  id: string;
  title: string;
  options: ProtocolItemOption[];
}

export interface StructuredProtocolDefinition {
  id: 'berg' | 'barthel' | 'tug' | 'mrc';
  name: string;
  scaleName: string;
  category: MeasurementCategory;
  maxScore: number | null;
  unit: string;
  description: string;
  items?: ProtocolItem[];
}

export const BERG_ITEMS: ProtocolItem[] = [
  { id: 'b1', title: '1. Posicao sentada para posicao em pe', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b2', title: '2. Permanecer em pe sem apoio', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b3', title: '3. Permanecer sentado sem apoio nas costas', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b4', title: '4. Posicao em pe para posicao sentada', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b5', title: '5. Transferencias', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b6', title: '6. Permanecer em pe com olhos fechados', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b7', title: '7. Permanecer em pe com os pes juntos', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b8', title: '8. Alcancar a frente com os bracos estendidos', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b9', title: '9. Pegar objeto do chao a partir de pe', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b10', title: '10. Virar-se e olhar para tras', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b11', title: '11. Girar 360 graus', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b12', title: '12. Posicionar pes alternados no degrau', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b13', title: '13. Permanecer em pe com um pe a frente (tandem)', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
  { id: 'b14', title: '14. Permanecer em pe sobre uma perna', options: [0, 1, 2, 3, 4].map((s) => ({ score: s, label: `${s}` })) },
];

export const BARTHEL_ITEMS: ProtocolItem[] = [
  { id: 'bt1', title: 'Alimentacao', options: [{ score: 0, label: '0 - Dependente' }, { score: 5, label: '5 - Ajuda parcial' }, { score: 10, label: '10 - Independente' }] },
  { id: 'bt2', title: 'Banho', options: [{ score: 0, label: '0 - Dependente' }, { score: 5, label: '5 - Independente' }] },
  { id: 'bt3', title: 'Higiene pessoal', options: [{ score: 0, label: '0 - Necessita ajuda' }, { score: 5, label: '5 - Independente' }] },
  { id: 'bt4', title: 'Vestuario', options: [{ score: 0, label: '0 - Dependente' }, { score: 5, label: '5 - Ajuda parcial' }, { score: 10, label: '10 - Independente' }] },
  { id: 'bt5', title: 'Controle intestinal', options: [{ score: 0, label: '0 - Incontinente' }, { score: 5, label: '5 - Acidente ocasional' }, { score: 10, label: '10 - Continente' }] },
  { id: 'bt6', title: 'Controle vesical', options: [{ score: 0, label: '0 - Incontinente' }, { score: 5, label: '5 - Acidente ocasional' }, { score: 10, label: '10 - Continente' }] },
  { id: 'bt7', title: 'Uso do vaso sanitario', options: [{ score: 0, label: '0 - Dependente' }, { score: 5, label: '5 - Ajuda parcial' }, { score: 10, label: '10 - Independente' }] },
  { id: 'bt8', title: 'Transferencia leito-cadeira', options: [{ score: 0, label: '0 - Incapaz' }, { score: 5, label: '5 - Grande ajuda' }, { score: 10, label: '10 - Minima ajuda' }, { score: 15, label: '15 - Independente' }] },
  { id: 'bt9', title: 'Mobilidade / Deambulacao', options: [{ score: 0, label: '0 - Imovel' }, { score: 5, label: '5 - Cadeira de rodas indep.' }, { score: 10, label: '10 - Anda com ajuda' }, { score: 15, label: '15 - Independente' }] },
  { id: 'bt10', title: 'Subir e descer escadas', options: [{ score: 0, label: '0 - Incapaz' }, { score: 5, label: '5 - Com ajuda' }, { score: 10, label: '10 - Independente' }] },
];

export const MRC_ITEMS: ProtocolItem[] = [
  { id: 'm1', title: 'Abducao de Ombro', options: [0, 1, 2, 3, 4, 5].map((s) => ({ score: s, label: `Grau ${s}` })) },
  { id: 'm2', title: 'Flexao de Cotovelo', options: [0, 1, 2, 3, 4, 5].map((s) => ({ score: s, label: `Grau ${s}` })) },
  { id: 'm3', title: 'Extensao de Punho', options: [0, 1, 2, 3, 4, 5].map((s) => ({ score: s, label: `Grau ${s}` })) },
  { id: 'm4', title: 'Flexao de Quadril', options: [0, 1, 2, 3, 4, 5].map((s) => ({ score: s, label: `Grau ${s}` })) },
  { id: 'm5', title: 'Extensao de Joelho', options: [0, 1, 2, 3, 4, 5].map((s) => ({ score: s, label: `Grau ${s}` })) },
  { id: 'm6', title: 'Dorsiflexao de Tornozelo', options: [0, 1, 2, 3, 4, 5].map((s) => ({ score: s, label: `Grau ${s}` })) },
];

export const STRUCTURED_PROTOCOLS: StructuredProtocolDefinition[] = [
  {
    id: 'berg',
    name: 'Escala de Equilibrio de Berg',
    scaleName: 'Berg (Equilibrio)',
    category: 'balance',
    maxScore: 56,
    unit: 'pts',
    description: '14 tarefas funcionais graduadas de 0 a 4 (pontuacao maxima 56).',
    items: BERG_ITEMS,
  },
  {
    id: 'barthel',
    name: 'Indice de Barthel (AVDs)',
    scaleName: 'Barthel (AVDs)',
    category: 'mobility',
    maxScore: 100,
    unit: 'pts',
    description: 'Avalia independencia funcional em 10 atividades de vida diaria (0 a 100).',
    items: BARTHEL_ITEMS,
  },
  {
    id: 'mrc',
    name: 'Forca Muscular MRC (6 grupos)',
    scaleName: 'MRC Global (0-30)',
    category: 'strength',
    maxScore: 30,
    unit: 'pts',
    description: 'Somatorio de forca muscular de 6 grupos chave graduados de 0 a 5 (maximo 30 por dimidio).',
    items: MRC_ITEMS,
  },
  {
    id: 'tug',
    name: 'Timed Up and Go (TUG)',
    scaleName: 'TUG',
    category: 'gait',
    maxScore: null,
    unit: 's',
    description: 'Tempo em segundos para levantar, caminhar 3 metros, girar e retornar a cadeira.',
  },
];

export function sumProtocolScores(scores: Record<string, number>): number {
  return Object.values(scores).reduce((acc, val) => acc + (Number.isFinite(val) ? val : 0), 0);
}

export interface AssessmentComparisonRow {
  domain: string;
  valueA: string;
  valueB: string;
  changed: boolean;
}

export function compareAssessments(base: Assessment, target: Assessment): {
  rows: AssessmentComparisonRow[];
  painDelta: number | null;
} {
  const evaA =
    base.pain_assessment?.eva !== null && base.pain_assessment?.eva !== undefined
      ? Number(base.pain_assessment.eva)
      : null;
  const evaB =
    target.pain_assessment?.eva !== null && target.pain_assessment?.eva !== undefined
      ? Number(target.pain_assessment.eva)
      : null;

  const painDelta = evaA !== null && evaB !== null && !Number.isNaN(evaA) && !Number.isNaN(evaB) ? evaB - evaA : null;

  const pair = (domain: string, a: unknown, b: unknown): AssessmentComparisonRow => {
    const valA = a !== null && a !== undefined && String(a).trim() !== '' ? String(a) : '-';
    const valB = b !== null && b !== undefined && String(b).trim() !== '' ? String(b) : '-';
    return { domain, valueA: valA, valueB: valB, changed: valA !== valB };
  };

  return {
    painDelta,
    rows: [
      pair('Queixa / Anamnese', base.anamnesis?.complaint, target.anamnesis?.complaint),
      pair('Avaliacao Funcional', base.functional_assessment?.summary, target.functional_assessment?.summary),
      pair('Mobilidade', base.mobility_assessment?.summary, target.mobility_assessment?.summary),
      pair('Forca Muscular', base.muscle_strength?.summary, target.muscle_strength?.summary),
      pair('Equilibrio', base.balance_assessment?.summary, target.balance_assessment?.summary),
      pair('Marcha', base.gait_assessment?.summary, target.gait_assessment?.summary),
      pair('Amplitude de Movimento (ADM)', base.range_of_motion?.summary, target.range_of_motion?.summary),
      pair('Dor (EVA 0-10)', evaA !== null ? `${evaA}/10` : '-', evaB !== null ? `${evaB}/10` : '-'),
      pair('Observacoes Clinicas', base.clinical_observations, target.clinical_observations),
      pair('Hipoteses Fisioterapeuticas', base.clinical_hypotheses, target.clinical_hypotheses),
      pair('Resultados Observados', base.observed_results, target.observed_results),
    ],
  };
}
