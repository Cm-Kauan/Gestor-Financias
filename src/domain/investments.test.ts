import { describe, expect, it } from 'vitest';
import { emptyData } from '../data/seed';
import { annualFeeDue, cardUsage, statementFor, statementToPay } from './cards';
import { allTransactions, oversold, portfolio, positionFor } from './investments';
import { accountBalances, summarizeMonth } from './ledger';
import { foreignToBrl, formatMicro, microToInput, mulDiv, parseMicro, parsePercentToBps } from './money';
import type { CreditCard, InvestmentAsset, InvestmentMove, MarketData, MoveType, Transaction } from './types';
import { validateAsset, validateMove, validateTransaction } from './validation';

const today = '2026-12-19';
const U = 1_000_000;
const market: MarketData = { quotes: { 'B3:PETR4': { priceMicro: 40_690_000, asOf: '2026-12-18T21:00:00.000Z', fetchedAt: '', source: 'brapi' } }, cdi: null };
const petr: InvestmentAsset = { id: 'a', kind: 'acao', name: 'PETR4', ticker: 'PETR4', source: 'manual' };
const cdb: InvestmentAsset = { id: 'c', kind: 'cdi', name: 'CDB', cdiBps: 10_000, source: 'manual' };
let n = 0;
const mv = (type: MoveType, date: string, amountMinor?: number, units?: number, extra: Partial<InvestmentMove> = {}): InvestmentMove => ({
  id: `m${++n}`, assetId: 'a', type, date, amountMinor, quantityMicro: units === undefined ? undefined : Math.round(units * U), source: 'manual', createdAt: String(n).padStart(4, '0'), ...extra,
});

describe('números com 6 casas', () => {
  it('lê quantidades e cotações sem ponto flutuante', () => {
    expect(parseMicro('5,7713')).toBe(5_771_300);
    expect(parseMicro('1.000')).toBe(1000 * U);
    expect(parseMicro('5.771', true)).toBe(5_771_000);
    expect(parseMicro('1.234,5')).toBe(1_234_500_000);
    expect(parseMicro('0')).toBeNull();
    expect(parseMicro('1,1234567')).toBeNull();
    expect(microToInput(5_771_300)).toBe('5,7713');
    expect(formatMicro(40_690_000, 2)).toBe('40,69');
  });
  it('percentuais, incluindo zero', () => {
    expect(parsePercentToBps('3,5')).toBe(350);
    expect(parsePercentToBps('0')).toBe(0);
    expect(parsePercentToBps('abc')).toBeNull();
  });
  it('mulDiv é exato em números grandes', () => {
    expect(mulDiv(999_999_999_999, 6_000_000, 1_000_000)).toBe(5_999_999_999_994);
    expect(mulDiv(1, 1, 2)).toBe(1);
  });
});

describe('posição em unidades', () => {
  const moves = [mv('compra', '2026-01-10', 100_000, 30), mv('compra', '2026-02-10', 50_000, 10), mv('venda', '2026-03-10', 48_000, 10), mv('provento', '2026-04-10', 1_234)];

  it('custo médio, resultado da venda e proventos', () => {
    const p = positionFor(petr, moves, market, today);
    // custo médio 37,50; vendeu 10 por 480,00 -> ganho de 105,00
    expect(p).toMatchObject({ quantityMicro: 30 * U, costMinor: 112_500, realizedMinor: 10_500, incomeMinor: 1_234, valueMinor: 122_070, stale: false, open: true });
  });
  it('desdobramento muda a quantidade, não o custo', () => {
    const p = positionFor(petr, [moves[0]!, mv('quantidade', '2026-02-01', undefined, 60)], market, today);
    expect(p).toMatchObject({ quantityMicro: 60 * U, costMinor: 100_000 });
  });
  it('sem cotação fica sem valor, e o total usa o aplicado', () => {
    const d = { ...emptyData(), investments: [petr], investmentMoves: [moves[0]!] };
    expect(portfolio(d, today)).toMatchObject({ totalMinor: 100_000, unpriced: 1 });
  });
  it('cotação velha é sinalizada', () => {
    expect(positionFor(petr, moves, market, '2026-12-30').stale).toBe(true);
  });
  it('vender tudo zera o custo, sem sobra de centavo', () => {
    const p = positionFor(petr, [mv('compra', '2026-01-01', 10_000, 3), mv('venda', '2026-01-02', 3_000, 1), mv('venda', '2026-01-03', 7_500, 2)], market, today);
    expect(p).toMatchObject({ open: false, costMinor: 0, valueMinor: 0, realizedMinor: 500 });
  });
  it('percebe venda maior que a posição em qualquer momento', () => {
    expect(oversold(moves)).toBe(false);
    expect(oversold([mv('compra', '2026-02-01', 1, 5), mv('venda', '2026-01-01', 1, 5)])).toBe(true);
    expect(oversold([mv('quantidade', '2026-01-01', undefined, 5)])).toBe(true);
  });
});

