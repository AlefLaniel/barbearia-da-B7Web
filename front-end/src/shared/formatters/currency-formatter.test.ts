import { describe, expect, it } from 'vitest';
import { formatCurrencyFromCents } from './currency-formatter';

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
