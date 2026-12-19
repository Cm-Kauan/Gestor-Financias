import { isValidIsoDate } from './dates';
import { isUnitKind, moveTypesFor, oversold } from './investments';
import type { CreditCard, FinanceData, InvestmentAsset, InvestmentMove, IsoDate, Transaction } from './types';

export const MAX_INSTALLMENTS = 48;

type Field = 'amount' | 'date' | 'description' | 'account' | 'toAccount' | 'category' | 'installments' | 'foreign';

/** Valida um lançamento (ou compra parcelada) contra os dados existentes. Retorna mensagens por campo. */
export function validateTransaction(
  t: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
  data: FinanceData,
): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (!Number.isSafeInteger(t.amountMinor) || t.amountMinor <= 0) {
    errors.amount = 'Informe um valor maior que zero, com até 2 casas decimais.';
  }
  if (!isValidIsoDate(t.occurredAt)) errors.date = 'Informe uma data válida.';
  if (t.description.trim().length === 0) errors.description = 'Descreva o lançamento.';
  if (t.description.length > 120) errors.description = 'Use no máximo 120 caracteres.';

  if (t.cardId !== undefined) {
    if (t.type !== 'despesa') errors.account = 'Cartão de crédito só pode ser usado em saídas.';
    else if (!data.cards.some((c) => c.id === t.cardId)) errors.account = 'Escolha um cartão válido.';
    const n = t.installmentCount ?? 1;
    if (!Number.isInteger(n) || n < 1 || n > MAX_INSTALLMENTS) {
      errors.installments = `Escolha de 1 a ${MAX_INSTALLMENTS} parcelas.`;
    } else if (Number.isSafeInteger(t.amountMinor) && t.amountMinor < n) {
      errors.installments = 'O valor é pequeno demais para tantas parcelas.';
    }
    if (t.refund && n !== 1) errors.installments = 'O estorno entra inteiro em uma fatura.';
  } else if (!data.accounts.some((a) => a.id === t.accountId)) {
    errors.account = 'Escolha uma conta.';
  }
  if (t.refund && t.cardId === undefined) errors.account = 'Escolha o cartão que recebeu o estorno.';
  if (t.foreign) {
    const f = t.foreign;
    const pos = (v: number) => Number.isSafeInteger(v) && v > 0;
    if (t.cardId === undefined || !pos(f.amountMinor) || !pos(f.rateMicro) || !Number.isInteger(f.iofBps) || f.iofBps < 0 || f.iofBps > 10000) {
      errors.foreign = 'Confira o valor na moeda, a cotação e o IOF (0 a 100%).';
    }
  }

  if (t.type === 'transferencia') {
    if (t.toCardId !== undefined) {
      if (!data.cards.some((c) => c.id === t.toCardId)) errors.toAccount = 'Cartão de destino inválido.';
    } else if (!t.toAccountId || !data.accounts.some((a) => a.id === t.toAccountId)) {
      errors.toAccount = 'Escolha a conta de destino.';
    } else if (t.toAccountId === t.accountId) {
      errors.toAccount = 'A conta de destino deve ser diferente da de origem.';
    }
  } else {
    const cat = data.categories.find((c) => c.id === t.categoryId);
    if (!cat) errors.category = 'Escolha uma categoria.';
    else if (cat.kind !== t.type) {
      errors.category = t.type === 'receita' ? 'Escolha uma categoria de receita.' : 'Escolha uma categoria de despesa.';
    }
  }
  return errors;
}

type CardField = 'name' | 'closingDay' | 'dueDay' | 'limit' | 'payFrom' | 'annualFee';

