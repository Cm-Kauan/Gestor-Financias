import { isValidIsoDate } from './dates';
import type { Category, FinanceData, ForeignCurrency, IsoDate, Transaction } from './types';
import { FOREIGN_CURRENCIES, MAX_INSTALLMENTS } from './validation';

/** Regras do leitor de imagens (docs/DECISOES.md D-012). Nada aqui grava lançamentos. */

export const KEEP_DAYS = 30;

export type Confidence = 'alta' | 'media' | 'baixa';
export const suggestionKinds = ['despesa', 'receita', 'transferencia', 'estorno', 'pagamento_fatura'] as const;
export type SuggestionKind = (typeof suggestionKinds)[number];
export const payMethods = ['cartao_credito', 'conta', 'dinheiro', 'desconhecido'] as const;
export type PayMethod = (typeof payMethods)[number];
type CheckedField = 'amount' | 'date' | 'description' | 'category';

/** O que a leitura sugere para UM lançamento. Campos que não deram para ler ficam null. */
export interface Suggestion {
  key: string;
  kind: SuggestionKind;
  /** Centavos da moeda em `currency`. */
  amountMinor: number | null;
  currency: string;
  date: IsoDate | null;
  description: string;
  categoryId?: string;
  method: PayMethod;
  /** Só quando a imagem mostra o valor total de uma compra parcelada. */
  installments: number;
  /** Linha de fatura com uma parcela só, como "3/10". */
  installmentLine?: string;
  confidence: Record<CheckedField, Confidence>;
  /** Trecho da imagem que deu origem à sugestão. */
  evidence: string;
  discarded?: true;
}

export interface ImageImport {
  id: string;
  name: string;
  createdAt: string;
  /** Depois disso a imagem e a leitura são apagadas. */
  keepUntil: string;
  /** Identifica o mesmo arquivo enviado de novo. */
  fingerprint: string;
  /** Ausente = ainda não foi lida. */
  reading?: { at: string; summary: string; items: Suggestion[]; costUsd?: number };
}

export const keepUntil = (now: Date): string => new Date(now.getTime() + KEEP_DAYS * 86_400_000).toISOString();
export const isExpired = (i: Pick<ImageImport, 'keepUntil'>, now: Date): boolean => Date.parse(i.keepUntil) <= now.getTime();

/** Liga o lançamento à sugestão de onde ele veio. */
export const imageRef = (imageId: string, key: string): string => `${imageId}/${key}`;

export type ItemStatus = 'pendente' | 'lancado' | 'descartado';
/** "Lançado" vem dos próprios lançamentos: se você excluir o lançamento, a sugestão volta a ficar pendente. */
export function itemStatus(imageId: string, s: Suggestion, txs: Transaction[]): ItemStatus {
  if (txs.some((t) => t.imageRef === imageRef(imageId, s.key))) return 'lancado';
  return s.discarded ? 'descartado' : 'pendente';
}

export class ReadingError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => list.find((x) => x === v) ?? fallback;

/** "1234.5" -> 123450. Só aceita o formato pedido ao modelo; qualquer outra coisa fica sem valor. */
function parseAmount(v: unknown): number | null {
  const m = typeof v === 'string' ? /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(v.trim()) : null;
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return minor > 0 ? minor : null;
}

/** Confere a resposta do modelo campo a campo. O que não passa vira "não lido", nunca um palpite. */
export function parseReading(raw: unknown, categories: Category[], today: IsoDate): { summary: string; items: Suggestion[] } {
  if (!isObj(raw) || !Array.isArray(raw.items)) throw new ReadingError('A leitura voltou em um formato inesperado. Tente de novo.');
  const items = raw.items.filter(isObj).map((r, i): Suggestion => {
    const conf = (k: string): Confidence => oneOf(r[k], ['alta', 'media', 'baixa'] as const, 'baixa');
    const kind = oneOf(r.kind, suggestionKinds, 'despesa');
    const amountMinor = parseAmount(r.amount);
    const date = typeof r.date === 'string' && isValidIsoDate(r.date) ? r.date : null;
    const description = text(r.description, 120);
    const catKind = kind === 'receita' ? 'receita' : 'despesa';
    const category = typeof r.category === 'string'
      ? categories.find((c) => !c.archivedAt && c.kind === catKind && norm(c.name) === norm(r.category as string)) : undefined;
    const n = r.installments;
    const currency = text(r.currency, 3).toUpperCase();
    return {
      key: String(i + 1),
      kind, amountMinor, date, description,
      currency: /^[A-Z]{3}$/.test(currency) ? currency : 'BRL',
      categoryId: category?.id,
      method: oneOf(r.method, payMethods, 'desconhecido'),
      installments: typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_INSTALLMENTS ? n : 1,
      installmentLine: text(r.installment_line, 12) || undefined,
      confidence: {
        amount: amountMinor === null ? 'baixa' : conf('amount_confidence'),
        // Data no futuro costuma ser dia e mês trocados ou vencimento.
        date: date === null || date > today ? 'baixa' : conf('date_confidence'),
        description: description ? conf('description_confidence') : 'baixa',
        category: category ? conf('category_confidence') : 'baixa',
      },
      evidence: text(r.evidence, 240),
    };
  });
  return { summary: text(raw.summary, 300), items };
}

