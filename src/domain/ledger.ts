import { monthOf } from './dates';
import type { Account, Transaction, TransactionType, YearMonth } from './types';

export interface CategoryTotal {
  categoryId: string | undefined;
  totalMinor: number;
  count: number;
}

export interface MonthSummary {
  month: YearMonth;
  incomeMinor: number;
  expenseMinor: number;
  /** Entradas menos saídas. Transferências não entram. */
  resultMinor: number;
  /** Transferências entre contas próprias. */
  transferMinor: number;
  /** Aportes menos resgates de investimentos (não são gasto nem receita). */
  investedMinor: number;
  /** Pagamentos de fatura (saem da conta, mas a despesa já foi contada na compra). */
  cardPaymentMinor: number;
  expenseByCategory: CategoryTotal[];
  incomeByCategory: CategoryTotal[];
  /** Lançamentos em revisão: não entram nos totais. */
  pendingCount: number;
  count: number;
}

/** Quanto o lançamento soma ao seu tipo: estorno diminui as saídas. */
export const effectiveMinor = (t: Transaction): number => (t.refund ? -t.amountMinor : t.amountMinor);

function groupByCategory(txs: Transaction[]): CategoryTotal[] {
  const map = new Map<string | undefined, CategoryTotal>();
  for (const t of txs) {
    const cur = map.get(t.categoryId) ?? { categoryId: t.categoryId, totalMinor: 0, count: 0 };
    cur.totalMinor += effectiveMinor(t);
    cur.count += 1;
    map.set(t.categoryId, cur);
  }
  return [...map.values()].sort((a, b) => b.totalMinor - a.totalMinor);
}

/**
 * Totais do mês. Regras:
 * - transferências entre contas próprias não são receita nem despesa;
 * - só lançamentos confirmados entram nos totais.
 */
export function summarizeMonth(all: Transaction[], month: YearMonth): MonthSummary {
  const inMonth = all.filter((t) => monthOf(t.occurredAt) === month);
  const confirmed = inMonth.filter((t) => t.status === 'confirmado');
  const of = (type: TransactionType) => confirmed.filter((t) => t.type === type);
  const sum = (txs: Transaction[]) => txs.reduce((acc, t) => acc + effectiveMinor(t), 0);

  const income = of('receita');
  const expense = of('despesa');
  const incomeMinor = sum(income);
  const expenseMinor = sum(expense);
  return {
    month,
    incomeMinor,
    expenseMinor,
    resultMinor: incomeMinor - expenseMinor,
    transferMinor: sum(of('transferencia').filter((t) => !t.toCardId && !t.investmentMoveId)),
    investedMinor: of('transferencia').filter((t) => t.investmentMoveId).reduce((a, t) => a + (t.accountId ? t.amountMinor : -t.amountMinor), 0),
    cardPaymentMinor: sum(of('transferencia').filter((t) => t.toCardId)),
    expenseByCategory: groupByCategory(expense),
    incomeByCategory: groupByCategory(income),
    pendingCount: inMonth.length - confirmed.length,
    count: inMonth.length,
  };
}

/** Saldo de cada conta: saldo inicial + lançamentos confirmados. */
export function accountBalances(accounts: Account[], txs: Transaction[]): Map<string, number> {
  const bal = new Map<string, number>(accounts.map((a) => [a.id, a.openingBalanceMinor ?? 0]));
  const add = (id: string | undefined, v: number) => {
    if (id !== undefined && bal.has(id)) bal.set(id, bal.get(id)! + v);
  };
  for (const t of txs) {
    if (t.status !== 'confirmado') continue;
    if (t.type === 'receita') add(t.accountId, t.amountMinor);
    else if (t.type === 'despesa') add(t.accountId, -t.amountMinor);
    else {
      add(t.accountId, -t.amountMinor);
      add(t.toAccountId, t.amountMinor);
    }
  }
  return bal;
}

/** Ordena do mais recente para o mais antigo (desempate pela criação). */
export function sortByDateDesc(txs: Transaction[]): Transaction[] {
  return [...txs].sort(
    (a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt),
  );
}
