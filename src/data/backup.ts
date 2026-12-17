import { isValidIsoDate } from '../domain/dates';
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
  if (![data.accounts, data.categories, data.transactions, data.recurrences, data.cards].every(Array.isArray)) {
    return fail('faltam listas de contas, categorias, lançamentos, recorrências ou cartões.');
  }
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

  return { ok: true, data, exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : undefined };
}
