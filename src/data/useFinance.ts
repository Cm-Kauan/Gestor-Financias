import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { planInstallments } from '../domain/cards';
import { todayIso } from '../domain/dates';
import { allTransactions, isUnitKind, oversold } from '../domain/investments';
import { dueOccurrences, type Occurrence } from '../domain/recurrence';
import type { Account, Category, CdiSeries, CreditCard, FinanceData, InvestmentAsset, InvestmentMove, Quote, Recurrence, Transaction, YearMonth } from '../domain/types';
import { demoData, emptyData } from './seed';
import { localStorageStore, type FinanceStore } from './storage';

/**
 * O que um formulário produz. Para compras no cartão, `installmentCount` é o número de parcelas
 * da compra inteira; o app transforma isso em uma parcela por fatura.
 */
export type TxDraft = Omit<
  Transaction,
  | 'id' | 'createdAt' | 'updatedAt' | 'source' | 'status' | 'currency' | 'recurrenceId' | 'recurrenceMonth'
  | 'statementMonth' | 'purchaseId' | 'installmentIndex' | 'annualFeeYear' | 'investmentMoveId' | 'imageRef'
>;
export type AssetInput = Omit<InvestmentAsset, 'id' | 'source'>;
export type MoveInput = Omit<InvestmentMove, 'id' | 'source' | 'createdAt'>;
export type AccountPatch = Partial<Pick<Account, 'name' | 'kind' | 'openingBalanceMinor' | 'archivedAt'>>;
export type RecurrencePatch = Partial<Pick<Recurrence, 'amountMinor' | 'description' | 'dayOfMonth' | 'paused' | 'endMonth'>>;
export type CardInput = Omit<CreditCard, 'id' | 'source'>;

type Action =
  | { type: 'replace'; data: FinanceData }
  | { type: 'addTxs'; txs: Transaction[] }
  | { type: 'replaceTxs'; removeIds: string[]; add: Transaction[] }
  | { type: 'updateTx'; id: string; draft: TxDraft; now: string }
  | { type: 'addCategory'; category: Category }
  | { type: 'renameCategory'; id: string; name: string }
  | { type: 'addAccount'; account: Account }
  | { type: 'updateAccount'; id: string; patch: AccountPatch }
  | { type: 'addCard'; card: CreditCard }
  | { type: 'updateCard'; id: string; patch: Partial<CardInput> }
  | { type: 'addRecurrence'; recurrence: Recurrence }
  | { type: 'updateRecurrence'; id: string; patch: RecurrencePatch }
  | { type: 'removeRecurrence'; id: string }
  | { type: 'skipOccurrence'; id: string; month: YearMonth }
  | { type: 'addAsset'; asset: InvestmentAsset }
  | { type: 'updateAsset'; id: string; patch: Partial<AssetInput> }
  | { type: 'removeAsset'; id: string }
  | { type: 'putMoves'; moves: InvestmentMove[]; asset?: InvestmentAsset }
  | { type: 'removeMove'; id: string }
  | { type: 'mergeMarket'; quotes: Record<string, Quote>; cdi?: CdiSeries }
  | { type: 'removeDemo' };

