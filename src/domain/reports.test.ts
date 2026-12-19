import { describe, expect, it } from 'vitest';
import { demoData, emptyData } from '../data/seed';
import { allTransactions, portfolio } from './investments';
import { summarizeMonth } from './ledger';
import { buildReport, lastMonths, netWorth, niceTicks, periodOf, reportCsv, shiftPeriod, statementTotals } from './reports';
import type { CreditCard, FinanceData, Transaction } from './types';

const today = '2026-12-19';
const card: CreditCard = { id: 'nu', name: 'Cartão', closingDay: 3, dueDay: 10, source: 'manual' };
let n = 0;
const tx = (type: Transaction['type'], amountMinor: number, occurredAt: string, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${++n}`, type, amountMinor, occurredAt, currency: 'BRL', description: 'x', accountId: 'acc-corrente',
  categoryId: type === 'receita' ? 'cat-salario' : type === 'despesa' ? 'cat-mercado' : undefined,
  source: 'manual', status: 'confirmado', createdAt: String(n).padStart(4, '0'), updatedAt: '', ...extra,
});
const onCard = (statementMonth: string) => ({ accountId: undefined, cardId: 'nu', statementMonth });

describe('períodos do calendário', () => {
  it.each([
    [1, '2026-08', '2026-08', '2026-08', 'agosto de 2026'],
    [3, '2026-08', '2026-07', '2026-09', '3º trimestre de 2026'],
    [6, '2026-06', '2026-01', '2026-06', '1º semestre de 2026'],
    [6, '2026-07', '2026-07', '2026-12', '2º semestre de 2026'],
    [12, '2026-12', '2026-01', '2026-12', '2026'],
  ] as const)('%s mês(es) com %s', (kind, month, from, to, label) => {
    const p = periodOf(kind, month);
    expect([p.months[0], p.months.at(-1), p.label, p.months.length]).toEqual([from, to, label, kind]);
  });
  it('anterior e próximo atravessam o ano', () => {
    expect(shiftPeriod(periodOf(3, '2026-02'), -1).label).toBe('4º trimestre de 2025');
    expect(shiftPeriod(periodOf(12, '2026-02'), 1).label).toBe('2027');
    expect(lastMonths('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
  });
});

describe('relatório', () => {
  const txs = [
    tx('receita', 500_000, '2026-10-05'), tx('despesa', 100_000, '2026-10-06'), tx('despesa', 30_000, '2026-11-06', { categoryId: 'cat-lazer' }),
    tx('despesa', 20_000, '2026-11-10', onCard('2026-12')), tx('despesa', 5_000, '2026-11-11', { ...onCard('2026-12'), refund: true }),
    tx('despesa', 7_000, '2026-12-25'), tx('transferencia', 99_999, '2026-11-01', { toAccountId: 'acc-poupanca' }),
    tx('despesa', 1_234, '2026-11-01', { status: 'em_revisao' }), tx('despesa', 1, '2026-09-30'),
  ];
  const r = buildReport(txs, periodOf(3, '2026-11').months, {}, today);

  it('totais, meses, categorias e o que fica de fora', () => {
    expect(r).toMatchObject({ incomeMinor: 500_000, expenseMinor: 152_000, resultMinor: 348_000, futureExpenseMinor: 7_000, pendingCount: 1 });
    expect(r.byMonth.map((m) => m.expenseMinor)).toEqual([100_000, 45_000, 7_000]);
    expect(r.expenseByCategory.map((c) => [c.categoryId, c.totalMinor])).toEqual([['cat-mercado', 122_000], ['cat-lazer', 30_000]]);
  });
  it('os lançamentos listados somam exatamente o total', () => {
    const sum = r.items.reduce((a, t) => a + (t.type === 'receita' || t.refund ? t.amountMinor : -t.amountMinor), 0);
    expect(sum).toBe(r.resultMinor);
    expect(r.items).toHaveLength(6);
  });
  it('filtros por categoria, conta e cartão', () => {
    const months = periodOf(3, '2026-11').months;
    expect(buildReport(txs, months, { categoryId: 'cat-lazer' }, today).expenseMinor).toBe(30_000);
    expect(buildReport(txs, months, { source: 'card:nu' }, today).expenseMinor).toBe(15_000);
    expect(buildReport(txs, months, { source: 'acc:acc-corrente', categoryId: 'cat-mercado' }, today).expenseMinor).toBe(107_000);
  });
  it('ano = soma dos trimestres = soma dos meses da Visão geral', () => {
    const all = allTransactions(demoData(new Date(2026, 11, 19, 12)));
    const year = buildReport(all, periodOf(12, '2026-01').months, {}, today);
    const quarters = ['2026-01', '2026-04', '2026-07', '2026-10'].map((m) => buildReport(all, periodOf(3, m).months, {}, today));
    expect(quarters.reduce((a, q) => a + q.expenseMinor, 0)).toBe(year.expenseMinor);
    expect(year.byMonth.reduce((a, m) => a + summarizeMonth(all, m.month).expenseMinor, 0)).toBe(year.expenseMinor);
    expect(year.expenseMinor).toBeGreaterThan(0);
  });
  it('faturas somam compras menos estornos', () => {
    expect(statementTotals('nu', txs, ['2026-11', '2026-12'])).toEqual([0, 15_000]);
  });
});

describe('patrimônio', () => {
  const d: FinanceData = {
    ...emptyData(), cards: [card],
    transactions: [
      tx('receita', 500_000, '2026-10-05'),
      // 3 parcelas: a dívida inteira existe desde a compra
      ...[1, 2, 3].map((i) => tx('despesa', 10_000, `2026-${9 + i}-20`, { ...onCard(`2026-${9 + i}`), purchaseId: 'p', installmentIndex: i, installmentCount: 3 })),
      tx('transferencia', 10_000, '2026-11-10', { toCardId: 'nu', statementMonth: '2026-10', categoryId: undefined }),
      tx('despesa', 50_000, '2026-12-25'),
    ],
    investments: [{ id: 'a', kind: 'acao', name: 'A', ticker: 'PETR4', source: 'manual' }],
    investmentMoves: [{ id: 'm', assetId: 'a', type: 'compra', date: '2026-11-15', quantityMicro: 1_000_000, amountMinor: 100_000, accountId: 'acc-corrente', source: 'manual', createdAt: '' }],
  };
  const points = netWorth(d, lastMonths('2027-01', 6), today);

  it('só mostra meses com dados, até hoje', () => {
    expect(points.map((p) => [p.month, p.date])).toEqual([['2026-10', '2026-10-31'], ['2026-11', '2026-11-30'], ['2026-12', today]]);
  });
  it('comprar investimento e pagar fatura não mudam o patrimônio', () => {
    expect(points[0]).toMatchObject({ accountsMinor: 500_000, cardDebtMinor: 30_000, investedMinor: 0, totalMinor: 470_000 });
    expect(points[1]).toMatchObject({ accountsMinor: 390_000, cardDebtMinor: 20_000, investedMinor: 100_000, totalMinor: 470_000 });
  });
  it('lançamento futuro ainda não conta', () => {
    expect(points[2]!.totalMinor).toBe(470_000);
  });
  it('investido hoje bate com a área Investimentos; sem dados, sem pontos', () => {
    const demo = demoData(new Date(2026, 11, 19, 12));
    expect(netWorth(demo, ['2026-12'], today)[0]!.investedMinor).toBe(portfolio(demo, today).costMinor);
    expect(netWorth(emptyData(), ['2026-12'], today)).toEqual([]);
  });
});

describe('planilha e eixo', () => {
  it('CSV escapa texto e neutraliza fórmulas', () => {
    const d = { ...emptyData(), cards: [card] };
    const lines = reportCsv([
      tx('despesa', 123_405, '2026-11-01', { description: '=SOMA(A1); "x"' }),
      tx('receita', 5, '2026-11-02'),
      tx('despesa', 900, '2026-11-03', { ...onCard('2026-12'), refund: true }),
    ], d).split('\r\n');
    expect(lines[0]!.startsWith('\uFEFFData;')).toBe(true);
    expect(lines[1]).toBe(`2026-11-01;"'=SOMA(A1); ""x""";Saída;Mercado;Conta corrente;-1234,05`);
    expect(lines[2]).toBe('2026-11-02;x;Entrada;Salário;Conta corrente;0,05');
    expect(lines[3]).toBe('2026-11-03;x;Estorno;Mercado;Cartão;9,00');
  });
  it('marcas redondas cobrem os dados, inclusive negativos e vazio', () => {
    expect(niceTicks(0, 480_000)).toEqual([0, 200_000, 400_000, 600_000]);
    for (const [a, b] of [[-123_456, 987_654], [0, 0], [450_000, 460_000], [-5_000, -5_000]] as const) {
      const t = niceTicks(a, b);
      expect(t[0]).toBeLessThanOrEqual(a);
      expect(t.at(-1)).toBeGreaterThanOrEqual(b);
      expect(t.length).toBeGreaterThan(1);
      expect(t.length).toBeLessThan(8);
    }
  });
});
