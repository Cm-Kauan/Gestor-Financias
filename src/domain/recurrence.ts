import { daysInMonth, monthOf, shiftMonth } from './dates';
import type { IsoDate, Recurrence, Transaction, YearMonth } from './types';

export interface Occurrence {
  recurrence: Recurrence;
  month: YearMonth;
  date: IsoDate;
  /** true quando a data já chegou; false = ainda previsto para este mês. */
  due: boolean;
}

/** Data da ocorrência no mês; dia 31 vira 30 ou 28/29 em meses mais curtos. */
export function occurrenceDate(r: Pick<Recurrence, 'dayOfMonth'>, month: YearMonth): IsoDate {
  const day = Math.min(Math.max(1, Math.trunc(r.dayOfMonth)), daysInMonth(month));
  return `${month}-${String(day).padStart(2, '0')}`;
}

function isActiveIn(r: Recurrence, month: YearMonth): boolean {
  return !r.paused && month >= r.startMonth && (!r.endMonth || month <= r.endMonth) && !r.skippedMonths.includes(month);
}

function confirmedKeys(txs: Transaction[]): Set<string> {
  return new Set(txs.filter((t) => t.recurrenceId && t.recurrenceMonth).map((t) => `${t.recurrenceId}|${t.recurrenceMonth}`));
}

/** Ocorrências do mês que ainda não foram confirmadas nem puladas. */
export function pendingOccurrences(recs: Recurrence[], txs: Transaction[], month: YearMonth, today: IsoDate): Occurrence[] {
  const done = confirmedKeys(txs);
  return recs
    .filter((r) => isActiveIn(r, month) && !done.has(`${r.id}|${month}`))
    .map((r) => {
      const date = occurrenceDate(r, month);
      return { recurrence: r, month, date, due: date <= today };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Todas as ocorrências cuja data já chegou e que esperam confirmação, de qualquer mês.
 * Olha no máximo `maxMonths` para trás, para uma recorrência antiga não gerar uma lista sem fim.
 */
export function dueOccurrences(recs: Recurrence[], txs: Transaction[], today: IsoDate, maxMonths = 12): Occurrence[] {
  const current = monthOf(today);
  const out: Occurrence[] = [];
  for (let back = maxMonths - 1; back >= 0; back--) {
    const month = shiftMonth(current, -back);
    out.push(...pendingOccurrences(recs, txs, month, today).filter((o) => o.due));
  }
  return out;
}
