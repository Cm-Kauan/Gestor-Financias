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
  /** Saldo antes do primeiro lançamento registrado, em centavos. Pode ser negativo. */
  openingBalanceMinor: number;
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
export type DataSource = 'manual' | 'demo';

export interface CreditCard {
  id: string;
  name: string;
  /** Dia em que a fatura fecha (1–31; em meses curtos, o último dia). */
  closingDay: number;
  /** Dia do vencimento (1–31). Se for menor ou igual ao fechamento, vence no mês seguinte. */
  dueDay: number;
  /** Limite informado por você, em centavos. Opcional. */
  limitMinor?: number;
  /** Conta sugerida para pagar a fatura. */
  payFromAccountId?: string;
  source: DataSource;
  archivedAt?: string;
}
export type TransactionSource = DataSource;
export type TransactionStatus = 'confirmado' | 'em_revisao';

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Valor em centavos, sempre inteiro e positivo. O sinal vem de `type`. */
  amountMinor: number;
  currency: Currency;
  occurredAt: IsoDate;
  description: string;
  /** Conta de origem (despesa/transferência) ou destino (receita). Ausente em compras no cartão. */
  accountId?: string;
  /** Compra no cartão de crédito: a despesa é a compra; a conta só muda quando a fatura é paga. */
  cardId?: string;
  /** Fatura (mês de fechamento, AAAA-MM) da compra no cartão ou do pagamento. */
  statementMonth?: YearMonth;
  /** Parcelas da mesma compra compartilham o purchaseId. */
  purchaseId?: string;
  /** 1 = primeira parcela. */
  installmentIndex?: number;
  installmentCount?: number;
  /** Só em transferências: conta que recebe. */
  toAccountId?: string;
  /** Pagamento de fatura: transferência da conta para o cartão. */
  toCardId?: string;
  /** Receitas e despesas têm categoria; transferências não. */
  categoryId?: string;
  source: TransactionSource;
  status: TransactionStatus;
  /** Quando o lançamento confirma uma ocorrência de uma recorrência. */
  recurrenceId?: string;
  recurrenceMonth?: YearMonth;
  createdAt: string;
  updatedAt: string;
}

/**
 * Lançamento que se repete todo mês (aluguel, salário, assinaturas).
 * Nunca vira lançamento sozinho: cada mês aparece como "a confirmar".
 */
export interface Recurrence {
  id: string;
  type: TransactionType;
  amountMinor: number;
  description: string;
  accountId?: string;
  /** Assinaturas cobradas no cartão. */
  cardId?: string;
  toAccountId?: string;
  categoryId?: string;
  /** 1–31. Em meses mais curtos, usa o último dia do mês. */
  dayOfMonth: number;
  startMonth: YearMonth;
  endMonth?: YearMonth;
  paused: boolean;
  /** Meses que você escolheu pular. */
  skippedMonths: YearMonth[];
  source: DataSource;
  createdAt: string;
}

export interface FinanceData {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  recurrences: Recurrence[];
  cards: CreditCard[];
}
