import { addDays } from './dates';
import { mulDiv } from './money';
import type { CdiSeries, FinanceData, InvestmentAsset, InvestmentKind, InvestmentMove, IsoDate, MarketData, MoveType, QuoteSource, Transaction } from './types';

/** Regras de investimentos (docs/DECISOES.md D-010). */

export const kindLabel: Record<InvestmentKind, string> = {
  acao: 'Ação, ETF ou BDR',
  fii: 'Fundo imobiliário (FII)',
  cdi: 'Renda fixa ligada ao CDI',
  moeda: 'Moeda estrangeira',
  outro: 'Outro (valor informado por você)',
};

/** Posição medida em unidades × preço; as demais são medidas por saldo em reais. */
export const isUnitKind = (k: InvestmentKind) => k === 'acao' || k === 'fii' || k === 'moeda';

export function quoteKey(a: Pick<InvestmentAsset, 'kind' | 'ticker'>): string | null {
  if (!a.ticker || !isUnitKind(a.kind)) return null;
  return a.kind === 'moeda' ? `FX:${a.ticker}` : `B3:${a.ticker}`;
}

export const moveTypesFor = (k: InvestmentKind): MoveType[] =>
  k === 'cdi' ? ['compra', 'venda', 'saldo']
    : k === 'outro' ? ['compra', 'venda', 'saldo', 'provento']
      : k === 'moeda' ? ['compra', 'venda']
        : ['compra', 'venda', 'provento', 'quantidade'];

/** No mesmo dia: entradas antes de saídas; o saldo informado é sempre o do fim do dia. */
const order: Record<MoveType, number> = { compra: 0, quantidade: 1, provento: 2, venda: 3, saldo: 4 };

export function sortMoves(moves: InvestmentMove[]): InvestmentMove[] {
  return [...moves].sort((a, b) => a.date.localeCompare(b.date) || order[a.type] - order[b.type] || a.createdAt.localeCompare(b.createdAt));
}

/** Cotação de mais de 5 dias atrás é antiga (cobre fim de semana prolongado). */
export const isStale = (asOf: string, today: IsoDate) => asOf.slice(0, 10) < addDays(today, -5);

export interface Position {
  asset: InvestmentAsset;
  quantityMicro: number;
  /** Quanto do dinheiro aplicado ainda está na posição (custo médio). */
  costMinor: number;
  /** null = não dá para avaliar (sem cotação ou sem taxas do CDI). */
  valueMinor: number | null;
  asOf?: string;
  valueSource?: QuoteSource | 'informado';
  stale: boolean;
  /** Ganho ou perda do que já foi vendido/resgatado. */
  realizedMinor: number;
  incomeMinor: number;
  open: boolean;
}

function unitPosition(asset: InvestmentAsset, moves: InvestmentMove[], market: MarketData, today: IsoDate): Position {
  let qty = 0, cost = 0, realized = 0, income = 0;
  for (const m of moves) {
    const q = m.quantityMicro ?? 0;
    const v = m.amountMinor ?? 0;
    if (m.type === 'compra') { qty += q; cost += v; }
    else if (m.type === 'venda') {
      const sold = Math.min(q, qty);
      const part = qty > 0 ? mulDiv(cost, sold, qty) : 0;
      realized += v - part;
      cost -= part;
      qty -= sold;
    } else if (m.type === 'quantidade') qty = q;
    else if (m.type === 'provento') income += v;
  }
  const key = quoteKey(asset);
  const quote = key ? market.quotes[key] : undefined;
  return {
    asset, quantityMicro: qty, costMinor: cost, realizedMinor: realized, incomeMinor: income, open: qty > 0,
    // micro × micro = 10^12 por real -> 10^10 por centavo
    valueMinor: qty === 0 ? 0 : quote ? mulDiv(qty, quote.priceMicro, 10_000_000_000) : null,
    asOf: quote?.asOf,
    valueSource: quote?.source,
    stale: quote ? isStale(quote.asOf, today) : false,
  };
}

/**
 * Posição medida por saldo. No CDI, cada dia útil multiplica o saldo por (1 + taxa × % do CDI):
 * é uma ESTIMATIVA bruta, sem IR/IOF. Um saldo informado substitui a estimativa dali em diante.
 */
