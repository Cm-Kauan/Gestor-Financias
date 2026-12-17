import { describe, expect, it } from 'vitest';
import { accountBalances, summarizeMonth } from './ledger';
import type { Account, Transaction } from './types';

const accounts: Account[] = [
  { id: 'cc', name: 'Corrente', kind: 'corrente', currency: 'BRL', openingBalanceMinor: 0 },
  { id: 'pp', name: 'Poupança', kind: 'poupanca', currency: 'BRL', openingBalanceMinor: 0 },
];

let n = 0;
function tx(p: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor' | 'occurredAt'>): Transaction {
  n += 1;
  return {
    id: `t${n}`,
    currency: 'BRL',
    description: 'x',
    accountId: 'cc',
    source: 'manual',
    status: 'confirmado',
    createdAt: `2026-01-01T00:00:0${n % 10}Z`,
    updatedAt: '2026-01-01T00:00:00Z',
    ...p,
  };
}

const data: Transaction[] = [
  tx({ type: 'receita', amountMinor: 500000, occurredAt: '2026-03-05', categoryId: 'salario' }),
  tx({ type: 'despesa', amountMinor: 150000, occurredAt: '2026-03-10', categoryId: 'moradia' }),
  tx({ type: 'despesa', amountMinor: 30000, occurredAt: '2026-03-12', categoryId: 'mercado' }),
  tx({ type: 'despesa', amountMinor: 20000, occurredAt: '2026-03-28', categoryId: 'mercado' }),
  tx({ type: 'transferencia', amountMinor: 100000, occurredAt: '2026-03-15', toAccountId: 'pp' }),
  tx({ type: 'despesa', amountMinor: 99999, occurredAt: '2026-03-20', categoryId: 'mercado', status: 'em_revisao' }),
  tx({ type: 'despesa', amountMinor: 7000, occurredAt: '2026-04-01', categoryId: 'mercado' }),
  tx({ type: 'despesa', amountMinor: 1000, occurredAt: '2026-02-28', categoryId: 'mercado' }),
];

describe('summarizeMonth', () => {
  const s = summarizeMonth(data, '2026-03');

  it('soma só o mês pedido', () => {
    expect(s.incomeMinor).toBe(500000);
    expect(s.expenseMinor).toBe(200000);
    expect(s.resultMinor).toBe(300000);
  });

  it('transferência não vira receita nem despesa', () => {
    expect(s.transferMinor).toBe(100000);
    expect(s.incomeMinor + s.expenseMinor).toBe(700000);
  });

  it('lançamento em revisão fica fora dos totais, mas é contado', () => {
    expect(s.pendingCount).toBe(1);
    expect(s.count).toBe(6);
  });

  it('agrupa despesas por categoria, da maior para a menor', () => {
    expect(s.expenseByCategory).toEqual([
      { categoryId: 'moradia', totalMinor: 150000, count: 1 },
      { categoryId: 'mercado', totalMinor: 50000, count: 2 },
    ]);
  });

  it('soma das categorias reconcilia com o total', () => {
    const sum = s.expenseByCategory.reduce((a, c) => a + c.totalMinor, 0);
    expect(sum).toBe(s.expenseMinor);
  });

  it('mês sem lançamentos dá zero', () => {
    const empty = summarizeMonth(data, '2025-01');
    expect(empty).toMatchObject({ incomeMinor: 0, expenseMinor: 0, resultMinor: 0, count: 0 });
    expect(empty.expenseByCategory).toEqual([]);
  });
});

describe('accountBalances', () => {
  it('transferência move dinheiro sem mudar o total', () => {
    const b = accountBalances(accounts, data);
    // 5000 - 1500 - 300 - 200 - 70 - 10 - 1000(transf) = 1920,00 na corrente
    expect(b.get('cc')).toBe(192000);
    expect(b.get('pp')).toBe(100000);
    const total = [...b.values()].reduce((a, v) => a + v, 0);
    expect(total).toBe(500000 - 150000 - 30000 - 20000 - 7000 - 1000);
  });
});

describe('saldo inicial', () => {
  it('soma o saldo inicial (inclusive negativo) aos lançamentos', () => {
    const withOpening: Account[] = [
      { ...accounts[0]!, openingBalanceMinor: 25000 },
      { ...accounts[1]!, openingBalanceMinor: -5000 },
    ];
    const b = accountBalances(withOpening, data);
    expect(b.get('cc')).toBe(192000 + 25000);
    expect(b.get('pp')).toBe(100000 - 5000);
  });
});
