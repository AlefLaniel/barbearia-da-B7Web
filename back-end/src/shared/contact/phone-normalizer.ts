import { AppError } from '../errors/app-error.js';

export const MIN_PHONE_DIGITS = 10;
export const MAX_PHONE_DIGITS = 15;

const NON_DIGIT_REGEX = /\D/g;
const DIGITS_ONLY_REGEX = /^\d+$/;
const PHONE_SEARCH_CHARACTERS_REGEX = /^[\d\s()+.-]+$/;

/**
 * Extrai apenas os dígitos numéricos (0-9) de um texto de telefone.
 */
export function extractPhoneDigits(rawPhone: string): string {
  return rawPhone.replace(NON_DIGIT_REGEX, '');
}

/**
 * Verifica se uma string já composta apenas por dígitos possui comprimento
 * aceitável para telefone (entre 10 e 15 dígitos, cobrindo fixo/celular com DDD e E.164).
 */
export function isValidPhoneDigitsLength(digits: string): boolean {
  return (
    DIGITS_ONLY_REGEX.test(digits) &&
    digits.length >= MIN_PHONE_DIGITS &&
    digits.length <= MAX_PHONE_DIGITS
  );
}

/**
 * Verifica se um texto bruto representa um telefone válido após remoção de máscaras.
 */
export function isValidPhoneInput(rawPhone: string): boolean {
  const digits = extractPhoneDigits(rawPhone);
  return isValidPhoneDigitsLength(digits);
}

/**
 * Indica se um termo de busca livre é compatível com pesquisa por dígitos de telefone
 * (evitando falsos positivos quando o termo é um e-mail ou nome contendo números).
 */
export function isPhoneLikeSearchTerm(searchTerm: string): boolean {
  const trimmed = searchTerm.trim();
  if (trimmed.length === 0 || !PHONE_SEARCH_CHARACTERS_REGEX.test(trimmed)) {
    return false;
  }

  return extractPhoneDigits(trimmed).length > 0;
}

/**
 * Normaliza um telefone mantendo apenas dígitos e validando comprimento mínimo e máximo.
 * Lança AppError 400 caso o número resultante seja inválido.
 */
export function normalizePhone(rawPhone: string): string {
  const digits = extractPhoneDigits(rawPhone);

  if (!isValidPhoneDigitsLength(digits)) {
    throw AppError.badRequest(
      'INVALID_PHONE_NUMBER',
      `O telefone informado deve conter entre ${MIN_PHONE_DIGITS} e ${MAX_PHONE_DIGITS} dígitos numéricos.`,
    );
  }

  return digits;
}
