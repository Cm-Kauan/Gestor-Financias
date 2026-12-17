import type { Currency } from './types';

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
export function formatMinor(minor: number, currency: Currency = 'BRL'): string {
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
