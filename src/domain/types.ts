/** Moeda ISO 4217. Por enquanto só BRL é usada nos lançamentos. */
export type Currency = 'BRL';

/** Data local no formato AAAA-MM-DD (sem fuso: é o dia em que o fato ocorreu). */
export type IsoDate = string;
/** Mês no formato AAAA-MM. */
export type YearMonth = string;

/** Moedas com cotação PTAX no Banco Central e duas casas decimais. */
export type ForeignCurrency = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'CHF';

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
  /** Anuidade: todo ano aparece para confirmar; nunca é lançada sozinha. */
  annualFee?: AnnualFee;
  source: DataSource;
  archivedAt?: string;
}

export interface AnnualFee {
  /** Valor total do ano, em centavos. */
  amountMinor: number;
  installments: number;
  /** Mês da cobrança (1–12). */
  month: number;
  skippedYears: number[];
}

/** Compra feita em outra moeda: guarda como o valor em reais foi formado. */
export interface ForeignAmount {
  currency: ForeignCurrency;
  /** Valor da compra inteira na moeda original, em centavos dela. */
  amountMinor: number;
  /** Reais por unidade da moeda, em milionésimos (5,7713 -> 5771300). */
  rateMicro: number;
  /** IOF em centésimos de por cento (3,5% -> 350). */
  iofBps: number;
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
  /** Estorno/crédito na fatura: despesa que SUBTRAI (só em lançamentos no cartão). */
  refund?: true;
  foreign?: ForeignAmount;
  /** Ano da anuidade que este lançamento registra. */
  annualFeeYear?: number;
  /** Derivado de uma movimentação de investimento; nunca é salvo. */
  investmentMoveId?: string;
  /** Veio da leitura de uma imagem: "<imagem>/<sugestão>". Continua mesmo depois que a imagem é apagada. */
  imageRef?: string;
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
  investments: InvestmentAsset[];
  investmentMoves: InvestmentMove[];
  market: MarketData;
}

export type InvestmentKind = 'acao' | 'fii' | 'cdi' | 'moeda' | 'outro';

export interface InvestmentAsset {
  id: string;
  kind: InvestmentKind;
  name: string;
  /** Código na B3 (acao/fii) ou moeda (moeda). */
  ticker?: string;
  /** Só em 'cdi': 100% do CDI = 10000. */
  cdiBps?: number;
  source: DataSource;
}

/**
 * compra/venda: aporte e resgate (ou aplicação e saque).
 * provento: dividendo, JCP, rendimento recebido em conta.
 * quantidade: desdobramento, grupamento ou bonificação (nova quantidade total).
 * saldo: valor total informado por você numa data (cdi/outro).
 */
export type MoveType = 'compra' | 'venda' | 'provento' | 'quantidade' | 'saldo';

export interface InvestmentMove {
  id: string;
  assetId: string;
  type: MoveType;
  date: IsoDate;
  /** Em milionésimos de unidade. compra/venda: negociada; quantidade: nova quantidade total. */
  quantityMicro?: number;
  /** Valor total em centavos (com taxas). Ausente em 'quantidade'. */
  amountMinor?: number;
  /** Resgate que encerra a posição (cdi/outro). */
  closes?: true;
  /** Conta de onde saiu/entrou o dinheiro. Ausente = não mexe em conta (posição antiga). */
  accountId?: string;
  source: DataSource;
  createdAt: string;
}

export type QuoteSource = 'brapi' | 'bcb' | 'manual' | 'demo';

export interface Quote {
  /** Reais por unidade, em milionésimos. */
  priceMicro: number;
  /** Data (ou data e hora) a que o preço se refere. */
  asOf: string;
  /** Quando o app obteve o preço. */
  fetchedAt: string;
  source: QuoteSource;
}

export interface CdiSeries {
  /** Início do período consultado. */
  from: IsoDate;
  /** Taxa do dia em milionésimos de por cento (0,050788% -> 50788). */
  rates: Record<IsoDate, number>;
}

export interface MarketData {
  /** Chave: "B3:PETR4" ou "FX:USD". */
  quotes: Record<string, Quote>;
  cdi: CdiSeries | null;
}