describe('renda fixa no CDI', () => {
  const on = { assetId: 'c' };
  const rates = { '2026-12-14': 50_000, '2026-12-15': 50_000, '2026-12-16': 50_000 };
  const cdi: MarketData = { quotes: {}, cdi: { from: '2026-12-01', rates } };
  const start = mv('compra', '2026-12-14', 1_000_000, undefined, on);

  it('rende por dia útil desde a aplicação', () => {
    const p = positionFor(cdb, [start], cdi, today);
    expect(p.valueMinor).toBe(Math.round(1_000_000 * 1.0005 ** 3));
    expect(p).toMatchObject({ asOf: '2026-12-16', valueSource: 'bcb', stale: false });
    expect(positionFor({ ...cdb, cdiBps: 20_000 }, [start], cdi, today).valueMinor).toBe(Math.round(1_000_000 * 1.001 ** 3));
  });
  it('a taxa de hoje ainda não rendeu', () => {
    expect(positionFor(cdb, [start], cdi, '2026-12-14').valueMinor).toBe(1_000_000);
  });
  it('sem as taxas do período não inventa valor', () => {
    expect(positionFor(cdb, [start], { quotes: {}, cdi: null }, today).valueMinor).toBeNull();
    expect(positionFor(cdb, [mv('compra', '2026-11-01', 1000, undefined, on)], cdi, today).valueMinor).toBeNull();
  });
  it('saldo informado substitui a estimativa e segue rendendo', () => {
    const p = positionFor(cdb, [start, mv('saldo', '2026-12-15', 1_100_000, undefined, on)], cdi, today);
    expect(p.valueMinor).toBe(Math.round(1_100_000 * 1.0005 ** 2));
    expect(p.costMinor).toBe(1_000_000);
  });
  it('resgate total encerra mesmo se a estimativa diferir do banco', () => {
    const p = positionFor(cdb, [start, mv('venda', '2026-12-17', 1_000_900, undefined, { ...on, closes: true })], cdi, today);
    expect(p).toMatchObject({ open: false, valueMinor: 0, costMinor: 0, realizedMinor: 900 });
  });
});

describe('investimentos e as contas', () => {
  const acc = { accountId: 'acc-corrente' };
  const d = {
    ...emptyData(), investments: [petr],
    investmentMoves: [mv('compra', '2026-12-01', 50_000, 10, acc), mv('venda', '2026-12-05', 30_000, 5, acc), mv('provento', '2026-12-06', 700, undefined, acc), mv('compra', '2026-12-07', 9_999, 1)],
  };
  it('aporte não é gasto, resgate não é receita, provento é receita', () => {
    const txs = allTransactions(d);
    expect(summarizeMonth(txs, '2026-12')).toMatchObject({ expenseMinor: 0, incomeMinor: 700, transferMinor: 0, investedMinor: 20_000 });
    expect(accountBalances(d.accounts, txs).get('acc-corrente')).toBe(-50_000 + 30_000 + 700);
  });
});

describe('validação', () => {
  const d = { ...emptyData(), investments: [petr], investmentMoves: [mv('compra', '2026-12-01', 50_000, 10)] };
  it('código da B3, repetição e % do CDI', () => {
    expect(validateAsset({ kind: 'fii', name: 'x', ticker: 'MXRF11' }, d)).toEqual({});
    expect(validateAsset({ kind: 'acao', name: 'x', ticker: 'PETR4' }, d).ticker).toMatch(/já tem/);
    expect(validateAsset({ kind: 'acao', name: 'x', ticker: '../a' }, d).ticker).toBeDefined();
    expect(validateAsset({ kind: 'cdi', name: 'x', cdiBps: 0 }, d).cdi).toBeDefined();
  });
  it('movimentação: futuro, venda a descoberto e conta não escolhida', () => {
    const base = { assetId: 'a', type: 'venda' as const, date: '2026-12-02', amountMinor: 100, quantityMicro: 5 * U };
    expect(validateMove(base, petr, d, today)).toEqual({});
    expect(validateMove({ ...base, quantityMicro: 11 * U }, petr, d, today).quantity).toMatch(/passariam/);
    expect(validateMove({ ...base, date: '2027-01-01' }, petr, d, today).date).toBeDefined();
    expect(validateMove({ ...base, accountId: '' }, petr, d, today).account).toBeDefined();
  });
});

