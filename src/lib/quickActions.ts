import type { AddressData } from '@/types/database';

export function buildMapsUrl(addressInput: AddressData | string | null | undefined): string | null {
  if (!addressInput) return null;

  let query = '';
  if (typeof addressInput === 'string') {
    query = addressInput.trim();
  } else {
    query = [
      addressInput.street,
      addressInput.number,
      addressInput.neighborhood,
      addressInput.city,
      addressInput.state,
      addressInput.zip_code,
    ]
      .filter(Boolean)
      .join(', ')
      .trim();
  }

  if (!query || query === '-') return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildWhatsAppUrl(phone: string | null | undefined, message?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;

  const fullPhone = digits.startsWith('55') || digits.length > 11 ? digits : `55${digits}`;
  const base = `https://wa.me/${fullPhone}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export interface EvolutionSnippet {
  label: string;
  field: 'procedures_performed' | 'exercises_applied' | 'conducts';
  text: string;
}

export const EVOLUTION_SNIPPETS: EvolutionSnippet[] = [
  {
    label: 'Cinesioterapia motora',
    field: 'procedures_performed',
    text: 'Cinesioterapia motora assistida/ativa com foco em mobilidade funcional.',
  },
  {
    label: 'Mobilizacao articular',
    field: 'procedures_performed',
    text: 'Mobilizacao articular passiva/ativa para ganho de ADM e alivio algico.',
  },
  {
    label: 'Fisioterapia respiratoria',
    field: 'procedures_performed',
    text: 'Exercicios de expansao pulmonar, controle diafragmatico e higiene bronquica.',
  },
  {
    label: 'Alongamentos',
    field: 'exercises_applied',
    text: 'Alongamentos globais de cadeias musculares (3 series de 30s).',
  },
  {
    label: 'Treino de marcha e equilibrio',
    field: 'exercises_applied',
    text: 'Treino de transferencias, equilibrio estatico/dinamico e deambulacao supervisionada.',
  },
  {
    label: 'Fortalecimento progressivo',
    field: 'exercises_applied',
    text: 'Exercicios resistidos de baixa a moderada intensidade respeitando limiar de fadiga.',
  },
  {
    label: 'Manter plano terapeutico',
    field: 'conducts',
    text: 'Mantida conduta conforme plano terapeutico vigente; reavaliar resposta na proxima sessao.',
  },
];
