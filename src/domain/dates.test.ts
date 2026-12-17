import { describe, expect, it } from 'vitest';
import { daysInMonth, formatMonth, isValidIsoDate, shiftMonth, todayIso } from './dates';

describe('datas', () => {
  it('desloca meses atravessando o ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-06', -18)).toBe('2024-12');
  });
  it('respeita ano bissexto', () => {
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2100-02')).toBe(28);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-4-01')).toBe(false);
  });
  it('usa a data local, não UTC', () => {
    // 23h30 do dia 31/12 local continua sendo 31/12.
    expect(todayIso(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31');
  });
  it('escreve o mês por extenso', () => {
    expect(formatMonth('2026-03')).toBe('março de 2026');
  });
});
