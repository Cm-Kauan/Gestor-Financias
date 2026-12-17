import { describe, expect, it } from 'vitest';
import {
  cardUsage, cycleFor, planInstallments, splitInstallments, statementFor, statementMonthForDate, statementToPay, upcomingStatements,
} from './cards';
import { accountBalances, summarizeMonth } from './ledger';
import type { Account, CreditCard, Transaction } from './types';

const card: CreditCard = { id: 'nu', name: 'Cartão', closingDay: 3, dueDay: 10, limitMinor: 500000, source: 'manual' };

describe('ciclo da fatura', () => {
  it('vence no mesmo mês quando o vencimento é depois do fechamento', () => {
    expect(cycleFor(card, '2027-01')).toEqual({
      month: '2027-01', periodStart: '2026-12-03', periodEnd: '2027-01-02', closingDate: '2027-01-03', dueDate: '2027-01-10',
    });
  });
  it('vence no mês seguinte quando o vencimento é antes do fechamento', () => {
    expect(cycleFor({ closingDay: 25, dueDay: 5 }, '2026-12').dueDate).toBe('2027-01-05');
  });
  it('fechamento dia 31 vira o último dia em meses curtos', () => {
    const c = cycleFor({ closingDay: 31, dueDay: 8 }, '2026-02');
    expect(c.closingDate).toBe('2026-02-28');
    expect(c.periodStart).toBe('2026-01-31');
    expect(c.dueDate).toBe('2026-03-08');
  });
});

describe('em qual fatura cai a compra', () => {
  it.each([
    ['2026-12-02', '2026-12'], // véspera do fechamento: fatura de dezembro
    ['2026-12-03', '2027-01'], // no dia do fechamento: já é a próxima ("melhor dia de compra")
    ['2026-12-31', '2027-01'],
    ['2027-01-01', '2027-01'],
  ])('%s -> %s', (date, month) => {
    expect(statementMonthForDate(card, date)).toBe(month);
  });
});

describe('parcelas', () => {
  it('a soma das parcelas é exatamente o valor da compra', () => {
    expect(splitInstallments(100000, 3)).toEqual([33334, 33333, 33333]);
    expect(splitInstallments(1, 3)).toEqual([1, 0, 0]);
    for (const [total, n] of [[359990, 10], [12345, 7], [99, 12]] as const) {
      expect(splitInstallments(total, n).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
  it('cada parcela vai para a fatura seguinte', () => {
    const plan = planInstallments(card, 360000, '2026-11-20', 3);
    expect(plan.map((p) => [p.index, p.statementMonth, p.occurredAt, p.amountMinor])).toEqual([
      [1, '2026-12', '2026-11-20', 120000],
      [2, '2027-01', '2026-12-20', 120000],
      [3, '2027-02', '2027-01-20', 120000],
    ]);
  });
  it('compra no dia 31 não pula mês nas parcelas', () => {
    const plan = planInstallments({ closingDay: 10, dueDay: 17 }, 30000, '2027-01-31', 3);
    expect(plan.map((p) => p.occurredAt)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    expect(plan.map((p) => p.statementMonth)).toEqual(['2027-02', '2027-03', '2027-04']);
  });
});

let seq = 0;
const purchase = (amountMinor: number, occurredAt: string, statementMonth: string, extra: Partial<Transaction> = {}): Transaction => ({
  id: `p${++seq}`, type: 'despesa', amountMinor, currency: 'BRL', occurredAt, description: 'compra', cardId: 'nu', statementMonth,
  categoryId: 'mercado', source: 'manual', status: 'confirmado', createdAt: '', updatedAt: '', ...extra,
});
const payment = (amountMinor: number, occurredAt: string, statementMonth: string): Transaction => ({
  id: `pg${++seq}`, type: 'transferencia', amountMinor, currency: 'BRL', occurredAt, description: 'Pagamento', accountId: 'cc',
  toCardId: 'nu', statementMonth, source: 'manual', status: 'confirmado', createdAt: '', updatedAt: '',
});

describe('fatura', () => {
  const txs = [
    purchase(10000, '2026-11-05', '2026-12'),
    purchase(25000, '2026-11-28', '2026-12'),
    purchase(4000, '2026-12-05', '2027-01'),
  ];

  it('soma só as compras daquela fatura', () => {
    const s = statementFor(card, '2026-12', txs, '2026-12-01');
    expect(s.totalMinor).toBe(35000);
    expect(s.items).toHaveLength(2);
    expect(s.status).toBe('aberta');
  });

  it.each([
    ['2026-12-05', [], 'fechada'],
    ['2026-12-05', [payment(15000, '2026-12-05', '2026-12')], 'parcial'],
    ['2026-12-11', [payment(15000, '2026-12-05', '2026-12')], 'vencida'],
    ['2026-12-11', [payment(35000, '2026-12-10', '2026-12')], 'paga'],
  ] as const)('em %s com pagamentos -> %s', (today, pays, status) => {
    const s = statementFor(card, '2026-12', [...txs, ...pays], today);
    expect(s.status).toBe(status);
    expect(s.remainingMinor).toBe(Math.max(0, 35000 - pays.reduce((a, p) => a + p.amountMinor, 0)));
  });

  it('fatura a pagar é a mais antiga fechada com saldo', () => {
    expect(statementToPay(card, txs, '2026-12-05')?.cycle.month).toBe('2026-12');
    expect(statementToPay(card, [...txs, payment(35000, '2026-12-10', '2026-12')], '2026-12-15')).toBeNull();
  });

  it('limite: parcelas futuras ocupam, pagamento libera', () => {
    expect(cardUsage(card, txs)).toEqual({ usedMinor: 39000, availableMinor: 461000 });
    expect(cardUsage(card, [...txs, payment(35000, '2026-12-10', '2026-12')]).availableMinor).toBe(496000);
    expect(cardUsage({ ...card, limitMinor: undefined }, txs).availableMinor).toBeUndefined();
  });

  it('próximas faturas mostram parcelas já comprometidas', () => {
    const parcels = planInstallments(card, 30000, '2026-12-10', 3).map((p) =>
      purchase(p.amountMinor, p.occurredAt, p.statementMonth, { purchaseId: 'x', installmentIndex: p.index, installmentCount: p.count }));
    expect(upcomingStatements(card, parcels, '2026-12-16').map((u) => [u.month, u.totalMinor, u.dueDate])).toEqual([
      ['2027-02', 10000, '2027-02-10'],
      ['2027-03', 10000, '2027-03-10'],
    ]);
  });
});

describe('cartão não conta duas vezes', () => {
  const accounts: Account[] = [{ id: 'cc', name: 'Corrente', kind: 'corrente', currency: 'BRL', openingBalanceMinor: 100000 }];
  const txs = [purchase(35000, '2026-11-28', '2026-12'), payment(35000, '2026-12-10', '2026-12')];

  it('a compra é a despesa (no mês da compra); o pagamento não é despesa', () => {
    expect(summarizeMonth(txs, '2026-11').expenseMinor).toBe(35000);
    const dec = summarizeMonth(txs, '2026-12');
    expect(dec.expenseMinor).toBe(0);
    expect(dec.cardPaymentMinor).toBe(35000);
    expect(dec.transferMinor).toBe(0);
  });

  it('a conta só muda quando a fatura é paga', () => {
    expect(accountBalances(accounts, [txs[0]!]).get('cc')).toBe(100000);
    expect(accountBalances(accounts, txs).get('cc')).toBe(65000);
  });
});
