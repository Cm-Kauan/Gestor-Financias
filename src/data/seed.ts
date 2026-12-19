import { cycleFor, planInstallments, statementFor, statementMonthForDate } from '../domain/cards';
import { daysInMonth, monthOf, shiftMonth, todayIso } from '../domain/dates';
import type { Account, Category, CreditCard, FinanceData, InvestmentAsset, InvestmentMove, Recurrence, Transaction } from '../domain/types';

export const defaultAccounts: Account[] = [
  { id: 'acc-corrente', name: 'Conta corrente', kind: 'corrente', currency: 'BRL', openingBalanceMinor: 0 },
  { id: 'acc-poupanca', name: 'Poupança', kind: 'poupanca', currency: 'BRL', openingBalanceMinor: 0 },
  { id: 'acc-carteira', name: 'Dinheiro', kind: 'carteira', currency: 'BRL', openingBalanceMinor: 0 },
];

export const defaultCategories: Category[] = [
  { id: 'cat-salario', name: 'Salário', kind: 'receita' },
  { id: 'cat-extra', name: 'Renda extra', kind: 'receita' },
  { id: 'cat-rendimentos', name: 'Rendimentos', kind: 'receita' },
  { id: 'cat-moradia', name: 'Moradia', kind: 'despesa' },
  { id: 'cat-mercado', name: 'Mercado', kind: 'despesa' },
  { id: 'cat-transporte', name: 'Transporte', kind: 'despesa' },
  { id: 'cat-alimentacao', name: 'Alimentação fora', kind: 'despesa' },
  { id: 'cat-saude', name: 'Saúde', kind: 'despesa' },
  { id: 'cat-lazer', name: 'Lazer', kind: 'despesa' },
  { id: 'cat-assinaturas', name: 'Assinaturas', kind: 'despesa' },
  { id: 'cat-educacao', name: 'Educação', kind: 'despesa' },
  { id: 'cat-outros', name: 'Outros', kind: 'despesa' },
];

/** Dados vazios: só contas e categorias padrão. */
export function emptyData(): FinanceData {
  return {
    accounts: defaultAccounts, categories: defaultCategories, transactions: [], recurrences: [], cards: [],
    investments: [], investmentMoves: [], market: { quotes: {}, cdi: null },
  };
}

const DEMO_CARD: CreditCard = {
  id: 'demo-card',
  name: 'Cartão (exemplo)',
  closingDay: 3,
  dueDay: 10,
  limitMinor: 600000,
  payFromAccountId: 'acc-corrente',
  source: 'demo',
};

/** acc: conta; 'card' = no cartão de exemplo. */
type Row = [day: number, type: Transaction['type'], reais: number, desc: string, cat?: string, acc?: string, to?: string, rec?: string];

// Valores FICTÍCIOS, só para demonstrar o app.
const monthTemplate: Row[] = [
  [5, 'receita', 4800, 'Salário (exemplo)', 'cat-salario', undefined, undefined, 'demo-rec-salario'],
  [6, 'transferencia', 600, 'Guardar na poupança', undefined, 'acc-corrente', 'acc-poupanca'],
  [7, 'despesa', 1350, 'Aluguel', 'cat-moradia', undefined, undefined, 'demo-rec-aluguel'],
  [8, 'despesa', 189.9, 'Conta de luz e internet', 'cat-moradia'],
  [9, 'despesa', 412.37, 'Compra do mês', 'cat-mercado'],
  [11, 'despesa', 55.9, 'Streaming e música', 'cat-assinaturas', 'card', undefined, 'demo-rec-streaming'],
  [12, 'despesa', 180, 'Combustível', 'cat-transporte', 'card'],
  [14, 'despesa', 68.5, 'Almoço fora', 'cat-alimentacao', 'card'],
  [16, 'despesa', 120, 'Farmácia', 'cat-saude'],
  [17, 'transferencia', 200, 'Saque para dinheiro', undefined, 'acc-corrente', 'acc-carteira'],
  [18, 'receita', 350, 'Freela (exemplo)', 'cat-extra'],
  [19, 'despesa', 96.4, 'Feira', 'cat-mercado', 'acc-carteira'],
  [21, 'despesa', 150, 'Cinema e jantar', 'cat-lazer', 'card'],
  [23, 'despesa', 42.6, 'Aplicativo de transporte', 'cat-transporte', 'card'],
  [25, 'despesa', 230, 'Curso online', 'cat-educacao'],
  [27, 'despesa', 138.15, 'Reposição mercado', 'cat-mercado'],
  [28, 'receita', 12.84, 'Rendimento poupança', 'cat-rendimentos', 'acc-poupanca'],
];

const MONTHS = 3;

