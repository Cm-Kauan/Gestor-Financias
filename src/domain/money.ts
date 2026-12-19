import type { Currency, ForeignCurrency } from './types';

/**
 * Converte texto digitado (formato brasileiro ou com ponto decimal) em centavos.
 * Nunca passa por ponto flutuante: trabalha com os dígitos da string.
 * Retorna null se o texto não for um valor positivo válido com até 2 casas.
 *
 *   "1.234,56" -> 123456   "1234,5" -> 123450   "12.50" -> 1250   "1.234" -> 123400
 */
export function parseMoneyToMinor(input: string): number | null {
  let s = input.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (s === '') return null;

  if (s.includes(',')) {
    // Vírgula é o separador decimal; pontos são milhares.
    if (!/^\d{1,3}(\.\d{3})*(,\d{0,2})?$|^\d+(,\d{0,2})?$/.test(s)) return null;
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.234" ou "1.234.567": pontos de milhar, sem casas decimais.
    s = s.replace(/\./g, '');
  }

  const m = /^(\d+)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  const whole = m[1]!.replace(/^0+(?=\d)/, '');
  const frac = (m[2] ?? '').padEnd(2, '0');
  if (whole.length > 13) return null; // limite de sanidade, bem abaixo de Number.MAX_SAFE_INTEGER
  const minor = Number(whole) * 100 + Number(frac);
  return minor > 0 ? minor : null;
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Formata centavos para exibição, ex.: 123456 -> "R$ 1.234,56". */
export function formatMinor(minor: number, currency: Currency | ForeignCurrency = 'BRL'): string {
  let f = formatters.get(currency);
  if (!f) {
    f = new Intl.NumberFormat('pt-BR', { style: 'currency', currency });
    formatters.set(currency, f);
  }
  // Divisão só para exibir; os cálculos continuam em centavos inteiros.
  return f.format(minor / 100);
}

/** Centavos -> texto editável no formulário, ex.: 123456 -> "1234,56". */
export function minorToInput(minor: number): string {
  const whole = Math.trunc(minor / 100);
  const frac = String(minor % 100).padStart(2, '0');
  return `${whole},${frac}`;
}

/**
 * Como parseMoneyToMinor, mas aceita zero e sinal de menos (saldos podem ser negativos).
 * "-1.234,56" -> -123456   "0" -> 0   "" -> 0
 */
export function parseSignedMoneyToMinor(input: string): number | null {
  const s = input.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (s === '' || /^[-−]?0+([,.]0{0,2})?$/.test(s)) return 0;
  const negative = /^[-−]/.test(s);
  const v = parseMoneyToMinor(negative ? s.slice(1) : s);
  if (v === null) return null;
  return negative ? -v : v;
}

/** Centavos com sinal -> texto editável, ex.: -123456 -> "-1234,56". */
export function signedMinorToInput(minor: number): string {
  if (minor === 0) return '0,00';
  return (minor < 0 ? '-' : '') + minorToInput(Math.abs(minor));
}

/** a × b ÷ d com inteiros exatos (BigInt), arredondando a metade para cima. Só para valores ≥ 0. */
export function mulDiv(a: number, b: number, d: number): number {
  return Number((BigInt(a) * BigInt(b) * 2n + BigInt(d)) / (2n * BigInt(d)));
}

/**
 * Texto -> milionésimos, com até 6 casas: "5,7713" -> 5771300.
 * Como em dinheiro, "1.000" é mil. Em cotações (dotDecimal), "5.771" é cinco vírgula 771.
 */
export function parseMicro(input: string, dotDecimal = false): number | null {
  let s = input.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (s.includes(',')) {
    if (!/^(\d{1,3}(\.\d{3})+|\d+),\d*$/.test(s)) return null;
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (!dotDecimal && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const m = /^(\d{1,9})(?:\.(\d{0,6}))?$/.exec(s);
  if (!m) return null;
  const v = Number(m[1]) * 1_000_000 + Number((m[2] ?? '').padEnd(6, '0'));
  return v > 0 ? v : null;
}

/** Milionésimos -> texto editável ("5,7713"). */
export function microToInput(micro: number): string {
  const frac = String(micro % 1_000_000).padStart(6, '0').replace(/0+$/, '');
  return `${Math.trunc(micro / 1_000_000)}${frac && `,${frac}`}`;
}

/** Quantidade para exibição: 1500500000 -> "1.500,5". */
export function formatMicro(micro: number, minDecimals = 0): string {
  return (micro / 1_000_000).toLocaleString('pt-BR', { minimumFractionDigits: minDecimals, maximumFractionDigits: 6 });
}

/** Compra internacional em reais: valor × cotação, mais IOF (cada parte arredondada ao centavo). */
export function foreignToBrl(amountMinor: number, rateMicro: number, iofBps: number): { baseMinor: number; iofMinor: number; totalMinor: number } {
  const baseMinor = mulDiv(amountMinor, rateMicro, 1_000_000);
  const iofMinor = mulDiv(baseMinor, iofBps, 10_000);
  return { baseMinor, iofMinor, totalMinor: baseMinor + iofMinor };
}

/** "3,5" (por cento) -> 350. Aceita zero. */
export function parsePercentToBps(input: string): number | null {
  const s = input.trim().replace(/%$/, '').trim();
  if (/^0+([,.]0*)?$/.test(s)) return 0;
  const micro = parseMicro(s, true);
  return micro === null ? null : Math.round(micro / 10_000);
}
export const bpsToInput = (bps: number): string => microToInput(bps * 10_000);
