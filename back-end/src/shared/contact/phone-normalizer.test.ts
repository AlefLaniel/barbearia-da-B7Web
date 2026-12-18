import { describe, expect, it } from 'vitest';
import { AppError } from '../errors/app-error.js';
import {
  extractPhoneDigits,
  isPhoneLikeSearchTerm,
  isValidPhoneDigitsLength,
  isValidPhoneInput,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
  normalizePhone,
} from './phone-normalizer.js';

describe('phone-normalizer', () => {
  it('deve remover máscaras e manter apenas dígitos para celular e fixo com DDD', () => {
    expect(normalizePhone('(11) 99999-8888')).toBe('11999998888');
    expect(normalizePhone(' (21) 3344-5566 ')).toBe('2133445566');
    expect(normalizePhone('+55 (11) 98877-6655')).toBe('5511988776655');
  });

  it('deve aceitar comprimentos nos limites exatos (mínimo 10 e máximo 15 dígitos)', () => {
    const minPhone = '1'.repeat(MIN_PHONE_DIGITS);
    const maxPhone = '9'.repeat(MAX_PHONE_DIGITS);

    expect(isValidPhoneDigitsLength(minPhone)).toBe(true);
    expect(isValidPhoneDigitsLength(maxPhone)).toBe(true);
    expect(normalizePhone(minPhone)).toBe(minPhone);
    expect(normalizePhone(maxPhone)).toBe(maxPhone);
  });

  it('deve rejeitar telefones com menos de 10 dígitos ou mais de 15 dígitos', () => {
    const tooShort = '(11) 9999-888';
    const tooLong = '+55 (11) 99999-8888-777';

    expect(isValidPhoneInput(tooShort)).toBe(false);
    expect(isValidPhoneInput(tooLong)).toBe(false);

    expect(() => normalizePhone(tooShort)).toThrowError(AppError);
    expect(() => normalizePhone(tooLong)).toThrowError(AppError);

    try {
      normalizePhone(tooShort);
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).statusCode).toBe(400);
      expect((error as AppError).code).toBe('INVALID_PHONE_NUMBER');
    }
  });

  it('deve extrair dígitos e identificar termos compatíveis com busca por telefone', () => {
    expect(extractPhoneDigits('(11) 98888-7777')).toBe('11988887777');
    expect(isPhoneLikeSearchTerm('(11) 98888')).toBe(true);
    expect(isPhoneLikeSearchTerm('9999-8888')).toBe(true);
    expect(isPhoneLikeSearchTerm('joao123@email.com')).toBe(false);
    expect(isPhoneLikeSearchTerm('Cliente 01')).toBe(false);
    expect(isPhoneLikeSearchTerm('   ')).toBe(false);
  });
});