export function validateCard(c: Omit<CreditCard, 'id' | 'source'>, data: FinanceData, editingId?: string): Partial<Record<CardField, string>> {
  const errors: Partial<Record<CardField, string>> = {};
  const name = c.name.trim();
  if (!name) errors.name = 'Dê um nome ao cartão.';
  else if (data.cards.some((x) => x.id !== editingId && x.name.toLowerCase() === name.toLowerCase())) {
    errors.name = 'Já existe um cartão com esse nome.';
  }
  const day = (d: number) => Number.isInteger(d) && d >= 1 && d <= 31;
  if (!day(c.closingDay)) errors.closingDay = 'Escolha um dia de 1 a 31.';
  if (!day(c.dueDay)) errors.dueDay = 'Escolha um dia de 1 a 31.';
  else if (c.dueDay === c.closingDay) errors.dueDay = 'O vencimento precisa ser em outro dia que o fechamento.';
  if (c.limitMinor !== undefined && (!Number.isSafeInteger(c.limitMinor) || c.limitMinor <= 0)) {
    errors.limit = 'Informe um limite maior que zero, ou deixe em branco.';
  }
  if (c.annualFee) {
    const f = c.annualFee;
    if (!Number.isSafeInteger(f.amountMinor) || f.amountMinor < f.installments || !Number.isInteger(f.installments)
      || f.installments < 1 || f.installments > 12 || !Number.isInteger(f.month) || f.month < 1 || f.month > 12) {
      errors.annualFee = 'Informe um valor maior que zero, ou deixe em branco.';
    }
  }
  if (c.payFromAccountId !== undefined && !data.accounts.some((a) => a.id === c.payFromAccountId)) {
    errors.payFrom = 'Escolha uma conta válida.';
  }
  return errors;
}

export const FOREIGN_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'CHF'] as const;

type AssetField = 'name' | 'ticker' | 'cdi';

export function validateAsset(a: Omit<InvestmentAsset, 'id' | 'source'>, data: FinanceData, editingId?: string): Partial<Record<AssetField, string>> {
  const errors: Partial<Record<AssetField, string>> = {};
  if (!a.name.trim()) errors.name = 'Dê um nome ao investimento.';
  if (a.kind === 'acao' || a.kind === 'fii') {
    if (!/^[A-Z0-9]{4}\d{1,2}$/.test(a.ticker ?? '')) errors.ticker = 'Informe o código da B3, como PETR4 ou MXRF11.';
  } else if (a.kind === 'moeda' && !FOREIGN_CURRENCIES.some((c) => c === a.ticker)) errors.ticker = 'Escolha uma moeda.';
  if (!errors.ticker && a.ticker && data.investments.some((x) => x.id !== editingId && x.ticker === a.ticker)) {
    errors.ticker = 'Você já tem esse investimento. Registre um novo aporte nele.';
  }
  if (a.kind === 'cdi' && (!Number.isInteger(a.cdiBps) || a.cdiBps! <= 0 || a.cdiBps! > 100_000)) {
    errors.cdi = 'Informe o percentual do CDI, como 100 ou 112,5.';
  }
  return errors;
}

type MoveField = 'date' | 'quantity' | 'amount' | 'account';

export function validateMove(
  m: Omit<InvestmentMove, 'id' | 'source' | 'createdAt'>, asset: InvestmentAsset, data: FinanceData, today: IsoDate, editingId?: string,
): Partial<Record<MoveField, string>> {
  const errors: Partial<Record<MoveField, string>> = {};
  const pos = (v?: number) => Number.isSafeInteger(v) && v! > 0;
  if (!isValidIsoDate(m.date)) errors.date = 'Informe uma data válida.';
  else if (m.date > today) errors.date = 'A data não pode ser no futuro.';
  if (!moveTypesFor(asset.kind).includes(m.type)) errors.amount = 'Esse tipo de movimentação não vale para este investimento.';
  else if (m.type !== 'quantidade' && !pos(m.amountMinor)) errors.amount = 'Informe um valor maior que zero.';
  if (m.accountId !== undefined && !data.accounts.some((a) => a.id === m.accountId)) errors.account = 'Escolha de onde veio ou para onde foi o dinheiro.';
  const needsQty = isUnitKind(asset.kind) && m.type !== 'provento';
  if (needsQty && !pos(m.quantityMicro)) errors.quantity = 'Informe uma quantidade maior que zero.';
  if (needsQty && !errors.quantity && !errors.date) {
    const others = data.investmentMoves.filter((x) => x.assetId === asset.id && x.id !== editingId);
    if (oversold([...others, { ...m, id: '', source: 'manual', createdAt: new Date().toISOString() }])) {
      errors.quantity = m.type === 'quantidade'
        ? 'Não havia posição nessa data.'
        : 'As vendas passariam da quantidade que você tinha. Confira quantidade e data.';
    }
  }
  return errors;
}
