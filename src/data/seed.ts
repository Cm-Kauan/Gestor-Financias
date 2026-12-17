import { shiftMonth, todayIso, monthOf, daysInMonth } from '../domain/dates';
import type { Account, Category, FinanceData, Transaction } from '../domain/types';

export const defaultAccounts: Account[] = [
  { id: 'acc-corrente', name: 'Conta corrente', kind: 'corrente', currency: 'BRL' },
  { id: 'acc-poupanca', name: 'Poupança', kind: 'poupanca', currency: 'BRL' },
  { id: 'acc-carteira', name: 'Dinheiro', kind: 'carteira', currency: 'BRL' },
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
  return { accounts: defaultAccounts, categories: defaultCategories, transactions: [] };
}

type Row = [day: number, type: Transaction['type'], reais: number, desc: string, cat?: string, acc?: string, to?: string];

// Valores FICTÍCIOS, só para demonstrar o app.
const monthTemplate: Row[] = [
  [5, 'receita', 4800, 'Salário (exemplo)', 'cat-salario'],
  [6, 'transferencia', 600, 'Guardar na poupança', undefined, 'acc-corrente', 'acc-poupanca'],
  [7, 'despesa', 1350, 'Aluguel', 'cat-moradia'],
  [8, 'despesa', 189.9, 'Conta de luz e internet', 'cat-moradia'],
  [9, 'despesa', 412.37, 'Compra do mês', 'cat-mercado'],
  [11, 'despesa', 55.9, 'Streaming e música', 'cat-assinaturas'],
  [12, 'despesa', 180, 'Combustível', 'cat-transporte'],
  [14, 'despesa', 68.5, 'Almoço fora', 'cat-alimentacao'],
  [16, 'despesa', 120, 'Farmácia', 'cat-saude'],
  [17, 'transferencia', 200, 'Saque para dinheiro', undefined, 'acc-corrente', 'acc-carteira'],
  [18, 'receita', 350, 'Freela (exemplo)', 'cat-extra'],
  [19, 'despesa', 96.4, 'Feira', 'cat-mercado', 'acc-carteira'],
  [21, 'despesa', 150, 'Cinema e jantar', 'cat-lazer'],
  [23, 'despesa', 42.6, 'Aplicativo de transporte', 'cat-transporte'],
  [25, 'despesa', 230, 'Curso online', 'cat-educacao'],
  [27, 'despesa', 138.15, 'Reposição mercado', 'cat-mercado'],
  [28, 'receita', 12.84, 'Rendimento poupança', 'cat-rendimentos', 'acc-poupanca'],
];

/** Três meses de dados fictícios terminando hoje (não cria lançamentos no futuro). */
export function demoData(now: Date = new Date()): FinanceData {
  const today = todayIso(now);
  const current = monthOf(today);
  const stamp = now.toISOString();
  const transactions: Transaction[] = [];
  for (let back = 2; back >= 0; back--) {
    const ym = shiftMonth(current, -back);
    // Pequena variação por mês para os gráficos não ficarem idênticos.
    const factor = [1.08, 0.94, 1][back]!;
    for (const [day, type, reais, desc, cat, acc, to] of monthTemplate) {
      const date = `${ym}-${String(Math.min(day, daysInMonth(ym))).padStart(2, '0')}`;
      if (date > today) continue;
      const varies = type === 'despesa' && cat !== 'cat-moradia' && cat !== 'cat-assinaturas';
      const amountMinor = Math.round(reais * 100 * (varies ? factor : 1));
      transactions.push({
        id: `demo-${ym}-${day}-${transactions.length}`,
        type,
        amountMinor,
        currency: 'BRL',
        occurredAt: date,
        description: desc,
        accountId: acc ?? 'acc-corrente',
        toAccountId: to,
        categoryId: cat,
        source: 'demo',
        status: 'confirmado',
        createdAt: stamp,
        updatedAt: stamp,
      });
    }
  }
  return { accounts: defaultAccounts, categories: defaultCategories, transactions };
}
