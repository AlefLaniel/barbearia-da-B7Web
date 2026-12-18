import { describe, expect, it } from 'vitest';
import { extractPhoneDigits, formatPhoneInput } from './phone-formatter';

describe('formatPhoneInput', () => {
  it.each([
    ['', ''],
    ['1', '(1'],
    ['11', '(11'],
    ['1199', '(11) 99'],
    ['1133334444', '(11) 3333-4444'],
    ['11999998888', '(11) 99999-8888'],
    ['(11) 99999-8888', '(11) 99999-8888'],
    ['5511999998888', '5511999998888'],
  ])('formata "%s" como "%s"', (input, expected) => {
    expect(formatPhoneInput(input)).toBe(expected);
  });

  it('limita a 15 dígitos', () => {
    expect(formatPhoneInput('1234567890123456789')).toBe('123456789012345');
  });
});

describe('extractPhoneDigits', () => {
  it('remove tudo que não for dígito', () => {
    expect(extractPhoneDigits('(11) 99999-8888')).toBe('11999998888');
  });
});
