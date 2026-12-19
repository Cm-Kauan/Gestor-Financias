import { dayInMonth, formatMonth, monthOf, shiftMonth } from './dates';
import { allTransactions, positionFor } from './investments';
import { accountBalances, effectiveMinor, summarizeMonth, type CategoryTotal } from './ledger';
import type { FinanceData, IsoDate, Transaction, YearMonth } from './types';

/** Regras de relatórios e gráficos (docs/DECISOES.md D-011). */

/** Meses do período: mês, trimestre, semestre ou ano, sempre do calendário. */
export type PeriodKind = 1 | 3 | 6 | 12;

export interface Period {
  kind: PeriodKind;
  months: YearMonth[];
  label: string;
}

const range = (start: YearMonth, count: number) => Array.from({ length: count }, (_, i) => shiftMonth(start, i));

/** O período do calendário que contém o mês: março no trimestre -> janeiro a março. */
export function periodOf(kind: PeriodKind, month: YearMonth): Period {
  const year = month.slice(0, 4);
  const index = Math.floor((Number(month.slice(5)) - 1) / kind);
  const start = `${year}-${String(index * kind + 1).padStart(2, '0')}`;
  const label = kind === 1 ? formatMonth(start) : kind === 12 ? year : `${index + 1}º ${kind === 3 ? 'trimestre' : 'semestre'} de ${year}`;
  return { kind, months: range(start, kind), label };
}

export const shiftPeriod = (p: Period, delta: number): Period => periodOf(p.kind, shiftMonth(p.months[0]!, delta * p.kind));

/** Os últimos N meses, terminando no mês dado. */
export const lastMonths = (end: YearMonth, count: number): YearMonth[] => range(shiftMonth(end, 1 - count), count);

export interface ReportFilter {
  categoryId?: string;
  /** "acc:<id>" ou "card:<id>". */
  source?: string;
}

const matches = (t: Transaction, f: ReportFilter) =>
  (!f.categoryId || t.categoryId === f.categoryId)
  && (!f.source || f.source === (t.cardId ? `card:${t.cardId}` : `acc:${t.accountId}`));

export interface MonthRow {
  month: YearMonth;
  incomeMinor: number;
  expenseMinor: number;
}

export interface Report {
  incomeMinor: number;
  expenseMinor: number;
  resultMinor: number;
  byMonth: MonthRow[];
  expenseByCategory: CategoryTotal[];
  incomeByCategory: CategoryTotal[];
  /** Exatamente os lançamentos que formam os totais, do mais antigo ao mais novo. */
  items: Transaction[];
  /** Saídas com data depois de hoje (parcelas já compradas), incluídas nos totais. */
  futureExpenseMinor: number;
  /** Em revisão no período: ficam fora dos totais. */
  pendingCount: number;
}

export function buildReport(txs: Transaction[], months: YearMonth[], filter: ReportFilter, today: IsoDate): Report {
  const wanted = new Set(months);
  const inPeriod = txs.filter((t) => t.type !== 'transferencia' && wanted.has(monthOf(t.occurredAt)) && matches(t, filter));
  const items = inPeriod.filter((t) => t.status === 'confirmado')
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.createdAt.localeCompare(b.createdAt));
  const byMonth: MonthRow[] = [];
  const merge = (into: Map<string | undefined, CategoryTotal>, list: CategoryTotal[]) => {
    for (const c of list) {
      const cur = into.get(c.categoryId);
      into.set(c.categoryId, cur ? { ...cur, totalMinor: cur.totalMinor + c.totalMinor, count: cur.count + c.count } : c);
    }
  };
  const expenses = new Map<string | undefined, CategoryTotal>();
  const incomes = new Map<string | undefined, CategoryTotal>();
  for (const month of months) {
    // Mesma conta da Visão geral, para os números nunca divergirem entre telas.
    const s = summarizeMonth(items, month);
    byMonth.push({ month, incomeMinor: s.incomeMinor, expenseMinor: s.expenseMinor });
    merge(expenses, s.expenseByCategory);
    merge(incomes, s.incomeByCategory);
  }
  const ranked = (m: Map<string | undefined, CategoryTotal>) => [...m.values()].sort((a, b) => b.totalMinor - a.totalMinor);
  const incomeMinor = byMonth.reduce((a, m) => a + m.incomeMinor, 0);
  const expenseMinor = byMonth.reduce((a, m) => a + m.expenseMinor, 0);
  return {
    incomeMinor, expenseMinor, resultMinor: incomeMinor - expenseMinor, byMonth, items,
    expenseByCategory: ranked(expenses),
    incomeByCategory: ranked(incomes),
    futureExpenseMinor: items.filter((t) => t.type === 'despesa' && t.occurredAt > today).reduce((a, t) => a + effectiveMinor(t), 0),
    pendingCount: inPeriod.length - items.length,
  };
}

