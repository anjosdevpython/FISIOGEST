import type { BillingModel, Institution, InstitutionPatient } from '@/types/database';

export function computeEffectiveSessionBilling(params: {
  baseSessionValue: number;
  institution?: Institution | null;
  link?: InstitutionPatient | null;
}): { billedAmount: number; appliedModel: BillingModel | 'patient_default' } {
  const { baseSessionValue, institution, link } = params;

  if (!institution) {
    return {
      billedAmount: Math.max(0, Number(baseSessionValue || 0)),
      appliedModel: 'patient_default',
    };
  }

  const effectiveModel = link?.billing_model_override ?? institution.billing_model;
  const overrideValue = link?.custom_session_value;

  if (overrideValue !== null && overrideValue !== undefined) {
    if (effectiveModel === 'percentage' && institution.billing_percentage !== null) {
      return {
        billedAmount: Number(((overrideValue * institution.billing_percentage) / 100).toFixed(2)),
        appliedModel: effectiveModel,
      };
    }
    return {
      billedAmount: Number(overrideValue.toFixed(2)),
      appliedModel: effectiveModel,
    };
  }

  switch (effectiveModel) {
    case 'per_session':
      return {
        billedAmount: Number((institution.billing_value || baseSessionValue || 0).toFixed(2)),
        appliedModel: 'per_session',
      };
    case 'percentage': {
      const pct = institution.billing_percentage ?? 100;
      const base = baseSessionValue || institution.billing_value || 0;
      return {
        billedAmount: Number(((base * pct) / 100).toFixed(2)),
        appliedModel: 'percentage',
      };
    }
    case 'package':
    case 'fixed_monthly':
    case 'custom_agreement':
      return {
        billedAmount: Number((institution.billing_value || baseSessionValue || 0).toFixed(2)),
        appliedModel: effectiveModel,
      };
  }
}