function balancePosition(asset: InvestmentAsset, moves: InvestmentMove[], cdi: CdiSeries | null, today: IsoDate): Position {
  let balance = 0, cost = 0, realized = 0, income = 0;
  let informedAt: IsoDate | undefined;
  let i = 0;
  const applyThrough = (date: IsoDate) => {
    for (; i < moves.length && moves[i]!.date <= date; i++) {
      const m = moves[i]!;
      const v = m.amountMinor ?? 0;
      if (m.type === 'compra') { balance += v; cost += v; }
      else if (m.type === 'saldo') { balance = v; informedAt = m.date; }
      else if (m.type === 'provento') income += v;
      else if (m.type === 'venda') {
        const part = m.closes || v >= balance ? cost : Math.round(cost * (v / balance));
        realized += v - part;
        cost -= part;
        balance = m.closes ? 0 : Math.max(0, balance - v);
      }
    }
  };

  const first = moves[0]?.date;
  const usesCdi = asset.kind === 'cdi';
  const covered = !usesCdi || first === undefined || (cdi !== null && cdi.from <= first);
  let lastRate: IsoDate | undefined;
  if (usesCdi && cdi && covered && first !== undefined) {
    const pct = (asset.cdiBps ?? 10_000) / 10_000;
    for (const d of Object.keys(cdi.rates).sort()) {
      // A taxa do dia só rende na virada; a de hoje ainda não conta.
      if (d < first || d >= today) continue;
      applyThrough(d);
      balance *= 1 + (cdi.rates[d]! / 100_000_000) * pct;
      lastRate = d;
    }
  }
  applyThrough(today);
  const value = Math.round(balance);
  const open = value > 0;
  const lastMove = moves.filter((m) => m.type !== 'provento').at(-1)?.date;
  const asOf = usesCdi ? lastRate ?? lastMove : informedAt ?? lastMove;
  return {
    asset, quantityMicro: 0, costMinor: cost, realizedMinor: realized, incomeMinor: income, open,
    valueMinor: !open ? 0 : covered ? value : null,
    asOf: covered ? asOf : undefined,
    valueSource: !covered ? undefined : usesCdi && lastRate ? 'bcb' : 'informado',
    stale: usesCdi && open && covered && asOf !== undefined && isStale(asOf, today),
  };
}

export function positionFor(asset: InvestmentAsset, allMoves: InvestmentMove[], market: MarketData, today: IsoDate): Position {
  const moves = sortMoves(allMoves.filter((m) => m.assetId === asset.id && m.date <= today));
  return isUnitKind(asset.kind) ? unitPosition(asset, moves, market, today) : balancePosition(asset, moves, market.cdi, today);
}

export interface Portfolio {
  positions: Position[];
  /** Posições sem cotação entram pelo valor aplicado. */
  totalMinor: number;
  costMinor: number;
  unpriced: number;
  /** Avaliações de datas diferentes somadas: o total é aproximado. */
  mixedDates: boolean;
}

export function portfolio(data: FinanceData, today: IsoDate): Portfolio {
  const positions = data.investments.map((a) => positionFor(a, data.investmentMoves, data.market, today));
  const open = positions.filter((p) => p.open);
  return {
    positions,
    totalMinor: open.reduce((a, p) => a + (p.valueMinor ?? p.costMinor), 0),
    costMinor: open.reduce((a, p) => a + p.costMinor, 0),
    unpriced: open.filter((p) => p.valueMinor === null).length,
    mixedDates: new Set(open.map((p) => p.asOf?.slice(0, 10)).filter(Boolean)).size > 1,
  };
}

/** Em algum momento da história a venda passa da quantidade que havia? */
export function oversold(moves: InvestmentMove[]): boolean {
  let qty = 0;
  for (const m of sortMoves(moves)) {
    if (m.type === 'compra') qty += m.quantityMicro ?? 0;
    else if (m.type === 'quantidade') {
      if (qty === 0) return true;
      qty = m.quantityMicro ?? 0;
    } else if (m.type === 'venda') qty -= m.quantityMicro ?? 0;
    if (qty < 0) return true;
  }
  return false;
}

/**
 * Movimentações que passaram por uma conta, vistas como lançamentos. São derivadas, nunca salvas:
 * aporte e resgate são transferências (não são gasto nem receita); provento é receita.
 */
export function investmentTransactions(data: FinanceData): Transaction[] {
  const assets = new Map(data.investments.map((a) => [a.id, a]));
  const incomeCat = data.categories.find((c) => c.id === 'cat-rendimentos')?.id;
  const out: Transaction[] = [];
  for (const m of data.investmentMoves) {
    const asset = assets.get(m.assetId);
    if (!asset || !m.accountId || !m.amountMinor || (m.type !== 'compra' && m.type !== 'venda' && m.type !== 'provento')) continue;
    out.push({
      id: `inv-${m.id}`,
      type: m.type === 'provento' ? 'receita' : 'transferencia',
      amountMinor: m.amountMinor,
      currency: 'BRL',
      occurredAt: m.date,
      description: `${m.type === 'compra' ? 'Aporte' : m.type === 'venda' ? 'Resgate/venda' : 'Provento'}: ${asset.name}`,
      accountId: m.type === 'venda' ? undefined : m.accountId,
      toAccountId: m.type === 'venda' ? m.accountId : undefined,
      categoryId: m.type === 'provento' ? incomeCat : undefined,
      investmentMoveId: m.id,
      source: m.source,
      status: 'confirmado',
      createdAt: m.createdAt,
      updatedAt: m.createdAt,
    });
  }
  return out;
}

/** Lançamentos salvos + os derivados de investimentos: a base de todos os totais e saldos. */
export const allTransactions = (data: FinanceData): Transaction[] => [...data.transactions, ...investmentTransactions(data)];
