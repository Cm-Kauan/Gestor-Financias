import { describe, expect, it } from 'vitest';
import type { FinanceData, Transaction } from './types';
import { validateCard, validateTransaction } from './validation';

const data: FinanceData = {
  accounts: [{ id: 'cc', name: 'Corrente', kind: 'corrente', currency: 'BRL', openingBalanceMinor: 0 }],
  categories: [{ id: 'mer', name: 'Mercado', kind: 'despesa' }, { id: 'sal', name: 'Salário', kind: 'receita' }],
  transactions: [],
  recurrences: [],
  cards: [{ id: 'nu', name: 'Nubank', closingDay: 3, dueDay: 10, source: 'manual' }],
  investments: [],
  investmentMoves: [],
  market: { quotes: {}, cdi: null },
};
type Draft = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;
const base: Draft = {
  type: 'despesa', amountMinor: 1000, currency: 'BRL', occurredAt: '2026-12-16', description: 'x',
  accountId: 'cc', categoryId: 'mer', source: 'manual', status: 'confirmado',
};

describe('validateTransaction com cartão', () => {
  it('aceita compra parcelada no cartão sem conta', () => {
    expect(validateTransaction({ ...base, accountId: undefined, cardId: 'nu', installmentCount: 10 }, data)).toEqual({});
  });
  it('recusa cartão em entrada, cartão inexistente e parcelas demais', () => {
    expect(validateTransaction({ ...base, type: 'receita', categoryId: 'sal', accountId: undefined, cardId: 'nu' }, data).account).toBeDefined();
    expect(validateTransaction({ ...base, accountId: undefined, cardId: 'x' }, data).account).toBeDefined();
    expect(validateTransaction({ ...base, accountId: undefined, cardId: 'nu', installmentCount: 49 }, data).installments).toBeDefined();
    expect(validateTransaction({ ...base, amountMinor: 5, accountId: undefined, cardId: 'nu', installmentCount: 10 }, data).installments).toBeDefined();
  });
  it('pagamento de fatura: transferência da conta para o cartão', () => {
    expect(validateTransaction({ ...base, type: 'transferencia', categoryId: undefined, toCardId: 'nu' }, data)).toEqual({});
  });
});

describe('validateCard', () => {
  it('confere nome, dias e limite', () => {
    expect(validateCard({ name: 'Inter', closingDay: 25, dueDay: 5 }, data)).toEqual({});
    const e = validateCard({ name: 'nubank', closingDay: 0, dueDay: 0, limitMinor: -1, payFromAccountId: 'x' }, data);
    expect(Object.keys(e).sort()).toEqual(['closingDay', 'dueDay', 'limit', 'name', 'payFrom']);
    expect(validateCard({ name: 'Nubank', closingDay: 3, dueDay: 10 }, data, 'nu')).toEqual({});
    expect(validateCard({ name: 'X', closingDay: 10, dueDay: 10 }, data).dueDay).toMatch(/outro dia/);
  });
});
