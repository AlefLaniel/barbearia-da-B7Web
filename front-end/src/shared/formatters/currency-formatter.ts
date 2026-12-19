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

const BRL_INPUT_REGEX = /^(?:R\$\s?)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/**
 * Converte um valor digitado em reais (ex.: "45", "45,5", "R$ 1.250,90") para centavos inteiros.
 * Retorna `null` quando o texto não representa um valor monetário válido não negativo.
 */
export function parseBrlInputToCents(input: string): number | null {
  const match = BRL_INPUT_REGEX.exec(input.trim());
  if (!match) {
    return null;
  }

  const reais = Number((match[1] ?? '0').replace(/\./g, ''));
  const cents = Number((match[2] ?? '0').padEnd(2, '0'));

  return reais * CENTS_PER_BRL_UNIT + cents;
}

/** Converte centavos para o formato editável em campos de formulário (ex.: 4500 -> "45,00"). */
export function formatCentsForInput(amountInCents: number): string {
  return (amountInCents / CENTS_PER_BRL_UNIT).toFixed(2).replace('.', ',');
}
