import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { todayIso } from '../domain/dates';
import { dueOccurrences, type Occurrence } from '../domain/recurrence';
import type { Account, Category, FinanceData, Recurrence, Transaction, YearMonth } from '../domain/types';
import { demoData, emptyData } from './seed';
import { localStorageStore, type FinanceStore } from './storage';

export type TxDraft = Omit<
  Transaction,
  'id' | 'createdAt' | 'updatedAt' | 'source' | 'status' | 'currency' | 'recurrenceId' | 'recurrenceMonth'
>;
export type AccountPatch = Partial<Pick<Account, 'name' | 'kind' | 'openingBalanceMinor' | 'archivedAt'>>;
export type RecurrencePatch = Partial<Pick<Recurrence, 'amountMinor' | 'description' | 'dayOfMonth' | 'paused' | 'endMonth'>>;

type Action =
  | { type: 'replace'; data: FinanceData }
  | { type: 'addTx'; tx: Transaction }
  | { type: 'updateTx'; id: string; draft: TxDraft; now: string }
  | { type: 'removeTx'; id: string }
  | { type: 'addCategory'; category: Category }
  | { type: 'renameCategory'; id: string; name: string }
  | { type: 'addAccount'; account: Account }
  | { type: 'updateAccount'; id: string; patch: AccountPatch }
  | { type: 'addRecurrence'; recurrence: Recurrence }
  | { type: 'updateRecurrence'; id: string; patch: RecurrencePatch }
  | { type: 'removeRecurrence'; id: string }
  | { type: 'skipOccurrence'; id: string; month: YearMonth }
  | { type: 'removeDemo' };

function reducer(state: FinanceData, a: Action): FinanceData {
  switch (a.type) {
    case 'replace':
      return a.data;
    case 'addTx':
      return { ...state, transactions: [...state.transactions, a.tx] };
    case 'updateTx':
      return {
        ...state,
        transactions: state.transactions.map((t) =>
          // Editar não muda a origem (demo/manual) nem o vínculo com a recorrência.
          t.id === a.id ? { ...t, ...cleanDraft(a.draft), updatedAt: a.now } : t,
        ),
      };
    case 'removeTx':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== a.id) };
    case 'addCategory':
      return { ...state, categories: [...state.categories, a.category] };
    case 'renameCategory':
      return { ...state, categories: state.categories.map((c) => (c.id === a.id ? { ...c, name: a.name } : c)) };
    case 'addAccount':
      return { ...state, accounts: [...state.accounts, a.account] };
    case 'updateAccount':
      return { ...state, accounts: state.accounts.map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) };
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
    case 'removeDemo':
      return {
        ...state,
        transactions: state.transactions.filter((t) => t.source !== 'demo'),
        recurrences: state.recurrences.filter((r) => r.source !== 'demo'),
      };
  }
}

/** Garante que transferência não leve categoria e receita/despesa não leve conta de destino. */
function cleanDraft(d: TxDraft): TxDraft {
  return d.type === 'transferencia'
    ? { ...d, categoryId: undefined, description: d.description.trim() }
    : { ...d, toAccountId: undefined, description: d.description.trim() };
}

function newId(): string {
  // crypto.randomUUID só existe em contexto seguro (https/localhost); no celular via Wi-Fi (http) usa o reserva.
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function makeTx(draft: TxDraft, extra: Partial<Transaction> = {}): Transaction {
  const now = new Date().toISOString();
  return {
    ...cleanDraft(draft),
    id: newId(),
    currency: 'BRL',
    source: 'manual',
    status: 'confirmado',
    createdAt: now,
    updatedAt: now,
    ...extra,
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

  const addTransaction = useCallback((draft: TxDraft, opts?: { repeatMonthly?: boolean }) => {
    if (!opts?.repeatMonthly) {
      dispatch({ type: 'addTx', tx: makeTx(draft) });
      return;
    }
    const clean = cleanDraft(draft);
    const month = clean.occurredAt.slice(0, 7);
    const recurrence: Recurrence = {
      id: newId(),
      type: clean.type,
      amountMinor: clean.amountMinor,
      description: clean.description,
      accountId: clean.accountId,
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
    dispatch({ type: 'addTx', tx: makeTx(clean, { recurrenceId: recurrence.id, recurrenceMonth: month }) });
  }, []);

  const updateTransaction = useCallback((id: string, draft: TxDraft) => {
    dispatch({ type: 'updateTx', id, draft, now: new Date().toISOString() });
  }, []);
  const removeTransaction = useCallback((id: string) => dispatch({ type: 'removeTx', id }), []);
  const restoreTransaction = useCallback((tx: Transaction) => dispatch({ type: 'addTx', tx }), []);

  /** Confirma uma ocorrência prevista, com os valores dela ou ajustados por você. */
  const confirmOccurrence = useCallback((o: Occurrence, draft?: TxDraft) => {
    const r = o.recurrence;
    const base: TxDraft = draft ?? {
      type: r.type,
      amountMinor: r.amountMinor,
      occurredAt: o.date,
      description: r.description,
      accountId: r.accountId,
      toAccountId: r.toAccountId,
      categoryId: r.categoryId,
    };
    dispatch({ type: 'addTx', tx: makeTx(base, { recurrenceId: r.id, recurrenceMonth: o.month }) });
  }, []);
  const skipOccurrence = useCallback((o: Occurrence) => dispatch({ type: 'skipOccurrence', id: o.recurrence.id, month: o.month }), []);
  const updateRecurrence = useCallback((id: string, patch: RecurrencePatch) => dispatch({ type: 'updateRecurrence', id, patch }), []);
  const removeRecurrence = useCallback((id: string) => dispatch({ type: 'removeRecurrence', id }), []);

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
    () => data.transactions.some((t) => t.source === 'demo') || data.recurrences.some((r) => r.source === 'demo'),
    [data],
  );
  const due = useMemo(() => dueOccurrences(data.recurrences, data.transactions, todayIso()), [data]);

  return {
    data,
    hasDemo,
    due,
    loadError,
    saveError,
    addTransaction,
    updateTransaction,
    removeTransaction,
    restoreTransaction,
    confirmOccurrence,
    skipOccurrence,
    updateRecurrence,
    removeRecurrence,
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
