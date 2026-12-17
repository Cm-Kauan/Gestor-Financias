import { describe, expect, it } from 'vitest';
import { dueOccurrences, occurrenceDate, pendingOccurrences } from './recurrence';
import type { Recurrence, Transaction } from './types';

const rent: Recurrence = {
  id: 'r-aluguel',
  type: 'despesa',
  amountMinor: 135000,
  description: 'Aluguel',
  accountId: 'cc',
  categoryId: 'moradia',
  dayOfMonth: 7,
  startMonth: '2026-10',
  paused: false,
  skippedMonths: [],
  source: 'manual',
  createdAt: '2026-10-01T00:00:00Z',
};

const confirmed = (month: string): Transaction => ({
  id: `t-${month}`,
  type: 'despesa',
  amountMinor: 135000,
  currency: 'BRL',
  occurredAt: `${month}-07`,
  description: 'Aluguel',
  accountId: 'cc',
  categoryId: 'moradia',
  source: 'manual',
  status: 'confirmado',
  recurrenceId: 'r-aluguel',
  recurrenceMonth: month,
  createdAt: '',
  updatedAt: '',
});

describe('occurrenceDate', () => {
  it('ajusta o dia ao fim de meses curtos', () => {
    expect(occurrenceDate({ dayOfMonth: 31 }, '2026-02')).toBe('2026-02-28');
    expect(occurrenceDate({ dayOfMonth: 31 }, '2024-02')).toBe('2024-02-29');
    expect(occurrenceDate({ dayOfMonth: 31 }, '2026-04')).toBe('2026-04-30');
    expect(occurrenceDate({ dayOfMonth: 5 }, '2026-04')).toBe('2026-04-05');
  });
});

describe('pendingOccurrences', () => {
  it('mostra a ocorrência do mês e diz se já venceu', () => {
    expect(pendingOccurrences([rent], [], '2026-12', '2026-12-16')).toMatchObject([{ date: '2026-12-07', due: true }]);
    expect(pendingOccurrences([rent], [], '2026-12', '2026-12-03')).toMatchObject([{ date: '2026-12-07', due: false }]);
  });

  it('some quando confirmada', () => {
    expect(pendingOccurrences([rent], [confirmed('2026-12')], '2026-12', '2026-12-16')).toEqual([]);
  });

  it('respeita início, fim, pausa e meses pulados', () => {
    expect(pendingOccurrences([rent], [], '2026-09', '2026-12-16')).toEqual([]);
    expect(pendingOccurrences([{ ...rent, endMonth: '2026-11' }], [], '2026-12', '2026-12-16')).toEqual([]);
    expect(pendingOccurrences([{ ...rent, paused: true }], [], '2026-12', '2026-12-16')).toEqual([]);
    expect(pendingOccurrences([{ ...rent, skippedMonths: ['2026-12'] }], [], '2026-12', '2026-12-16')).toEqual([]);
  });
});

describe('dueOccurrences', () => {
  it('junta os meses atrasados, sem incluir o que ainda não chegou', () => {
    const due = dueOccurrences([rent], [confirmed('2026-10')], '2026-12-05');
    // out/26 confirmado; nov/26 atrasado; dez/26 só no dia 7 -> ainda não venceu
    expect(due.map((o) => o.month)).toEqual(['2026-11']);
  });

  it('limita quantos meses olha para trás', () => {
    const old = { ...rent, startMonth: '2020-01' };
    expect(dueOccurrences([old], [], '2026-12-16', 3).map((o) => o.month)).toEqual(['2026-10', '2026-11', '2026-12']);
  });
});
