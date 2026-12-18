export const MIN_PHONE_DIGITS = 10;
export const MAX_PHONE_DIGITS = 15;
const BRAZILIAN_MOBILE_DIGITS = 11;
const AREA_CODE_DIGITS = 2;

export function extractPhoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * Aplica máscara brasileira progressiva enquanto o usuário digita:
 * "(11) 9999-8888" (fixo) ou "(11) 99999-8888" (celular).
 * Acima de 11 dígitos (internacional), retorna apenas os dígitos.
 */
export function formatPhoneInput(value: string): string {
  const digits = extractPhoneDigits(value).slice(0, MAX_PHONE_DIGITS);

  if (digits.length > BRAZILIAN_MOBILE_DIGITS) {
    return digits;
  }
  if (digits.length <= AREA_CODE_DIGITS) {
    return digits.length === 0 ? '' : `(${digits}`;
  }

  const areaCode = digits.slice(0, AREA_CODE_DIGITS);
  const subscriber = digits.slice(AREA_CODE_DIGITS);
  const prefixLength = subscriber.length > 8 ? 5 : 4;

  if (subscriber.length <= prefixLength) {
    return `(${areaCode}) ${subscriber}`;
  }

  return `(${areaCode}) ${subscriber.slice(0, prefixLength)}-${subscriber.slice(prefixLength)}`;
}
