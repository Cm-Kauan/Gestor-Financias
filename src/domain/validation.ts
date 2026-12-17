import { isValidIsoDate } from './dates';
import type { FinanceData, Transaction } from './types';

/** Valida um lançamento contra os dados existentes. Retorna mensagens por campo. */
export function validateTransaction(
  t: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
  data: FinanceData,
): Partial<Record<'amount' | 'date' | 'description' | 'account' | 'toAccount' | 'category', string>> {
  const errors: ReturnType<typeof validateTransaction> = {};
  if (!Number.isSafeInteger(t.amountMinor) || t.amountMinor <= 0) {
    errors.amount = 'Informe um valor maior que zero, com até 2 casas decimais.';
  }
  if (!isValidIsoDate(t.occurredAt)) errors.date = 'Informe uma data válida.';
  if (t.description.trim().length === 0) errors.description = 'Descreva o lançamento.';
  if (t.description.length > 120) errors.description = 'Use no máximo 120 caracteres.';

  const account = data.accounts.find((a) => a.id === t.accountId);
  if (!account) errors.account = 'Escolha uma conta.';

  if (t.type === 'transferencia') {
    if (!t.toAccountId || !data.accounts.some((a) => a.id === t.toAccountId)) {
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