function reducer(state: FinanceData, a: Action): FinanceData {
  switch (a.type) {
    case 'replace':
      return a.data;
    case 'addTxs':
      return { ...state, transactions: [...state.transactions, ...a.txs] };
    case 'replaceTxs': {
      const drop = new Set(a.removeIds);
      return { ...state, transactions: [...state.transactions.filter((t) => !drop.has(t.id)), ...a.add] };
    }
    case 'updateTx':
      return {
        ...state,
        transactions: state.transactions.map((t) =>
          // Editar não muda a origem (demo/manual) nem o vínculo com a recorrência.
          t.id === a.id ? { ...t, ...cleanDraft(a.draft), installmentCount: undefined, updatedAt: a.now } : t,
        ),
      };
    case 'addCategory':
      return { ...state, categories: [...state.categories, a.category] };
    case 'renameCategory':
      return { ...state, categories: state.categories.map((c) => (c.id === a.id ? { ...c, name: a.name } : c)) };
    case 'addAccount':
      return { ...state, accounts: [...state.accounts, a.account] };
    case 'updateAccount':
      return { ...state, accounts: state.accounts.map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) };
    case 'addCard':
      return { ...state, cards: [...state.cards, a.card] };
    case 'updateCard':
      // Mudar fechamento/vencimento não move compras antigas: cada uma guarda a fatura em que caiu.
      return { ...state, cards: state.cards.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)) };
    case 'addRecurrence':
      return { ...state, recurrences: [...state.recurrences, a.recurrence] };
    case 'updateRecurrence':
      return { ...state, recurrences: state.recurrences.map((r) => (r.id === a.id ? { ...r, ...a.patch } : r)) };
    case 'removeRecurrence':
      // Lançamentos já confirmados ficam: são fatos que aconteceram.
      return { ...state, recurrences: state.recurrences.filter((r) => r.id !== a.id) };
    case 'skipOccurrence':
      return {
        ...state,
        recurrences: state.recurrences.map((r) =>
          r.id === a.id && !r.skippedMonths.includes(a.month) ? { ...r, skippedMonths: [...r.skippedMonths, a.month] } : r,
        ),
      };
    case 'addAsset':
      return { ...state, investments: [...state.investments, a.asset] };
    case 'updateAsset':
      return { ...state, investments: state.investments.map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) };
    case 'removeAsset':
      return {
        ...state,
        investments: state.investments.filter((x) => x.id !== a.id),
        investmentMoves: state.investmentMoves.filter((m) => m.assetId !== a.id),
      };
    case 'putMoves': {
      const ids = new Set(a.moves.map((m) => m.id));
      return {
        ...state,
        investments: a.asset ? [...state.investments.filter((x) => x.id !== a.asset!.id), a.asset] : state.investments,
        investmentMoves: [...state.investmentMoves.filter((m) => !ids.has(m.id)), ...a.moves],
      };
    }
    case 'removeMove':
      return { ...state, investmentMoves: state.investmentMoves.filter((m) => m.id !== a.id) };
    case 'mergeMarket':
      return { ...state, market: { quotes: { ...state.market.quotes, ...a.quotes }, cdi: a.cdi ?? state.market.cdi } };
    case 'removeDemo': {
      const investmentMoves = state.investmentMoves.filter((m) => m.source !== 'demo');
      const usedAssets = new Set(investmentMoves.map((m) => m.assetId));
      const transactions = state.transactions.filter((t) => t.source !== 'demo');
      // Um cartão de exemplo que você já usou em lançamentos reais fica (vira seu).
      const used = new Set(transactions.flatMap((t) => [t.cardId, t.toCardId]).filter(Boolean));
      return {
        ...state,
        transactions,
        recurrences: state.recurrences.filter((r) => r.source !== 'demo'),
        cards: state.cards
          .filter((c) => c.source !== 'demo' || used.has(c.id))
          .map((c) => (c.source === 'demo' ? { ...c, source: 'manual' as const } : c)),
        investmentMoves,
        investments: state.investments
          .filter((x) => x.source !== 'demo' || usedAssets.has(x.id))
          .map((x) => (x.source === 'demo' ? { ...x, source: 'manual' as const } : x)),
        market: { ...state.market, quotes: Object.fromEntries(Object.entries(state.market.quotes).filter(([, q]) => q.source !== 'demo')) },
      };
    }
  }
}

/** Mantém só os campos que fazem sentido para o tipo do lançamento. */
function cleanDraft(d: TxDraft): TxDraft {
  const description = d.description.trim();
  if (d.type === 'transferencia') return { ...d, description, categoryId: undefined, cardId: undefined, installmentCount: undefined, refund: undefined, foreign: undefined };
  if (d.cardId) return { ...d, description, accountId: undefined, toAccountId: undefined, toCardId: undefined };
  return { ...d, description, toAccountId: undefined, toCardId: undefined, cardId: undefined, installmentCount: undefined, refund: undefined, foreign: undefined };
}

