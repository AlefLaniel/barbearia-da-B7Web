const CENTS_PER_BRL_UNIT = 100;

const brlNumberFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/**
 * Converte um valor inteiro em centavos para moeda brasileira formatada (BRL).
 * Exemplo: 4500 -> "R$ 45,00"
 */
export function formatCurrencyFromCents(amountInCents: number): string {
  if (!Number.isFinite(amountInCents) || !Number.isInteger(amountInCents)) {
    throw new RangeError(
      'O valor monetário em centavos deve ser um número inteiro finito.',
    );
  }

  const normalizedCents = Object.is(amountInCents, -0) ? 0 : amountInCents;
  const amountInReais = normalizedCents / CENTS_PER_BRL_UNIT;

  return brlNumberFormatter.format(amountInReais).replace(/\u00a0/g, ' ');
}
