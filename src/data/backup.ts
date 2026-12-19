import { isValidIsoDate } from '../domain/dates';
import { isUnitKind } from '../domain/investments';
import type { FinanceData } from '../domain/types';
import { migrate, SCHEMA_VERSION } from './storage';

export const BACKUP_APP_ID = 'controle-financeiro';

/** Conteúdo do arquivo de exportação (RF-12). */
export function exportJson(data: FinanceData, now = new Date()): string {
  return JSON.stringify(
    { app: BACKUP_APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data },
    null,
    2,
  );
}

export type BackupResult =
  | { ok: true; data: FinanceData; exportedAt?: string }
  | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isPos = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const invKinds = new Set(['acao', 'fii', 'cdi', 'moeda', 'outro']);
const moveTypes = new Set(['compra', 'venda', 'provento', 'quantidade', 'saldo']);
const types = new Set(['receita', 'despesa', 'transferencia']);

/**
 * Lê e confere um arquivo de cópia antes de qualquer coisa ser substituída.
 * Rejeita o arquivo inteiro se algo estiver inconsistente (melhor do que importar pela metade).
 */
export function parseBackup(text: string): BackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP_ID || typeof raw.schemaVersion !== 'number' || !isObj(raw.data)) {
    return { ok: false, error: 'Este arquivo não é uma cópia exportada pelo Controle Financeiro.' };
  }

  let data: FinanceData;
  try {
    data = migrate({ schemaVersion: raw.schemaVersion, data: raw.data });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Versão do arquivo não suportada.' };
  }

  const fail = (msg: string): BackupResult => ({ ok: false, error: `Arquivo inconsistente: ${msg}` });
  if (![data.accounts, data.categories, data.transactions, data.recurrences, data.cards, data.investments, data.investmentMoves].every(Array.isArray)) {
    return fail('faltam listas de contas, categorias, lançamentos, recorrências, cartões ou investimentos.');
  }
  if (!isObj(data.market) || !isObj(data.market.quotes)) return fail('faltam as cotações.');
  if (data.accounts.length === 0) return fail('nenhuma conta.');

  const accountIds = new Set<string>();
  for (const a of data.accounts) {
    if (!isObj(a) || !isStr(a.id) || !isStr(a.name) || !Number.isSafeInteger(a.openingBalanceMinor)) {
      return fail('uma conta está incompleta.');
    }
    accountIds.add(a.id);
  }
  const categoryIds = new Set<string>();
  for (const c of data.categories) {
    if (!isObj(c) || !isStr(c.id) || !isStr(c.name) || (c.kind !== 'receita' && c.kind !== 'despesa')) {
      return fail('uma categoria está incompleta.');
    }
    categoryIds.add(c.id);
  }

  const cardIds = new Set<string>();
  for (const c of data.cards) {
    if (!isObj(c) || !isStr(c.id) || !isStr(c.name) || !Number.isInteger(c.closingDay) || !Number.isInteger(c.dueDay)) {
      return fail('um cartão está incompleto.');
    }
    const fee = c.annualFee;
    if (fee !== undefined && (!isObj(fee) || !isPos(fee.amountMinor) || !isPos(fee.installments) || fee.installments > 12
      || !isPos(fee.month) || fee.month > 12 || !Array.isArray(fee.skippedYears))) {
      return fail('a anuidade de um cartão está incompleta.');
    }
    cardIds.add(c.id);
  }

  const seen = new Set<string>();
  for (const [i, t] of data.transactions.entries()) {
    const where = `lançamento ${i + 1}`;
    if (!isObj(t) || !isStr(t.id) || seen.has(t.id)) return fail(`${where} sem identificador único.`);
    seen.add(t.id);
    if (!types.has(t.type)) return fail(`${where} com tipo desconhecido.`);
    if (!Number.isSafeInteger(t.amountMinor) || t.amountMinor <= 0) return fail(`${where} com valor inválido.`);
    if (!isValidIsoDate(t.occurredAt)) return fail(`${where} com data inválida.`);
    if (t.cardId !== undefined) {
      if (!cardIds.has(t.cardId) || !/^\d{4}-\d{2}$/.test(t.statementMonth ?? '')) return fail(`${where} aponta para um cartão ou fatura inválidos.`);
    } else if (!accountIds.has(t.accountId ?? '')) return fail(`${where} aponta para uma conta que não existe.`);
    if (t.refund !== undefined && (t.type !== 'despesa' || t.cardId === undefined)) return fail(`${where} é um estorno sem cartão.`);
    if (t.foreign !== undefined && (!isObj(t.foreign) || !/^[A-Z]{3}$/.test(t.foreign.currency) || !isPos(t.foreign.amountMinor)
      || !isPos(t.foreign.rateMicro) || !Number.isSafeInteger(t.foreign.iofBps) || t.foreign.iofBps < 0)) {
      return fail(`${where} com moeda estrangeira inválida.`);
    }
    if (t.type === 'transferencia') {
      const okDest = t.toCardId !== undefined ? cardIds.has(t.toCardId) : accountIds.has(t.toAccountId ?? '');
      if (!okDest) return fail(`${where} sem destino válido.`);
    }
    if (t.categoryId !== undefined && !categoryIds.has(t.categoryId)) return fail(`${where} aponta para uma categoria que não existe.`);
  }

  for (const r of data.recurrences) {
    if (!isObj(r) || !isStr(r.id) || !types.has(r.type) || !Number.isSafeInteger(r.amountMinor) || r.amountMinor <= 0
      || !(r.cardId !== undefined ? cardIds.has(r.cardId) : accountIds.has(r.accountId ?? '')) || !Array.isArray(r.skippedMonths)) {
      return fail('uma recorrência está incompleta.');
    }
  }

  const assets = new Map<string, boolean>();
  for (const a of data.investments) {
    if (!isObj(a) || !isStr(a.id) || assets.has(a.id) || !isStr(a.name) || !invKinds.has(a.kind)
      || (a.kind === 'cdi' && !isPos(a.cdiBps)) || (isUnitKind(a.kind) && !isStr(a.ticker))) {
      return fail('um investimento está incompleto.');
    }
    assets.set(a.id, isUnitKind(a.kind));
  }
  const moveIds = new Set<string>();
  for (const m of data.investmentMoves) {
    const unit = isObj(m) ? assets.get(m.assetId) : undefined;
    if (unit === undefined || !isStr(m.id) || moveIds.has(m.id) || !moveTypes.has(m.type) || !isValidIsoDate(m.date) || !isStr(m.createdAt)
      || (m.type !== 'quantidade' && !isPos(m.amountMinor)) || (unit && m.type !== 'provento' && !isPos(m.quantityMicro))
      || (m.accountId !== undefined && !accountIds.has(m.accountId))) {
      return fail('uma movimentação de investimento está incompleta.');
    }
    moveIds.add(m.id);
  }
  for (const q of Object.values(data.market.quotes)) {
    if (!isObj(q) || !isPos(q.priceMicro) || !isStr(q.asOf) || !isStr(q.fetchedAt)) return fail('uma cotação está incompleta.');
  }
  const cdi = data.market.cdi;
  if (cdi !== null && (!isObj(cdi) || !isValidIsoDate(cdi.from) || !isObj(cdi.rates)
    || !Object.entries(cdi.rates).every(([d, r]) => isValidIsoDate(d) && Number.isSafeInteger(r) && r >= 0))) {
    return fail('as taxas do CDI estão incompletas.');
  }

  return { ok: true, data, exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : undefined };
}
