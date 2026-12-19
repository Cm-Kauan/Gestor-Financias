import { addDays, addMonthsClamped, dayInMonth, monthOf, shiftMonth } from './dates';
import { effectiveMinor } from './ledger';
import type { CreditCard, IsoDate, Transaction, YearMonth } from './types';

/**
 * Regras de cartão (docs/DECISOES.md D-007).
 * Uma fatura é identificada pelo mês em que FECHA (AAAA-MM).
 * Compra antes do dia de fechamento entra na fatura do mês; no dia do fechamento ou depois, na seguinte.
 */

export interface CardCycle {
  month: YearMonth;
  /** Primeiro dia de compras desta fatura (= fechamento anterior). */
  periodStart: IsoDate;
  /** Último dia de compras desta fatura (véspera do fechamento). */
  periodEnd: IsoDate;
  closingDate: IsoDate;
  dueDate: IsoDate;
}

type CycleCard = Pick<CreditCard, 'closingDay' | 'dueDay'>;

export function cycleFor(card: CycleCard, month: YearMonth): CardCycle {
  const closingDate = dayInMonth(month, card.closingDay);
  const dueMonth = card.dueDay > card.closingDay ? month : shiftMonth(month, 1);
  return {
    month,
    periodStart: dayInMonth(shiftMonth(month, -1), card.closingDay),
    periodEnd: addDays(closingDate, -1),
    closingDate,
    dueDate: dayInMonth(dueMonth, card.dueDay),
  };
}

/** Em qual fatura cai uma compra feita nesta data. */
export function statementMonthForDate(card: CycleCard, date: IsoDate): YearMonth {
  const m = monthOf(date);
  return date < dayInMonth(m, card.closingDay) ? m : shiftMonth(m, 1);
}

/** Divide em centavos; a sobra do arredondamento fica na 1ª parcela. A soma é sempre exata. */
export function splitInstallments(totalMinor: number, count: number): number[] {
  const n = Math.max(1, Math.trunc(count));
  const base = Math.floor(totalMinor / n);
  const parts = Array.from({ length: n }, () => base);
  parts[0]! += totalMinor - base * n;
  return parts;
}

export interface InstallmentPlan {
  index: number;
  count: number;
  amountMinor: number;
  /** Data usada para os relatórios: a data da compra, um mês a mais por parcela. */
  occurredAt: IsoDate;
  statementMonth: YearMonth;
}

/** Parcela 1 na fatura da compra; cada parcela seguinte, na fatura do mês seguinte. */
export function planInstallments(card: CycleCard, totalMinor: number, purchaseDate: IsoDate, count: number): InstallmentPlan[] {
  const first = statementMonthForDate(card, purchaseDate);
  const parts = splitInstallments(totalMinor, count);
  return parts.map((amountMinor, i) => ({
    index: i + 1,
    count: parts.length,
    amountMinor,
    occurredAt: addMonthsClamped(purchaseDate, i),
    statementMonth: shiftMonth(first, i),
  }));
}

export type StatementStatus = 'aberta' | 'fechada' | 'parcial' | 'paga' | 'vencida' | 'sem_gastos';

export interface Statement {
  card: CreditCard;
  cycle: CardCycle;
  items: Transaction[];
  payments: Transaction[];
  /** Compras menos estornos desta fatura (pode ser negativo). */
  totalMinor: number;
  /** Crédito que sobrou da fatura anterior e abate esta. */
  creditInMinor: number;
  /** Crédito que passa para a próxima fatura. */
  creditOutMinor: number;
  paidMinor: number;
  /** Quanto falta pagar (nunca negativo). */
  remainingMinor: number;
  status: StatementStatus;
}

const isPurchase = (t: Transaction, cardId: string) => t.cardId === cardId && t.type === 'despesa' && t.status === 'confirmado';
const isPayment = (t: Transaction, cardId: string) => t.toCardId === cardId && t.type === 'transferencia' && t.status === 'confirmado';

/**
 * Crédito acumulado até antes da fatura: estornos (ou pagamentos) que passaram do total.
 * Só crédito é transportado; dívida fica na própria fatura.
 */
function creditBefore(cardId: string, month: YearMonth, txs: Transaction[]): number {
  const net = new Map<YearMonth, number>();
  for (const t of txs) {
    if (!t.statementMonth || t.statementMonth >= month) continue;
    const v = isPurchase(t, cardId) ? effectiveMinor(t) : isPayment(t, cardId) ? -t.amountMinor : 0;
    if (v !== 0) net.set(t.statementMonth, (net.get(t.statementMonth) ?? 0) + v);
  }
  return [...net.keys()].sort().reduce((credit, m) => Math.max(0, credit - net.get(m)!), 0);
}

