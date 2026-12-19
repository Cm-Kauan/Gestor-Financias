import { describe, expect, it } from 'vitest';
import { exportJson, parseBackup } from './backup';
import { demoData } from './seed';
import { migrate, SCHEMA_VERSION } from './storage';

const now = new Date(2026, 11, 16, 12, 0);

describe('migrate', () => {
  it('leva dados v1 para a versão atual', () => {
    const v1 = {
      accounts: [{ id: 'a', name: 'Conta', kind: 'corrente', currency: 'BRL' }],
      categories: [],
      transactions: [],
    };
    const d = migrate({ schemaVersion: 1, data: v1 });
    expect(d.accounts[0]!.openingBalanceMinor).toBe(0);
    expect(d.recurrences).toEqual([]);
    expect(d.cards).toEqual([]);
    expect(d.investments).toEqual([]);
    expect(d.market).toEqual({ quotes: {}, cdi: null });
  });
  it('recusa versão mais nova que o app', () => {
    expect(() => migrate({ schemaVersion: SCHEMA_VERSION + 1, data: {} })).toThrow(/mais nova/);
  });
});

describe('parseBackup', () => {
  const data = demoData(now);

  it('aceita o que o próprio app exporta, sem perder nada', () => {
    const r = parseBackup(exportJson(data, now));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toEqual(data);
      expect(r.exportedAt).toBe(now.toISOString());
    }
  });

  it('aceita cópia antiga (v1) e migra', () => {
    const v1 = {
      app: 'controle-financeiro',
      schemaVersion: 1,
      data: {
        accounts: [{ id: 'a', name: 'Conta', kind: 'corrente', currency: 'BRL' }],
        categories: [{ id: 'c', name: 'Mercado', kind: 'despesa' }],
        transactions: [{ id: 't', type: 'despesa', amountMinor: 100, currency: 'BRL', occurredAt: '2026-01-02', description: 'x', accountId: 'a', categoryId: 'c', source: 'manual', status: 'confirmado', createdAt: '', updatedAt: '' }],
      },
    };
    const r = parseBackup(JSON.stringify(v1));
    expect(r.ok).toBe(true);
  });

  it.each([
    ['não é JSON', '{oops', /JSON válido/],
    ['é de outro app', JSON.stringify({ app: 'outro', schemaVersion: 1, data: {} }), /não é uma cópia/],
  ])('recusa quando %s', (_label, text, msg) => {
    const r = parseBackup(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
  });

  it('recusa valor quebrado, conta inexistente e id repetido', () => {
    const base = JSON.parse(exportJson(data, now));
    const broken = (mutate: (d: typeof base) => void) => {
      const copy = structuredClone(base);
      mutate(copy);
      return parseBackup(JSON.stringify(copy));
    };
    expect(broken((d) => { d.data.transactions[0].amountMinor = 12.5; }).ok).toBe(false);
    expect(broken((d) => { d.data.transactions[0].accountId = 'nao-existe'; }).ok).toBe(false);
    expect(broken((d) => { d.data.transactions[1].id = d.data.transactions[0].id; }).ok).toBe(false);
    expect(broken((d) => { d.data.transactions[0].occurredAt = '2026-02-30'; }).ok).toBe(false);
    expect(broken((d) => { d.data.investmentMoves[0].assetId = 'nao-existe'; }).ok).toBe(false);
    expect(broken((d) => { d.data.investmentMoves[0].quantityMicro = 1.5; }).ok).toBe(false);
    expect(broken((d) => { d.data.market.quotes['B3:PETR4'].priceMicro = -1; }).ok).toBe(false);
    expect(broken((d) => { d.data.market.cdi = { from: 'x', rates: {} }; }).ok).toBe(false);
  });
});

describe('dados de exemplo', () => {
  it('faturas do cartão de exemplo batem: pagas no vencimento, parcelas somam a compra', async () => {
    const { statementFor } = await import('../domain/cards');
    const d = demoData(new Date(2026, 11, 16, 12, 0));
    const card = d.cards[0]!;
    const notebook = d.transactions.filter((t) => t.purchaseId === 'demo-notebook');
    expect(notebook).toHaveLength(10);
    expect(notebook.reduce((a, t) => a + t.amountMinor, 0)).toBe(360000);
    // Fatura de dezembro (venceu dia 10) está paga; a de janeiro está aberta.
    expect(statementFor(card, '2026-12', d.transactions, '2026-12-16').status).toBe('paga');
    expect(statementFor(card, '2027-01', d.transactions, '2026-12-16').status).toBe('aberta');
  });
});
