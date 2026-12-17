import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Category, FinanceData, Transaction } from '../domain/types';
import { demoData, emptyData } from './seed';
import { localStorageStore, type FinanceStore } from './storage';

export type TxDraft = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'source' | 'status' | 'currency'>;

type Action =
  | { type: 'replace'; data: FinanceData }
  | { type: 'addTx'; tx: Transaction }
  | { type: 'updateTx'; id: string; draft: TxDraft; now: string }
  | { type: 'removeTx'; id: string }
  | { type: 'restoreTx'; tx: Transaction }
  | { type: 'addCategory'; category: Category }
  | { type: 'renameCategory'; id: string; name: string }
  | { type: 'removeDemo' };

function reducer(state: FinanceData, a: Action): FinanceData {
  switch (a.type) {
    case 'replace':
      return a.data;
    case 'addTx':
    case 'restoreTx':
      return { ...state, transactions: [...state.transactions, a.tx] };
    case 'updateTx':
      return {
        ...state,
        transactions: state.transactions.map((t) =>
          // Editar um lançamento de demonstração não o torna "real": a origem é preservada.
          t.id === a.id ? { ...t, ...cleanDraft(a.draft), updatedAt: a.now } : t,
        ),
      };
    case 'removeTx':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== a.id) };
    case 'addCategory':
      return { ...state, categories: [...state.categories, a.category] };
    case 'renameCategory':
      return {
        ...state,
        categories: state.categories.map((c) => (c.id === a.id ? { ...c, name: a.name } : c)),
      };
    case 'removeDemo':
      return { ...state, transactions: state.transactions.filter((t) => t.source !== 'demo') };
  }
}

/** Garante que transferência não leve categoria e receita/despesa não leve conta de destino. */
function cleanDraft(d: TxDraft): TxDraft {
  return d.type === 'transferencia'
    ? { ...d, categoryId: undefined, description: d.description.trim() }
    : { ...d, toAccountId: undefined, description: d.description.trim() };
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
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

  const addTransaction = useCallback((draft: TxDraft) => {
    const now = new Date().toISOString();
    dispatch({
      type: 'addTx',
      tx: { ...cleanDraft(draft), id: newId(), currency: 'BRL', source: 'manual', status: 'confirmado', createdAt: now, updatedAt: now },
    });
  }, []);

  const updateTransaction = useCallback((id: string, draft: TxDraft) => {
    dispatch({ type: 'updateTx', id, draft, now: new Date().toISOString() });
  }, []);

  const removeTransaction = useCallback((id: string) => dispatch({ type: 'removeTx', id }), []);
  const restoreTransaction = useCallback((tx: Transaction) => dispatch({ type: 'restoreTx', tx }), []);

  const addCategory = useCallback((name: string, kind: Category['kind']) => {
    dispatch({ type: 'addCategory', category: { id: newId(), name: name.trim(), kind } });
  }, []);
  const renameCategory = useCallback(
    (id: string, name: string) => dispatch({ type: 'renameCategory', id, name: name.trim() }),
    [],
  );

  const removeDemo = useCallback(() => dispatch({ type: 'removeDemo' }), []);
  const resetAll = useCallback(() => {
    canSave.current = true;
    setLoadError(null);
    dispatch({ type: 'replace', data: emptyData() });
  }, []);
  const loadDemo = useCallback(() => dispatch({ type: 'replace', data: demoData() }), []);

  const hasDemo = useMemo(() => data.transactions.some((t) => t.source === 'demo'), [data.transactions]);

  return {
    data,
    hasDemo,
    loadError,
    saveError,
    addTransaction,
    updateTransaction,
    removeTransaction,
    restoreTransaction,
    addCategory,
    renameCategory,
    removeDemo,
    resetAll,
    loadDemo,
  };
}

export type Finance = ReturnType<typeof useFinance>;
