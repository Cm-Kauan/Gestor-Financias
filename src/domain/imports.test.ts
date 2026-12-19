import { describe, expect, it } from 'vitest';
import { emptyData } from '../data/seed';
import { doubts, draftFrom, findDuplicate, fingerprint, isExpired, itemStatus, keepUntil, parseReading, ReadingError, type Suggestion } from './imports';
import type { CreditCard, FinanceData, Transaction } from './types';

const today = '2026-12-19';
const cats = emptyData().categories;
const raw = (p: Record<string, unknown> = {}) => ({
  kind: 'despesa', amount: '1234.56', amount_confidence: 'alta', currency: 'BRL', date: '2026-12-18', date_confidence: 'alta',
  description: 'Padaria Sol', description_confidence: 'alta', category: 'alimentacao fora', category_confidence: 'alta',
  method: 'conta', installments: null, installment_line: null, evidence: 'PADARIA SOL R$ 1.234,56', ...p,
});
const one = (p: Record<string, unknown> = {}): Suggestion => parseReading({ summary: 's', items: [raw(p)] }, cats, today).items[0]!;
const card = (id: string): CreditCard => ({ id, name: id, closingDay: 3, dueDay: 10, source: 'manual' });
const withCards = (...ids: string[]): FinanceData => ({ ...emptyData(), cards: ids.map(card) });
const tx = (p: Partial<Transaction> = {}): Transaction => ({
  id: 't', type: 'despesa', amountMinor: 123_456, currency: 'BRL', occurredAt: '2026-12-18', description: 'Padaria', accountId: 'acc-corrente',
  source: 'manual', status: 'confirmado', createdAt: '', updatedAt: '', ...p,
});

describe('leitura da resposta', () => {
  it('converte valor em centavos e acha a categoria sem depender de acento', () => {
    expect(one()).toMatchObject({ amountMinor: 123_456, date: '2026-12-18', categoryId: 'cat-alimentacao', installments: 1 });
    expect(one({ amount: '7' }).amountMinor).toBe(700);
    expect(one({ amount: '7.5' }).amountMinor).toBe(750);
    expect(doubts(one())).toEqual([]);
  });
  it.each(['1.234,56', '-5.00', '0', '0.00', 'abc', '1.234', 12.5, null])('valor fora do formato (%s) fica sem valor, nunca vira palpite', (amount) => {
    const s = one({ amount });
    expect(s.amountMinor).toBeNull();
    expect(doubts(s)).toContain('valor (não encontrei)');
  });
  it('data impossível some; data futura e confiança desconhecida viram baixa', () => {
    expect(one({ date: '2026-02-30' }).date).toBeNull();
    expect(one({ date: '2027-03-01' }).confidence.date).toBe('baixa');
    expect(one({ amount_confidence: 'certeza' }).confidence.amount).toBe('baixa');
  });
  it('categoria inventada ou do tipo errado é ignorada', () => {
    expect(one({ category: 'Viagens' }).categoryId).toBeUndefined();
    expect(one({ category: 'Salário' }).categoryId).toBeUndefined();
    expect(one({ kind: 'receita', category: 'Salário' }).categoryId).toBe('cat-salario');
  });
  it('resposta fora do formato é recusada; lista vazia é válida', () => {
    for (const bad of [null, [], {}, { items: 'x' }]) expect(() => parseReading(bad, cats, today)).toThrow(ReadingError);
    expect(parseReading({ summary: 'Um anúncio', items: [] }, cats, today)).toEqual({ summary: 'Um anúncio', items: [] });
  });
});

describe('formulário sugerido', () => {
  it('só escolhe o cartão quando há um único', () => {
    const s = one({ method: 'cartao_credito', installments: 3 });
    expect(draftFrom(s, withCards('a'), 350)).toMatchObject({ cardId: 'a', installmentCount: 3, amountMinor: 123_456 });
    expect(draftFrom(s, withCards('a', 'b'), 350).cardId).toBeUndefined();
  });
  it('sem data lida, o campo fica vazio em vez de usar hoje', () => {
    expect(draftFrom(one({ date: null }), withCards(), 0).occurredAt).toBe('');
  });
  it('moeda estrangeira nunca entra como se fosse real', () => {
    const d = draftFrom(one({ currency: 'USD', amount: '20.00' }), withCards('a'), 350);
    expect(d.amountMinor).toBeUndefined();
    expect(d.foreign).toEqual({ currency: 'USD', amountMinor: 2000, rateMicro: 0, iofBps: 350 });
    expect(draftFrom(one({ currency: 'JPY' }), withCards('a'), 350)).toMatchObject({ amountMinor: undefined, foreign: undefined });
  });
  it('estorno vai para o cartão; sem cartão, vira entrada', () => {
    expect(draftFrom(one({ kind: 'estorno' }), withCards('a'), 0)).toMatchObject({ type: 'despesa', refund: true, cardId: 'a' });
    expect(draftFrom(one({ kind: 'estorno' }), withCards(), 0).type).toBe('receita');
  });
});

describe('duplicatas', () => {
  const s = one();
  it('mesmo tipo e valor em até 3 dias, preferindo o mais próximo', () => {
    expect(findDuplicate(s, 'i', [tx({ id: 'a', occurredAt: '2026-12-16' }), tx({ id: 'b' })])).toMatchObject({ tx: { id: 'b' }, sameDay: true });
    expect(findDuplicate(s, 'i', [tx({ occurredAt: '2026-12-15' })])?.sameDay).toBe(false);
    expect(findDuplicate(s, 'i', [tx({ occurredAt: '2026-12-14' })])).toBeUndefined();
    expect(findDuplicate(s, 'i', [tx({ type: 'receita' }), tx({ amountMinor: 1 }), tx({ refund: true, cardId: 'a' })])).toBeUndefined();
  });
  it('itens da mesma imagem não contam, mas os de outra imagem sim', () => {
    expect(findDuplicate(s, 'i', [tx({ imageRef: 'i/2' })])).toBeUndefined();
    expect(findDuplicate(s, 'i', [tx({ imageRef: 'j/1' })])).toBeDefined();
  });
  it('compra parcelada é reconhecida pelo total', () => {
    const parts = [61_728, 61_728].map((amountMinor, i) => tx({ id: `p${i}`, amountMinor, purchaseId: 'p', installmentIndex: i + 1, installmentCount: 2 }));
    expect(findDuplicate(s, 'i', parts)?.tx.id).toBe('p0');
  });
});

describe('situação e prazo', () => {
  it('excluir o lançamento devolve a sugestão para revisão', () => {
    const s = one();
    expect(itemStatus('i', s, [tx({ imageRef: 'i/1' })])).toBe('lancado');
    expect(itemStatus('i', s, [])).toBe('pendente');
    expect(itemStatus('i', { ...s, discarded: true }, [])).toBe('descartado');
  });
  it('expira em 30 dias', () => {
    const until = { keepUntil: keepUntil(new Date('2026-12-19T12:00:00Z')) };
    expect(isExpired(until, new Date('2027-01-18T11:59:00Z'))).toBe(false);
    expect(isExpired(until, new Date('2027-01-18T12:00:00Z'))).toBe(true);
  });
  it('reconhece o mesmo arquivo', () => {
    const f = (...b: number[]) => fingerprint(new Uint8Array(b));
    expect(f(1, 2, 3)).toBe(f(1, 2, 3));
    expect(f(1, 2, 3)).not.toBe(f(1, 3, 2));
  });
});
