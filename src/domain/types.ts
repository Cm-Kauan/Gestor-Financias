/** Moeda ISO 4217. Por enquanto só BRL é usada nos lançamentos. */
export type Currency = 'BRL';

/** Data local no formato AAAA-MM-DD (sem fuso: é o dia em que o fato ocorreu). */
export type IsoDate = string;
/** Mês no formato AAAA-MM. */
export type YearMonth = string;

export type AccountKind = 'corrente' | 'poupanca' | 'carteira' | 'outra';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  currency: Currency;
  archivedAt?: string;
}

export type CategoryKind = 'receita' | 'despesa';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  archivedAt?: string;
}

export type TransactionType = 'receita' | 'despesa' | 'transferencia';
export type TransactionSource = 'manual' | 'demo';
export type TransactionStatus = 'confirmado' | 'em_revisao';

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Valor em centavos, sempre inteiro e positivo. O sinal vem de `type`. */
  amountMinor: number;
  currency: Currency;
  occurredAt: IsoDate;
  description: string;
  /** Conta de origem (despesa/transferência) ou destino (receita). */
  accountId: string;
  /** Só em transferências: conta que recebe. */
  toAccountId?: string;
  /** Receitas e despesas têm categoria; transferências não. */
  categoryId?: string;
  source: TransactionSource;
  status: TransactionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceData {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
}
