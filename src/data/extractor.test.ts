import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { ReadingError } from '../domain/imports';
import { buildRequest, explainError, readImage, type MessagesApi } from './extractor';
import { emptyData } from './seed';

const input = { base64: 'QUJD', categories: [...emptyData().categories, { id: 'x', name: 'Antiga', kind: 'despesa' as const, archivedAt: '2026-01-01' }], today: '2026-12-19' };
const reply = (text: string, stop_reason = 'end_turn') => ({
  create: async () => ({ stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }], usage: { input_tokens: 5000, output_tokens: 1000 } }),
}) as unknown as MessagesApi;
const item = {
  kind: 'despesa', amount: '42.90', amount_confidence: 'alta', currency: 'BRL', date: '2026-12-18', date_confidence: 'media', description: 'Farmácia',
  description_confidence: 'alta', category: 'Saúde', category_confidence: 'alta', method: 'conta', installments: null, installment_line: null, evidence: 'R$ 42,90',
};

describe('pedido ao Claude', () => {
  const req = buildRequest(input);
  it('leva só a imagem, a data e os nomes das categorias ativas', () => {
    const content = req.messages[0]!.content as Anthropic.Beta.Messages.BetaContentBlockParam[];
    expect(content).toHaveLength(2);
    expect(content[0]).toMatchObject({ type: 'image', source: { media_type: 'image/jpeg', data: 'QUJD' } });
    const text = (content[1] as { text: string }).text;
    expect(text).toContain('2026-12-19');
    expect(text).toContain('"Saúde"');
    expect(text).not.toContain('Antiga');
    expect(text).not.toContain('Conta corrente');
  });
  it('o formato exige todos os campos e não aceita extras', () => {
    const schema = req.output_config!.format!.schema as { properties: { items: { items: { required: string[]; properties: object; additionalProperties: boolean } } } };
    const one = schema.properties.items.items;
    expect(one.required).toEqual(Object.keys(one.properties));
    expect(one.additionalProperties).toBe(false);
  });
});

describe('resposta do Claude', () => {
  it('vira sugestão com custo estimado', async () => {
    const r = await readImage(reply(JSON.stringify({ summary: 'Recibo', items: [item] })), input);
    expect(r.items[0]).toMatchObject({ amountMinor: 4290, categoryId: 'cat-saude', confidence: { date: 'media' } });
    expect(r.costUsd).toBeCloseTo(0.04);
  });
  it('recusa, corte e texto solto viram erro, nunca sugestão', async () => {
    await expect(readImage(reply('', 'refusal'), input)).rejects.toThrow(/não quis ler/);
    await expect(readImage(reply('{"summary":"a","items":[', 'max_tokens'), input)).rejects.toThrow(/itens demais/);
    await expect(readImage(reply('Claro! Aqui está'), input)).rejects.toThrow(ReadingError);
  });
});

describe('erros', () => {
  const api = (status: number, message = 'x') => Anthropic.APIError.generate(status, { type: 'error', error: { type: 'x', message } }, message, new Headers());
  it.each([
    [401, 'x', /chave/], [400, 'Your credit balance is too low', /sem crédito/], [402, 'x', /sem crédito/], [404, 'x', /acesso ao modelo/],
    [429, 'x', /limite/], [529, 'x', /instável/], [400, 'x', /erro 400/],
  ])('%s %s', (status, msg, expected) => {
    expect(explainError(api(status, msg), Anthropic)).toMatch(expected);
  });
  it('cancelar não é erro; sem internet tem aviso próprio', () => {
    expect(explainError(new Anthropic.APIUserAbortError(), Anthropic)).toBeNull();
    expect(explainError(new Anthropic.APIConnectionError({ message: 'x' }), Anthropic)).toMatch(/internet/);
    expect(explainError(new Error('x'), Anthropic)).toMatch(/Tente de novo/);
  });
});