describe('cartão: estorno, anuidade e compra internacional', () => {
  const card: CreditCard = { id: 'nu', name: 'Cartão', closingDay: 3, dueDay: 10, limitMinor: 100_000, source: 'manual' };
  const tx = (amountMinor: number, statementMonth: string, extra: Partial<Transaction> = {}): Transaction => ({
    id: `t${++n}`, type: 'despesa', amountMinor, currency: 'BRL', occurredAt: `${statementMonth}-01`, description: 'x', cardId: 'nu', statementMonth,
    categoryId: 'cat-mercado', source: 'manual', status: 'confirmado', createdAt: '', updatedAt: '', ...extra,
  });
  const refund = (v: number, m: string) => tx(v, m, { refund: true });

  it('estorno abate a fatura, o gasto do mês e o limite usado', () => {
    const txs = [tx(10_000, '2026-12'), refund(4_000, '2026-12')];
    expect(statementFor(card, '2026-12', txs, '2026-12-05')).toMatchObject({ totalMinor: 6_000, remainingMinor: 6_000, status: 'fechada' });
    expect(summarizeMonth(txs, '2026-12')).toMatchObject({ expenseMinor: 6_000, incomeMinor: 0 });
    expect(cardUsage(card, txs).usedMinor).toBe(6_000);
  });
  it('crédito que sobra passa para as próximas faturas até acabar', () => {
    const txs = [tx(10_000, '2026-10'), refund(25_000, '2026-10'), tx(8_000, '2026-11'), tx(9_000, '2026-12')];
    expect(statementFor(card, '2026-10', txs, today)).toMatchObject({ remainingMinor: 0, creditOutMinor: 15_000, status: 'paga' });
    expect(statementFor(card, '2026-11', txs, today)).toMatchObject({ creditInMinor: 15_000, remainingMinor: 0, creditOutMinor: 7_000 });
    expect(statementFor(card, '2026-12', txs, today)).toMatchObject({ creditInMinor: 7_000, remainingMinor: 2_000 });
    expect(statementToPay(card, txs, today)?.remainingMinor).toBe(2_000);
  });
  it('dívida de uma fatura não é somada à seguinte', () => {
    expect(statementFor(card, '2026-12', [tx(10_000, '2026-11'), tx(5_000, '2026-12')], today)).toMatchObject({ creditInMinor: 0, remainingMinor: 5_000 });
  });
  it('anuidade aparece no mês, some se lançada ou pulada, e não fica para sempre', () => {
    const c = { ...card, annualFee: { amountMinor: 12_000, installments: 3, month: 11, skippedYears: [] as number[] } };
    expect(annualFeeDue(c, [], '2026-10-31')).toBeNull();
    expect(annualFeeDue(c, [], '2026-11-01')).toBe(2026);
    expect(annualFeeDue(c, [], '2027-02-10')).toBe(2026);
    expect(annualFeeDue(c, [], '2027-03-10')).toBeNull();
    expect(annualFeeDue(c, [tx(4_000, '2026-12', { annualFeeYear: 2026 })], today)).toBeNull();
    expect(annualFeeDue({ ...c, annualFee: { ...c.annualFee, skippedYears: [2026] } }, [], today)).toBeNull();
  });
  it('converte com IOF e valida', () => {
    expect(foreignToBrl(2_000, 5_771_300, 350)).toEqual({ baseMinor: 11_543, iofMinor: 404, totalMinor: 11_947 });
    const d = { ...emptyData(), cards: [card] };
    const base = { ...tx(11_947, '2026-12'), foreign: { currency: 'USD' as const, amountMinor: 2_000, rateMicro: 5_771_300, iofBps: 350 } };
    expect(validateTransaction(base, d)).toEqual({});
    expect(validateTransaction({ ...base, foreign: { ...base.foreign, rateMicro: 0 } }, d).foreign).toBeDefined();
    expect(validateTransaction({ ...base, foreign: undefined, refund: true, cardId: undefined, accountId: 'acc-corrente' }, d).account).toBeDefined();
  });
});
