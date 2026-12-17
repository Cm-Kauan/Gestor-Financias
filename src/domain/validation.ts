import { isValidIsoDate } from './dates';
import type { CreditCard, FinanceData, Transaction } from './types';

export const MAX_INSTALLMENTS = 48;

type Field = 'amount' | 'date' | 'description' | 'account' | 'toAccount' | 'category' | 'installments';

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
  } else if (!data.accounts.some((a) => a.id === t.accountId)) {
    errors.account = 'Escolha uma conta.';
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

type CardField = 'name' | 'closingDay' | 'dueDay' | 'limit' | 'payFrom';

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
  if (c.payFromAccountId !== undefined && !data.accounts.some((a) => a.id === c.payFromAccountId)) {
    errors.payFrom = 'Escolha uma conta válida.';
  }
  return errors;
}
