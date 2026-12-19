import { describe, expect, it } from 'vitest';
import {
  formatCentsForInput,
  formatCurrencyFromCents,
  parseBrlInputToCents,
} from './currency-formatter';

describe('formatCurrencyFromCents', () => {
  it('converte valores inteiros em centavos para moeda BRL formatada', () => {
    expect(formatCurrencyFromCents(4500)).toBe('R$ 45,00');
    expect(formatCurrencyFromCents(50)).toBe('R$ 0,50');
    expect(formatCurrencyFromCents(125090)).toBe('R$ 1.250,90');
  });

  it('formata zero e zero negativo como R$ 0,00', () => {
    expect(formatCurrencyFromCents(0)).toBe('R$ 0,00');
    expect(formatCurrencyFromCents(-0)).toBe('R$ 0,00');
  });

  it('formata valores negativos preservando o sinal', () => {
    expect(formatCurrencyFromCents(-3500)).toBe('-R$ 35,00');
  });

  it('lança RangeError para valores decimais, NaN ou infinitos', () => {
    expect(() => formatCurrencyFromCents(45.5)).toThrow(RangeError);
    expect(() => formatCurrencyFromCents(Number.NaN)).toThrow(RangeError);
    expect(() => formatCurrencyFromCents(Number.POSITIVE_INFINITY)).toThrow(
      RangeError,
    );
  });
});

describe('parseBrlInputToCents', () => {
  it('converte entradas amigáveis em reais para centavos inteiros', () => {
    expect(parseBrlInputToCents('45')).toBe(4500);
    expect(parseBrlInputToCents('45,5')).toBe(4550);
    expect(parseBrlInputToCents('R$ 1.250,90')).toBe(125090);
    expect(parseBrlInputToCents(' 0,99 ')).toBe(99);
  });

  it('retorna null para entradas inválidas', () => {
    expect(parseBrlInputToCents('')).toBeNull();
    expect(parseBrlInputToCents('-10')).toBeNull();
    expect(parseBrlInputToCents('12,345')).toBeNull();
    expect(parseBrlInputToCents('abc')).toBeNull();
  });
});

describe('formatCentsForInput', () => {
  it('formata centavos para edição em campo de texto', () => {
    expect(formatCentsForInput(4500)).toBe('45,00');
    expect(formatCentsForInput(99)).toBe('0,99');
  });
});
