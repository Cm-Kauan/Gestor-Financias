import type { IsoDate, YearMonth } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Data local de hoje em AAAA-MM-DD (não usa UTC, para não "voltar um dia" à noite). */
export function todayIso(now: Date = new Date()): IsoDate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function monthOf(date: IsoDate): YearMonth {
  return date.slice(0, 7);
}

export function shiftMonth(ym: YearMonth, delta: number): YearMonth {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** Dias no mês, respeitando ano bissexto. */
export function daysInMonth(ym: YearMonth): number {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(y, m, 0).getDate();
}

export function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const month = Number(m[2]);
  const day = Number(m[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(`${m[1]}-${m[2]}`);
}

const monthNames = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export function formatMonth(ym: YearMonth): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return `${monthNames[m - 1]} de ${y}`;
}

export function formatDate(date: IsoDate): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** Dia do mês, ajustado ao último dia quando o mês é mais curto (31 -> 30, 28 ou 29). */
export function dayInMonth(ym: YearMonth, day: number): IsoDate {
  const d = Math.min(Math.max(1, Math.trunc(day)), daysInMonth(ym));
  return `${ym}-${pad(d)}`;
}

/** Soma dias a uma data (calendário puro, sem fuso). */
export function addDays(date: IsoDate, delta: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + delta));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Soma meses mantendo o dia, ajustado ao fim do mês: 31/01 + 1 mês = 28/02 (ou 29). */
export function addMonthsClamped(date: IsoDate, months: number): IsoDate {
  return dayInMonth(shiftMonth(monthOf(date), months), Number(date.slice(8, 10)));
}

const shortMonths = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2027-01" -> "jan/2027" */
export function formatMonthShort(ym: YearMonth): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return `${shortMonths[m - 1]}/${y}`;
}