/** Compras menos estornos de cada fatura, pelo mês em que ela fecha. */
export function statementTotals(cardId: string, txs: Transaction[], months: YearMonth[]): number[] {
  return months.map((month) => txs
    .filter((t) => t.cardId === cardId && t.statementMonth === month && t.type === 'despesa' && t.status === 'confirmado')
    .reduce((a, t) => a + effectiveMinor(t), 0));
}

export interface NetWorthPoint {
  month: YearMonth;
  /** Fim do mês, ou hoje no mês atual. */
  date: IsoDate;
  accountsMinor: number;
  /** Valor APLICADO (custo): o app não tem preços antigos para reavaliar o passado. */
  investedMinor: number;
  /** Tudo que se deve no cartão, com as parcelas futuras do que já foi comprado. */
  cardDebtMinor: number;
  totalMinor: number;
}

/** Patrimônio no fim de cada mês. Não inclui meses antes do primeiro registro nem depois do atual. */
export function netWorth(data: FinanceData, months: YearMonth[], today: IsoDate): NetWorthPoint[] {
  const txs = allTransactions(data).filter((t) => t.status === 'confirmado');
  const dates = [...txs.map((t) => t.occurredAt), ...data.investmentMoves.map((m) => m.date)].sort();
  if (dates.length === 0) return [];
  const firstMonth = monthOf(dates[0]!);
  // Uma parcela futura já é dívida desde o dia da compra (a data da 1ª parcela).
  const boughtAt = new Map<string, IsoDate>();
  for (const t of txs) {
    if (!t.purchaseId) continue;
    const cur = boughtAt.get(t.purchaseId);
    if (!cur || t.occurredAt < cur) boughtAt.set(t.purchaseId, t.occurredAt);
  }
  return months.filter((m) => m >= firstMonth && m <= monthOf(today)).map((month) => {
    const end = dayInMonth(month, 31);
    const date = end < today ? end : today;
    const balances = accountBalances(data.accounts, txs.filter((t) => t.occurredAt <= date));
    const accountsMinor = [...balances.values()].reduce((a, v) => a + v, 0);
    let cardDebtMinor = 0;
    for (const t of txs) {
      if (t.cardId && t.type === 'despesa' && (boughtAt.get(t.purchaseId ?? '') ?? t.occurredAt) <= date) cardDebtMinor += effectiveMinor(t);
      else if (t.toCardId && t.occurredAt <= date) cardDebtMinor -= t.amountMinor;
    }
    const investedMinor = data.investments.reduce((a, x) => a + positionFor(x, data.investmentMoves, data.market, date).costMinor, 0);
    return { month, date, accountsMinor, investedMinor, cardDebtMinor, totalMinor: accountsMinor + investedMinor - cardDebtMinor };
  });
}

/** Planilha dos lançamentos do relatório, no formato que o Excel em português abre direto. */
export function reportCsv(items: Transaction[], data: FinanceData): string {
  const name = (list: { id: string; name: string }[], id?: string) => list.find((x) => x.id === id)?.name ?? '';
  const cell = (s: string) => {
    // Texto que começa com = + - @ viraria fórmula na planilha.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const money = (minor: number) => {
    const abs = Math.abs(minor);
    return `${minor < 0 ? '-' : ''}${Math.trunc(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
  };
  const rows = items.map((t) => [
    t.occurredAt,
    cell(t.description),
    t.refund ? 'Estorno' : t.type === 'receita' ? 'Entrada' : 'Saída',
    cell(name(data.categories, t.categoryId) || 'Sem categoria'),
    cell(t.cardId ? name(data.cards, t.cardId) : name(data.accounts, t.accountId)),
    money(t.type === 'receita' ? t.amountMinor : -effectiveMinor(t)),
  ].join(';'));
  return `\uFEFF${['Data;Descrição;Tipo;Categoria;Conta ou cartão;Valor (R$)', ...rows].join('\r\n')}\r\n`;
}

/** Marcas redondas para o eixo, cobrindo de min a max (em centavos). */
export function niceTicks(min: number, max: number, target = 4): number[] {
  const span = max - min || Math.abs(max) || 10_000;
  const raw = span / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(100, pow * ([1, 2, 5, 10].find((k) => k * pow >= raw) ?? 10));
  const first = Math.floor(min / step);
  const last = Math.max(first + 1, Math.ceil(max / step));
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}