export function statementFor(card: CreditCard, month: YearMonth, txs: Transaction[], today: IsoDate): Statement {
  const cycle = cycleFor(card, month);
  const items = txs
    .filter((t) => isPurchase(t, card.id) && t.statementMonth === month)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || (a.installmentIndex ?? 0) - (b.installmentIndex ?? 0));
  const payments = txs.filter((t) => isPayment(t, card.id) && t.statementMonth === month)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const totalMinor = items.reduce((a, t) => a + effectiveMinor(t), 0);
  const creditInMinor = creditBefore(card.id, month, txs);
  const paidMinor = payments.reduce((a, t) => a + t.amountMinor, 0);
  const dueMinor = totalMinor - creditInMinor - paidMinor;
  const remainingMinor = Math.max(0, dueMinor);
  const creditOutMinor = Math.max(0, -dueMinor);

  let status: StatementStatus;
  if (today < cycle.closingDate) status = 'aberta';
  else if (items.length === 0) status = 'sem_gastos';
  else if (remainingMinor === 0) status = 'paga';
  else if (today > cycle.dueDate) status = 'vencida';
  else if (paidMinor > 0) status = 'parcial';
  else status = 'fechada';

  return { card, cycle, items, payments, totalMinor, creditInMinor, creditOutMinor, paidMinor, remainingMinor, status };
}

export const statusLabel: Record<StatementStatus, string> = {
  aberta: 'Aberta',
  fechada: 'Fechada — a pagar',
  parcial: 'Paga em parte',
  paga: 'Paga',
  vencida: 'Vencida',
  sem_gastos: 'Sem gastos',
};

/** Limite usado = todas as compras − todos os pagamentos (parcelas futuras também ocupam o limite). */
export function cardUsage(card: CreditCard, txs: Transaction[]): { usedMinor: number; availableMinor?: number } {
  let used = 0;
  for (const t of txs) {
    if (isPurchase(t, card.id)) used += effectiveMinor(t);
    else if (isPayment(t, card.id)) used -= t.amountMinor;
  }
  return {
    usedMinor: used,
    availableMinor: card.limitMinor === undefined ? undefined : card.limitMinor - used,
  };
}

/** A fatura que ainda recebe compras hoje. */
export function openStatementMonth(card: CycleCard, today: IsoDate): YearMonth {
  return statementMonthForDate(card, today);
}

/**
 * A fatura que você precisa pagar agora: a mais antiga já fechada com saldo devedor,
 * ou null se tudo estiver pago.
 */
export function statementToPay(card: CreditCard, txs: Transaction[], today: IsoDate): Statement | null {
  const months = new Set(txs.filter((t) => isPurchase(t, card.id) && t.statementMonth).map((t) => t.statementMonth!));
  const open = openStatementMonth(card, today);
  const candidates = [...months].filter((m) => m < open).sort();
  for (const m of candidates) {
    const s = statementFor(card, m, txs, today);
    if (s.remainingMinor > 0) return s;
  }
  return null;
}

/** Totais já comprometidos nas próximas faturas (parcelas futuras). */
export function upcomingStatements(card: CreditCard, txs: Transaction[], today: IsoDate, count = 6): { month: YearMonth; totalMinor: number; dueDate: IsoDate }[] {
  const open = openStatementMonth(card, today);
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(open, i + 1);
    const totalMinor = txs.filter((t) => isPurchase(t, card.id) && t.statementMonth === month).reduce((a, t) => a + effectiveMinor(t), 0);
    return { month, totalMinor, dueDate: cycleFor(card, month).dueDate };
  }).filter((s) => s.totalMinor > 0);
}

/**
 * Anuidade esperando confirmação: ano da cobrança mais recente, se ocorreu há no máximo 3 meses
 * e ainda não foi lançada nem pulada.
 */
export function annualFeeDue(card: CreditCard, txs: Transaction[], today: IsoDate): number | null {
  const fee = card.annualFee;
  if (!fee || card.archivedAt) return null;
  const current = monthOf(today);
  const mm = String(fee.month).padStart(2, '0');
  let year = Number(current.slice(0, 4));
  if (`${year}-${mm}` > current) year -= 1;
  if (`${year}-${mm}` < shiftMonth(current, -3)) return null;
  if (fee.skippedYears.includes(year) || txs.some((t) => t.cardId === card.id && t.annualFeeYear === year)) return null;
  return year;
}