const fieldLabel: Record<CheckedField, string> = { amount: 'valor', date: 'data', description: 'descrição', category: 'categoria' };

/** Campos que pedem conferência, em ordem. */
export function doubts(s: Suggestion): string[] {
  const used: CheckedField[] = s.kind === 'transferencia' || s.kind === 'pagamento_fatura' ? ['amount', 'date', 'description'] : ['amount', 'date', 'description', 'category'];
  const missing = (f: CheckedField) => (f === 'amount' ? s.amountMinor === null : f === 'date' ? s.date === null : f === 'description' ? !s.description : !s.categoryId);
  return used.flatMap((f) => (missing(f) ? [`${fieldLabel[f]} (não encontrei)`] : s.confidence[f] === 'alta' ? [] : [`${fieldLabel[f]} (confiança ${s.confidence[f] === 'media' ? 'média' : 'baixa'})`]));
}

export interface SuggestedDraft {
  type: Transaction['type'];
  amountMinor?: number;
  /** Vazio quando a data não foi lida. */
  occurredAt: IsoDate;
  description: string;
  categoryId?: string;
  accountId?: string;
  cardId?: string;
  installmentCount?: number;
  refund?: true;
  foreign?: { currency: ForeignCurrency; amountMinor: number; rateMicro: number; iofBps: number };
}

/** Valores iniciais do formulário. O que é palpite fica para você escolher. */
export function draftFrom(s: Suggestion, data: FinanceData, iofBps: number): SuggestedDraft {
  const cards = data.cards.filter((c) => !c.archivedAt);
  // Sem data lida, o campo abre vazio: a data de hoje passaria por certa.
  const base = { description: s.description, occurredAt: s.date ?? '' };
  const amountMinor = s.currency === 'BRL' ? s.amountMinor ?? undefined : undefined;
  if (s.kind === 'transferencia' || s.kind === 'pagamento_fatura') return { ...base, type: 'transferencia', amountMinor };
  if (s.kind === 'receita' || (s.kind === 'estorno' && cards.length === 0)) {
    return { ...base, type: 'receita', amountMinor, categoryId: s.kind === 'receita' ? s.categoryId : undefined };
  }
  if (s.kind === 'estorno') return { ...base, type: 'despesa', amountMinor, refund: true, cardId: cards[0]!.id, categoryId: s.categoryId };
  // Só escolhe o cartão sozinho quando não há dúvida de qual é.
  const cardId = s.method === 'cartao_credito' && cards.length === 1 ? cards[0]!.id : undefined;
  const cash = s.method === 'dinheiro' ? data.accounts.find((a) => a.kind === 'carteira' && !a.archivedAt)?.id : undefined;
  const currency = FOREIGN_CURRENCIES.find((c) => c === s.currency);
  return {
    ...base, type: 'despesa', amountMinor, cardId, accountId: cash, categoryId: s.categoryId,
    installmentCount: s.installments,
    foreign: currency && s.amountMinor ? { currency, amountMinor: s.amountMinor, rateMicro: 0, iofBps } : undefined,
  };
}

export interface Duplicate { tx: Transaction; sameDay: boolean }

const DAY_MS = 86_400_000;

/**
 * Lançamento parecido que já existe: mesmo tipo e valor, com até 3 dias de diferença.
 * Compra parcelada é comparada pelo total e por cada parcela. Itens da mesma imagem não contam.
 */
export function findDuplicate(s: Suggestion, imageId: string, txs: Transaction[]): Duplicate | undefined {
  if (s.amountMinor === null || s.date === null || s.currency !== 'BRL') return undefined;
  const type = s.kind === 'estorno' ? 'despesa' : s.kind === 'pagamento_fatura' ? 'transferencia' : s.kind;
  const at = Date.parse(s.date);
  const totals = new Map<string, number>();
  for (const t of txs) if (t.purchaseId) totals.set(t.purchaseId, (totals.get(t.purchaseId) ?? 0) + t.amountMinor);
  let best: Duplicate | undefined;
  let bestGap = Infinity;
  for (const t of txs) {
    if (t.type !== type || Boolean(t.refund) !== (s.kind === 'estorno') || t.imageRef?.startsWith(`${imageId}/`)) continue;
    const whole = t.purchaseId && t.installmentIndex === 1 && totals.get(t.purchaseId) === s.amountMinor;
    if (t.amountMinor !== s.amountMinor && !whole) continue;
    const gap = Math.abs(Date.parse(t.occurredAt) - at) / DAY_MS;
    if (gap <= 3 && gap < bestGap) { best = { tx: t, sameDay: gap === 0 }; bestGap = gap; }
  }
  return best;
}

/** Identifica um arquivo pelo conteúdo (FNV-1a). crypto.subtle não existe no celular via http. */
export function fingerprint(bytes: Uint8Array): string {
  let a = 0x811c9dc5, b = 0x9dc5811c;
  for (const x of bytes) {
    a = Math.imul(a ^ x, 0x01000193);
    b = Math.imul(b ^ x, 0x01000197);
  }
  return `${bytes.length}-${(a >>> 0).toString(16)}${(b >>> 0).toString(16)}`;
}
