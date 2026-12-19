import { addDays } from '../domain/dates';
import type { CdiSeries, ForeignCurrency, IsoDate, Quote } from '../domain/types';

/**
 * Porta de cotações (docs/DECISOES.md D-009). Só saem do aparelho o código do ativo ou da moeda
 * e o período; nunca quantidades, valores ou contas.
 * - CDI e câmbio: Banco Central, sem cadastro.
 * - Ações, ETFs, BDRs e FIIs: brapi.dev, com a chave gratuita do usuário.
 */
export class MarketError extends Error {}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
const defaultFetch: Fetcher = (url, init) => fetch(url, init);
const TIMEOUT_MS = 20_000;

async function get(fetcher: Fetcher, url: string, who: string, headers?: Record<string, string>): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetcher(url, { headers, signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  } catch {
    throw new MarketError(`${who}: sem resposta. Confira a internet e tente de novo.`);
  } finally {
    clearTimeout(timer);
  }
}

async function json(res: Response, who: string): Promise<unknown> {
  try { return await res.json(); } catch { throw new MarketError(`${who}: resposta em formato inesperado.`); }
}

const toMicro = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return null;
  const micro = Math.round(n * 1_000_000);
  return Number.isSafeInteger(micro) && micro > 0 ? micro : null;
};

export async function fetchStock(ticker: string, token: string | null, fetcher: Fetcher = defaultFetch, now = new Date()): Promise<Quote> {
  const res = await get(fetcher, `https://brapi.dev/api/v2/stocks/quote?symbols=${encodeURIComponent(ticker)}`, ticker,
    token ? { Authorization: `Bearer ${token}` } : undefined);
  if (res.status === 401) {
    throw new MarketError(token
      ? `${ticker}: a brapi recusou a sua chave. Confira em Configurações.`
      : `${ticker}: precisa da chave gratuita da brapi (Configurações → Cotações).`);
  }
  if (res.status === 403) throw new MarketError(`${ticker}: o seu plano da brapi não inclui este ativo.`);
  if (res.status === 404) throw new MarketError(`${ticker}: código não encontrado na brapi.`);
  if (res.status === 429) throw new MarketError(`${ticker}: limite de consultas da brapi atingido. Tente mais tarde.`);
  if (!res.ok) throw new MarketError(`${ticker}: a brapi respondeu com erro ${res.status}.`);
  const body = await json(res, ticker) as { results?: { data?: { regularMarketPrice?: unknown; regularMarketTime?: unknown; currency?: unknown } | null }[] } | null;
  const d = body?.results?.[0]?.data;
  const priceMicro = toMicro(d?.regularMarketPrice);
  const time = typeof d?.regularMarketTime === 'string' ? new Date(d.regularMarketTime) : null;
  if (!d || priceMicro === null || !time || Number.isNaN(time.getTime()) || d.currency !== 'BRL') {
    throw new MarketError(`${ticker}: a brapi não trouxe um preço em reais com data.`);
  }
  return { priceMicro, asOf: time.toISOString(), fetchedAt: now.toISOString(), source: 'brapi' };
}

/** PTAX de venda, boletim de fechamento, do último dia útil disponível até a data. */
export async function fetchFx(currency: ForeignCurrency, until: IsoDate, fetcher: Fetcher = defaultFetch, now = new Date()): Promise<Quote> {
  const us = (d: IsoDate) => `${d.slice(5, 7)}-${d.slice(8, 10)}-${d.slice(0, 4)}`;
  const url = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@di,dataFinalCotacao=@df)'
    + `?@moeda='${currency}'&@di='${us(addDays(until, -10))}'&@df='${us(until)}'&$format=json`;
  const res = await get(fetcher, url, currency);
  if (!res.ok) throw new MarketError(`${currency}: o Banco Central respondeu com erro ${res.status}.`);
  const body = await json(res, currency) as { value?: { cotacaoVenda?: unknown; dataHoraCotacao?: unknown; tipoBoletim?: unknown }[] } | null;
  const last = (body?.value ?? [])
    .filter((v) => typeof v.tipoBoletim === 'string' && v.tipoBoletim.startsWith('Fechamento') && typeof v.dataHoraCotacao === 'string')
    .sort((a, b) => String(a.dataHoraCotacao).localeCompare(String(b.dataHoraCotacao))).at(-1);
  const priceMicro = toMicro(last?.cotacaoVenda);
  if (!last || priceMicro === null) throw new MarketError(`${currency}: o Banco Central não tem cotação recente.`);
  return { priceMicro, asOf: String(last.dataHoraCotacao).slice(0, 10), fetchedAt: now.toISOString(), source: 'bcb' };
}

/** Taxas diárias do CDI (série 12). O Banco Central limita cada consulta a 10 anos. */
export async function fetchCdi(from: IsoDate, to: IsoDate, fetcher: Fetcher = defaultFetch): Promise<Record<IsoDate, number>> {
  const br = (d: IsoDate) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const rates: Record<IsoDate, number> = {};
  for (let start = from; start <= to;) {
    const limit = addDays(start, 3600);
    const end = limit < to ? limit : to;
    const res = await get(fetcher, `https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=${br(start)}&dataFinal=${br(end)}`, 'CDI');
    // 404 = nenhum dia útil publicado no período.
    if (res.status !== 404) {
      if (!res.ok) throw new MarketError(`CDI: o Banco Central respondeu com erro ${res.status}.`);
      const body = await json(res, 'CDI');
      if (!Array.isArray(body)) throw new MarketError('CDI: resposta em formato inesperado.');
      for (const row of body as ({ data?: unknown; valor?: unknown } | null)[]) {
        const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(row?.data));
        const raw = row?.valor;
        const v = Number(raw);
        if (!m || raw === '' || raw == null || !Number.isFinite(v) || v < 0) throw new MarketError('CDI: resposta em formato inesperado.');
        rates[`${m[3]}-${m[2]}-${m[1]}`] = Math.round(v * 1_000_000);
      }
    }
    start = addDays(end, 1);
  }
  return rates;
}

/** Atualiza a série guardada pedindo só o que falta. */
export async function updateCdi(current: CdiSeries | null, needFrom: IsoDate, today: IsoDate, fetcher: Fetcher = defaultFetch): Promise<CdiSeries> {
  if (!current || needFrom < current.from) return { from: needFrom, rates: await fetchCdi(needFrom, today, fetcher) };
  const last = Object.keys(current.rates).sort().at(-1);
  const next = last ? addDays(last, 1) : current.from;
  return next > today ? current : { from: current.from, rates: { ...current.rates, ...await fetchCdi(next, today, fetcher) } };
}
