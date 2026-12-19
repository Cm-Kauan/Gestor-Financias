import { describe, expect, it } from 'vitest';
import { fetchCdi, fetchFx, fetchStock, updateCdi, type Fetcher } from './market';

const reply = (body: unknown, status = 200): Fetcher => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const now = new Date('2026-12-19T12:00:00Z');

describe('ações e FIIs (brapi)', () => {
  const ok = { results: [{ data: { currency: 'BRL', regularMarketPrice: 40.69, regularMarketTime: '2026-12-18T21:00:00.000Z' } }] };

  it('lê preço com data e manda só o código; a chave vai no cabeçalho, nunca na URL', async () => {
    const seen: { url: string; init?: RequestInit }[] = [];
    const q = await fetchStock('PETR4', 'segredo', async (url, init) => { seen.push({ url, init }); return new Response(JSON.stringify(ok)); }, now);
    expect(q).toEqual({ priceMicro: 40_690_000, asOf: '2026-12-18T21:00:00.000Z', fetchedAt: now.toISOString(), source: 'brapi' });
    expect(seen[0]!.url).toBe('https://brapi.dev/api/v2/stocks/quote?symbols=PETR4');
    expect(seen[0]!.init?.headers).toEqual({ Authorization: 'Bearer segredo' });
  });
  it.each([
    [401, null, /chave gratuita/], [401, 'x', /recusou/], [404, null, /não encontrado/], [429, null, /limite/], [500, null, /erro 500/],
  ])('erro %s (chave: %s) vira mensagem clara', async (status, token, msg) => {
    await expect(fetchStock('ABCD3', token, reply({}, status))).rejects.toThrow(msg);
  });
  it('recusa preço ausente, em outra moeda, sem data ou resposta quebrada', async () => {
    const d = ok.results[0]!.data;
    for (const data of [null, { ...d, regularMarketPrice: 0 }, { ...d, currency: 'USD' }, { ...d, regularMarketTime: undefined }]) {
      await expect(fetchStock('PETR4', null, reply({ results: [{ data }] }))).rejects.toThrow(/preço/);
    }
    await expect(fetchStock('PETR4', null, reply('<html>'))).rejects.toThrow(/formato/);
  });
  it('sem internet', async () => {
    await expect(fetchStock('PETR4', null, async () => { throw new TypeError('x'); })).rejects.toThrow(/internet/);
  });
});

describe('Banco Central', () => {
  it('câmbio: último fechamento, ignorando boletins intermediários', async () => {
    const value = [
      { cotacaoVenda: 5.7, dataHoraCotacao: '2026-12-17 13:10:25.4', tipoBoletim: 'Fechamento' },
      { cotacaoVenda: 5.6813, dataHoraCotacao: '2026-12-18 13:04:25.4', tipoBoletim: 'Fechamento' },
      { cotacaoVenda: 9.9, dataHoraCotacao: '2026-12-19 10:04:25.4', tipoBoletim: 'Abertura' },
    ];
    expect(await fetchFx('USD', '2026-12-19', reply({ value }), now)).toMatchObject({ priceMicro: 5_681_300, asOf: '2026-12-18', source: 'bcb' });
    await expect(fetchFx('USD', '2026-12-19', reply({ value: [] }))).rejects.toThrow(/não tem cotação/);
  });
  it('CDI: converte datas e taxas; 404 é período sem dia útil', async () => {
    expect(await fetchCdi('2026-12-16', '2026-12-17', reply([{ data: '16/12/2026', valor: '0.050788' }]))).toEqual({ '2026-12-16': 50_788 });
    expect(await fetchCdi('2026-12-19', '2026-12-20', reply({}, 404))).toEqual({});
    await expect(fetchCdi('2026-12-16', '2026-12-17', reply([{ data: 'x', valor: '1' }]))).rejects.toThrow(/formato/);
    await expect(fetchCdi('2026-12-16', '2026-12-17', reply({}, 500))).rejects.toThrow(/erro 500/);
  });
  it('CDI: período longo é dividido, e depois só pede o que falta', async () => {
    const urls: string[] = [];
    const f: Fetcher = async (u) => { urls.push(u); return new Response('[]'); };
    await fetchCdi('2010-01-01', '2026-12-19', f);
    expect(urls).toHaveLength(2);

    urls.length = 0;
    const cur = { from: '2026-12-01', rates: { '2026-12-17': 50_788 } };
    await updateCdi(cur, '2026-12-10', '2026-12-19', f);
    expect(urls[0]).toContain('dataInicial=18/12/2026');
    await updateCdi(cur, '2026-11-10', '2026-12-19', f);
    expect(urls[1]).toContain('dataInicial=10/11/2026');
    expect(await updateCdi(cur, '2026-12-10', '2026-12-17', f)).toBe(cur);
  });
});
