export class AppError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly details?: unknown;

  constructor(message: string, code = 'APP_ERROR', status?: number, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const PG_ERROR_MAP: Record<string, string> = {
  '23505': 'Registro duplicado detectado. Verifique os dados informados.',
  '23503': 'Operacao bloqueada por vinculo existente em outro registro.',
  '23P01': 'Conflito de horario detectado na agenda. Escolha outro horario.',
  '23514': 'Valor informado viola uma regra de validacao do sistema.',
  '42501': 'Acesso negado pela politica de seguranca (RLS).',
  PGRST116: 'Registro nao encontrado ou sem permissao de acesso.',
};

export function normalizeError(error: unknown, fallbackMessage = 'Ocorreu um erro inesperado.'): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error && typeof error === 'object') {
    const errObj = error as {
      message?: string;
      code?: string;
      status?: number;
      details?: string;
      hint?: string;
    };

    const code = errObj.code ?? 'UNKNOWN_ERROR';

    if (code && PG_ERROR_MAP[code]) {
      return new AppError(PG_ERROR_MAP[code], code, errObj.status, errObj);
    }

    if (errObj.message) {
      if (errObj.message.includes('excl_appointment_no_overlap')) {
        return new AppError(
          'Conflito de horario: ja existe um atendimento agendado ou realizado neste intervalo.',
          'APPOINTMENT_CONFLICT',
          409,
          errObj
        );
      }
      if (errObj.message.includes('Evolucoes clinicas sao registros imutaveis')) {
        return new AppError(errObj.message, 'CLINICAL_IMMUTABILITY', 403, errObj);
      }
      if (errObj.message.includes('Invalid login credentials')) {
        return new AppError('E-mail ou senha invalidos.', 'INVALID_CREDENTIALS', 401, errObj);
      }
      if (errObj.message.includes('Email not confirmed')) {
        return new AppError('Confirme seu e-mail antes de acessar a plataforma.', 'EMAIL_NOT_CONFIRMED', 401, errObj);
      }
      return new AppError(errObj.message, code, errObj.status, errObj);
    }
  }

  if (typeof error === 'string' && error.trim().length > 0) {
    return new AppError(error, 'STRING_ERROR');
  }

  return new AppError(fallbackMessage, 'UNKNOWN_ERROR');
}

export function getErrorMessage(error: unknown, fallbackMessage?: string): string {
  return normalizeError(error, fallbackMessage).message;
}
