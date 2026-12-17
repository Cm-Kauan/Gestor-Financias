import { describe, expect, it } from 'vitest';
import { addDays, addMonthsClamped, dayInMonth, daysInMonth, formatMonth, formatMonthShort, isValidIsoDate, shiftMonth, todayIso } from './dates';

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

describe('datas para cartões', () => {
  it('ajusta o dia ao mês', () => {
    expect(dayInMonth('2026-02', 31)).toBe('2026-02-28');
    expect(dayInMonth('2024-02', 30)).toBe('2024-02-29');
    expect(dayInMonth('2026-03', 3)).toBe('2026-03-03');
  });
  it('soma dias atravessando mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
  });
  it('soma meses sem pular para o mês seguinte', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsClamped('2026-01-31', 2)).toBe('2026-03-31');
    expect(addMonthsClamped('2026-11-15', 3)).toBe('2027-02-15');
  });
  it('mês abreviado', () => {
    expect(formatMonthShort('2027-01')).toBe('jan/2027');
  });
});
