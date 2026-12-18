import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const TIME_ONLY_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const MINUTES_PER_HOUR = 60;

function parseDateInput(value: Date | string): Date {
  if (value instanceof Date) {
    if (!isValid(value)) {
      throw new RangeError('Data inválida fornecida para formatação.');
    }
    return value;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new RangeError('Data vazia fornecida para formatação.');
  }

  const parsed = parseISO(trimmed);
  if (!isValid(parsed)) {
    throw new RangeError(`Data inválida fornecida para formatação: "${value}".`);
  }

  return parsed;
}

/**
 * Formata uma data no padrão brasileiro curto (dd/MM/yyyy).
 * Aceita instância de Date, string ISO completa ou data YYYY-MM-DD.
 */
export function formatDate(value: Date | string): string {
  const parsedDate = parseDateInput(value);
  return format(parsedDate, 'dd/MM/yyyy', { locale: ptBR });
}

/**
 * Formata uma data por extenso em português (ex.: "21 de dezembro de 2026").
 */
export function formatLongDate(value: Date | string): string {
  const parsedDate = parseDateInput(value);
  return format(parsedDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
}

/**
 * Formata um horário no padrão 24h brasileiro (HH:mm).
 * Aceita Date, string ISO completa ou string de horário ("HH:mm" / "HH:mm:ss").
 */
export function formatTime(value: Date | string): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const timeMatch = TIME_ONLY_PATTERN.exec(trimmed);
    if (timeMatch) {
      return `${timeMatch[1]}:${timeMatch[2]}`;
    }
  }

  const parsedDate = parseDateInput(value);
  return format(parsedDate, 'HH:mm', { locale: ptBR });
}

/**
 * Formata data e horário combinados no padrão brasileiro ("dd/MM/yyyy às HH:mm").
 */
export function formatDateTime(value: Date | string): string {
  const parsedDate = parseDateInput(value);
  return format(parsedDate, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

/**
 * Converte uma instância de Date para string de data local YYYY-MM-DD.
 */
export function toIsoDateString(value: Date): string {
  const parsedDate = parseDateInput(value);
  return format(parsedDate, 'yyyy-MM-dd');
}

/**
 * Formata uma duração em minutos de forma amigável (ex.: "30 min", "1h", "1h 30min").
 */
export function formatDurationMinutes(durationMinutes: number): string {
  if (
    !Number.isFinite(durationMinutes) ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes <= 0
  ) {
    throw new RangeError('A duração em minutos deve ser um inteiro positivo.');
  }

  const hours = Math.floor(durationMinutes / MINUTES_PER_HOUR);
  const remainingMinutes = durationMinutes % MINUTES_PER_HOUR;

  if (hours === 0) {
    return `${remainingMinutes} min`;
  }

  if (remainingMinutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${remainingMinutes}min`;
}