/** Três meses de dados fictícios terminando hoje (não cria lançamentos no futuro, exceto parcelas já compradas). */
export function demoData(now: Date = new Date()): FinanceData {
  const today = todayIso(now);
  const current = monthOf(today);
  const start = shiftMonth(current, -(MONTHS - 1));
  const stamp = now.toISOString();
  const transactions: Transaction[] = [];
  const base = { currency: 'BRL' as const, source: 'demo' as const, status: 'confirmado' as const, createdAt: stamp, updatedAt: stamp };

  for (let back = MONTHS - 1; back >= 0; back--) {
    const ym = shiftMonth(current, -back);
    // Pequena variação por mês para os gráficos não ficarem idênticos.
    const factor = [1, 0.94, 1.08][back]!;
    for (const [day, type, reais, desc, cat, acc, to, rec] of monthTemplate) {
      const date = `${ym}-${String(Math.min(day, daysInMonth(ym))).padStart(2, '0')}`;
      if (date > today) continue;
      const varies = type === 'despesa' && !rec && cat !== 'cat-moradia';
      const onCard = acc === 'card';
      transactions.push({
        ...base,
        id: `demo-${ym}-${day}-${transactions.length}`,
        type,
        amountMinor: Math.round(reais * 100 * (varies ? factor : 1)),
        occurredAt: date,
        description: desc,
        accountId: onCard ? undefined : acc ?? 'acc-corrente',
        cardId: onCard ? DEMO_CARD.id : undefined,
        statementMonth: onCard ? statementMonthForDate(DEMO_CARD, date) : undefined,
        toAccountId: to,
        categoryId: cat,
        recurrenceId: rec,
        recurrenceMonth: rec ? ym : undefined,
      });
    }
  }

  // Compra parcelada: notebook em 10x, no primeiro mês do exemplo.
  const notebookDate = `${start}-20`;
  if (notebookDate <= today) {
    for (const p of planInstallments(DEMO_CARD, 360000, notebookDate, 10)) {
      transactions.push({
        ...base,
        id: `demo-notebook-${p.index}`,
        type: 'despesa',
        amountMinor: p.amountMinor,
        occurredAt: p.occurredAt,
        description: 'Notebook (exemplo)',
        cardId: DEMO_CARD.id,
        statementMonth: p.statementMonth,
        categoryId: 'cat-educacao',
        purchaseId: 'demo-notebook',
        installmentIndex: p.index,
        installmentCount: p.count,
      });
    }
  }

  // Faturas já vencidas aparecem pagas no vencimento, a partir da conta corrente.
  for (let m = start; m <= shiftMonth(current, 1); m = shiftMonth(m, 1)) {
    const s = statementFor(DEMO_CARD, m, transactions, today);
    const due = cycleFor(DEMO_CARD, m).dueDate;
    if (s.totalMinor > 0 && due <= today) {
      transactions.push({
        ...base,
        id: `demo-pay-${m}`,
        type: 'transferencia',
        amountMinor: s.totalMinor,
        occurredAt: due,
        description: `Pagamento fatura ${DEMO_CARD.name}`,
        accountId: 'acc-corrente',
        toCardId: DEMO_CARD.id,
        statementMonth: m,
      });
    }
  }

  const recurrences: Recurrence[] = monthTemplate
    .filter((r) => r[7])
    .map(([day, type, reais, desc, cat, acc, to, rec]) => ({
      id: rec!,
      type,
      amountMinor: Math.round(reais * 100),
      description: desc,
      accountId: acc === 'card' ? undefined : acc ?? 'acc-corrente',
      cardId: acc === 'card' ? DEMO_CARD.id : undefined,
      toAccountId: to,
      categoryId: cat,
      dayOfMonth: day,
      startMonth: start,
      paused: false,
      skippedMonths: [],
      source: 'demo',
      createdAt: stamp,
    }));

  // Investimentos FICTÍCIOS, sem conta de origem para não mexer nos saldos. Preços de exemplo até a 1ª atualização.
  const investments: InvestmentAsset[] = [
    { id: 'demo-inv-acao', kind: 'acao', name: 'PETR4 (exemplo)', ticker: 'PETR4', source: 'demo' },
    { id: 'demo-inv-cdi', kind: 'cdi', name: 'CDB 100% do CDI (exemplo)', cdiBps: 10000, source: 'demo' },
    { id: 'demo-inv-usd', kind: 'moeda', name: 'Dólar (exemplo)', ticker: 'USD', source: 'demo' },
  ];
  const buy = (id: string, assetId: string, amountMinor: number, units?: number): InvestmentMove => ({
    id, assetId, type: 'compra', date: `${start}-10`, amountMinor, quantityMicro: units === undefined ? undefined : units * 1_000_000, source: 'demo', createdAt: stamp,
  });
  const investmentMoves = [
    buy('demo-mv-acao', 'demo-inv-acao', 76000, 20),
    buy('demo-mv-cdi', 'demo-inv-cdi', 500000),
    buy('demo-mv-usd', 'demo-inv-usd', 110000, 200),
  ];
  const demoQuote = (priceMicro: number) => ({ priceMicro, asOf: today, fetchedAt: stamp, source: 'demo' as const });

  // Sem saldo inicial de exemplo: ao remover os exemplos, nada fictício pode ficar para trás.
  return {
    accounts: defaultAccounts, categories: defaultCategories, transactions, recurrences, cards: [DEMO_CARD],
    investments, investmentMoves,
    market: { quotes: { 'B3:PETR4': demoQuote(40_000_000), 'FX:USD': demoQuote(5_700_000) }, cdi: null },
  };
}