function newId(): string {
  // crypto.randomUUID só existe em contexto seguro (https/localhost); no celular via Wi-Fi (http) usa o reserva.
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Transforma um rascunho em lançamentos. Compra no cartão vira uma parcela por fatura
 * (mesmo à vista: 1 parcela), cada uma com a fatura em que cai.
 */
function expand(draft: TxDraft, cards: CreditCard[], extra: Partial<Transaction> = {}, keepPurchaseId?: string): Transaction[] {
  const now = new Date().toISOString();
  const d = cleanDraft(draft);
  const common = { currency: 'BRL' as const, source: 'manual' as const, status: 'confirmado' as const, createdAt: now, updatedAt: now };
  const card = d.cardId ? cards.find((c) => c.id === d.cardId) : undefined;
  if (!card) return [{ ...d, ...common, id: newId(), ...extra }];

  const plan = planInstallments(card, d.amountMinor, d.occurredAt, d.installmentCount ?? 1);
  const purchaseId = plan.length > 1 ? keepPurchaseId ?? newId() : undefined;
  return plan.map((p) => ({
    ...d,
    ...common,
    id: newId(),
    amountMinor: p.amountMinor,
    occurredAt: p.occurredAt,
    statementMonth: p.statementMonth,
    purchaseId,
    installmentIndex: plan.length > 1 ? p.index : undefined,
    installmentCount: plan.length > 1 ? p.count : undefined,
    ...extra,
  }));
}

/** Todas as parcelas da mesma compra (ou só o próprio lançamento). */
export function purchaseGroup(data: FinanceData, tx: Transaction): Transaction[] {
  if (!tx.purchaseId) return [tx];
  return data.transactions
    .filter((t) => t.purchaseId === tx.purchaseId)
    .sort((a, b) => (a.installmentIndex ?? 0) - (b.installmentIndex ?? 0));
}

/** Rascunho que representa a compra inteira (para editar uma compra parcelada). */
export function draftForEdit(data: FinanceData, tx: Transaction): TxDraft {
  const group = purchaseGroup(data, tx);
  const first = group[0]!;
  return {
    type: first.type,
    amountMinor: group.reduce((a, t) => a + t.amountMinor, 0),
    occurredAt: first.occurredAt,
    description: first.description,
    accountId: first.accountId,
    toAccountId: first.toAccountId,
    toCardId: first.toCardId,
    categoryId: first.categoryId,
    cardId: first.cardId,
    refund: first.refund,
    foreign: first.foreign,
    installmentCount: group.length,
  };
}

export function useFinance(storeArg?: FinanceStore) {
  const [store] = useState(() => storeArg ?? localStorageStore());
  const [initial] = useState(() => {
    try {
      return { data: store.load() ?? demoData(), error: null as string | null };
    } catch (e) {
      return {
        data: emptyData(),
        error: e instanceof Error ? e.message : 'Não foi possível ler os dados salvos.',
      };
    }
  });
  const [loadError, setLoadError] = useState(initial.error);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [data, dispatch] = useReducer(reducer, initial.data);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Não sobrescreve dados salvos que falharam ao carregar.
  const canSave = useRef(initial.error === null);
  useEffect(() => {
    if (!canSave.current) return;
    try {
      store.save(data);
      setSaveError(null);
    } catch {
      setSaveError('Não foi possível salvar. O armazenamento do navegador pode estar cheio ou bloqueado.');
    }
  }, [data, store]);

  const addTransaction = useCallback((draft: TxDraft, opts?: { repeatMonthly?: boolean; annualFeeYear?: number; imageRef?: string }) => {
    const cards = dataRef.current.cards;
    const clean = cleanDraft(draft);
    const single = (clean.installmentCount ?? 1) === 1;
    if (!opts?.repeatMonthly || !single) {
      dispatch({ type: 'addTxs', txs: expand(clean, cards, { annualFeeYear: opts?.annualFeeYear, imageRef: opts?.imageRef }) });
      return;
    }
    const month = clean.occurredAt.slice(0, 7);
    const recurrence: Recurrence = {
      id: newId(),
      type: clean.type,
      amountMinor: clean.amountMinor,
      description: clean.description,
      accountId: clean.accountId,
      cardId: clean.cardId,
      toAccountId: clean.toAccountId,
      categoryId: clean.categoryId,
      dayOfMonth: Number(clean.occurredAt.slice(8, 10)),
      startMonth: month,
      paused: false,
      skippedMonths: [],
      source: 'manual',
      createdAt: new Date().toISOString(),
    };
    dispatch({ type: 'addRecurrence', recurrence });
    dispatch({ type: 'addTxs', txs: expand(clean, cards, { recurrenceId: recurrence.id, recurrenceMonth: month }) });
  }, []);

  /**
   * Edita um lançamento. Se for (ou passar a ser) compra no cartão, a compra inteira é refeita:
   * todas as parcelas antigas saem e as novas entram, mantendo origem e vínculo com recorrência.
   */
  const updateTransaction = useCallback((id: string, draft: TxDraft) => {
    const d = dataRef.current;
    const tx = d.transactions.find((t) => t.id === id);
    if (!tx) return;
    const clean = cleanDraft(draft);
    if (!tx.cardId && !clean.cardId) {
      dispatch({ type: 'updateTx', id, draft: clean, now: new Date().toISOString() });
      return;
    }
    const group = purchaseGroup(d, tx);
    const keep: Partial<Transaction> = {
      source: tx.source,
      createdAt: tx.createdAt,
      recurrenceId: tx.recurrenceId,
      recurrenceMonth: tx.recurrenceMonth,
      annualFeeYear: tx.annualFeeYear,
      imageRef: tx.imageRef,
    };
    dispatch({ type: 'replaceTxs', removeIds: group.map((t) => t.id), add: expand(clean, d.cards, keep, tx.purchaseId) });
  }, []);

  /** Exclui o lançamento (ou a compra parcelada inteira). Retorna o que saiu, para desfazer. */
  const removeTransaction = useCallback((id: string): Transaction[] => {
    const d = dataRef.current;
    const tx = d.transactions.find((t) => t.id === id);
    if (!tx) return [];
    const group = purchaseGroup(d, tx);
    dispatch({ type: 'replaceTxs', removeIds: group.map((t) => t.id), add: [] });
    return group;
  }, []);
  const restoreTransactions = useCallback((txs: Transaction[]) => dispatch({ type: 'addTxs', txs }), []);

  /** Confirma uma ocorrência prevista, com os valores dela ou ajustados por você. */
  const confirmOccurrence = useCallback((o: Occurrence, draft?: TxDraft) => {
    const r = o.recurrence;
    const base: TxDraft = draft ?? {
      type: r.type,
      amountMinor: r.amountMinor,
      occurredAt: o.date,
      description: r.description,
      accountId: r.accountId,
      cardId: r.cardId,
      toAccountId: r.toAccountId,
      categoryId: r.categoryId,
    };
    dispatch({ type: 'addTxs', txs: expand({ ...base, installmentCount: 1 }, dataRef.current.cards, { recurrenceId: r.id, recurrenceMonth: o.month }) });
  }, []);
  const skipOccurrence = useCallback((o: Occurrence) => dispatch({ type: 'skipOccurrence', id: o.recurrence.id, month: o.month }), []);
  const updateRecurrence = useCallback((id: string, patch: RecurrencePatch) => dispatch({ type: 'updateRecurrence', id, patch }), []);
  const removeRecurrence = useCallback((id: string) => dispatch({ type: 'removeRecurrence', id }), []);

  /** Pagamento (total ou parcial) de uma fatura: sai da conta, não é despesa. */
  const payStatement = useCallback((card: CreditCard, month: YearMonth, amountMinor: number, date: string, accountId: string, label: string) => {
    const now = new Date().toISOString();
    dispatch({
      type: 'addTxs',
      txs: [{
        id: newId(),
        type: 'transferencia',
        amountMinor,
        currency: 'BRL',
        occurredAt: date,
        description: `Pagamento fatura ${card.name} (${label})`,
        accountId,
        toCardId: card.id,
        statementMonth: month,
        source: 'manual',
        status: 'confirmado',
        createdAt: now,
        updatedAt: now,
      }],
    });
  }, []);

  const addCard = useCallback((input: CardInput) => {
    const id = newId();
    dispatch({ type: 'addCard', card: { ...input, name: input.name.trim(), id, source: 'manual' } });
    return id;
  }, []);
  const updateCard = useCallback((id: string, patch: Partial<CardInput>) => dispatch({ type: 'updateCard', id, patch }), []);

  const addAsset = useCallback((input: AssetInput) => {
    const asset: InvestmentAsset = { ...input, name: input.name.trim(), id: newId(), source: 'manual' };
    dispatch({ type: 'addAsset', asset });
    return asset.id;
  }, []);
  const updateAsset = useCallback((id: string, patch: Partial<AssetInput>) => dispatch({ type: 'updateAsset', id, patch }), []);
  /** Exclui o investimento e suas movimentações. Retorna como desfazer. */
  const removeAsset = useCallback((id: string) => {
    const d = dataRef.current;
    const asset = d.investments.find((x) => x.id === id);
    const moves = d.investmentMoves.filter((m) => m.assetId === id);
    dispatch({ type: 'removeAsset', id });
    return () => { if (asset) dispatch({ type: 'putMoves', moves, asset }); };
  }, []);
  const saveMove = useCallback((input: MoveInput, editing?: InvestmentMove) => {
    const move: InvestmentMove = {
      ...input, id: editing?.id ?? newId(), source: editing?.source ?? 'manual', createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    dispatch({ type: 'putMoves', moves: [move] });
  }, []);
  /** Retorna como desfazer, ou null se a exclusão deixaria vendas sem quantidade. */
  const removeMove = useCallback((move: InvestmentMove): (() => void) | null => {
    const d = dataRef.current;
    const asset = d.investments.find((x) => x.id === move.assetId);
    if (asset && isUnitKind(asset.kind) && oversold(d.investmentMoves.filter((m) => m.assetId === move.assetId && m.id !== move.id))) return null;
    dispatch({ type: 'removeMove', id: move.id });
    return () => dispatch({ type: 'putMoves', moves: [move] });
  }, []);
  const mergeMarket = useCallback((quotes: Record<string, Quote>, cdi?: CdiSeries) => dispatch({ type: 'mergeMarket', quotes, cdi }), []);

  const addCategory = useCallback((name: string, kind: Category['kind']) => {
    dispatch({ type: 'addCategory', category: { id: newId(), name: name.trim(), kind } });
  }, []);
  const renameCategory = useCallback(
    (id: string, name: string) => dispatch({ type: 'renameCategory', id, name: name.trim() }),
    [],
  );

  const addAccount = useCallback((name: string, kind: Account['kind'], openingBalanceMinor: number) => {
    dispatch({ type: 'addAccount', account: { id: newId(), name: name.trim(), kind, currency: 'BRL', openingBalanceMinor } });
  }, []);
  const updateAccount = useCallback((id: string, patch: AccountPatch) => dispatch({ type: 'updateAccount', id, patch }), []);

  const removeDemo = useCallback(() => dispatch({ type: 'removeDemo' }), []);
  const replaceAll = useCallback((next: FinanceData) => {
    canSave.current = true;
    setLoadError(null);
    dispatch({ type: 'replace', data: next });
  }, []);
  const resetAll = useCallback(() => replaceAll(emptyData()), [replaceAll]);
  const loadDemo = useCallback(() => dispatch({ type: 'replace', data: demoData() }), []);

  const hasDemo = useMemo(
    () => data.transactions.some((t) => t.source === 'demo') || data.recurrences.some((r) => r.source === 'demo') || data.cards.some((c) => c.source === 'demo')
      || data.investments.some((x) => x.source === 'demo') || data.investmentMoves.some((m) => m.source === 'demo'),
    [data],
  );
  /** Lançamentos + movimentações de investimentos que passaram por contas. */
  const transactions = useMemo(() => allTransactions(data), [data]);
  const due = useMemo(() => dueOccurrences(data.recurrences, data.transactions, todayIso()), [data]);

  return {
    data,
    transactions,
    hasDemo,
    due,
    loadError,
    saveError,
    addTransaction,
    updateTransaction,
    removeTransaction,
    restoreTransactions,
    confirmOccurrence,
    skipOccurrence,
    updateRecurrence,
    removeRecurrence,
    payStatement,
    addCard,
    updateCard,
    addAsset,
    updateAsset,
    removeAsset,
    saveMove,
    removeMove,
    mergeMarket,
    addCategory,
    renameCategory,
    addAccount,
    updateAccount,
    removeDemo,
    replaceAll,
    resetAll,
    loadDemo,
  };
}

export type Finance = ReturnType<typeof useFinance>;
