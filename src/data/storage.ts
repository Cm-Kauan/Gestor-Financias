import type { FinanceData } from '../domain/types';

/**
 * Porta de persistência. A implementação atual usa o localStorage do navegador;
 * pode ser trocada (IndexedDB, arquivo, servidor) sem mexer no domínio nem na interface.
 */
export interface FinanceStore {
  /** Retorna null quando ainda não há dados salvos. */
  load(): FinanceData | null;
  save(data: FinanceData): void;
  clear(): void;
}

export const SCHEMA_VERSION = 4;
const KEY = 'controle-financeiro';

interface Envelope {
  schemaVersion: number;
  savedAt: string;
  data: FinanceData;
}

type Loose = Record<string, unknown>;

/** Migrações por versão: cada função leva da versão N para N+1. Nunca edite uma migração já publicada. */
const migrations: Record<number, (d: Loose) => Loose> = {
  // v1 -> v2: saldo inicial nas contas e lista de recorrências.
  1: (d) => ({
    ...d,
    accounts: ((d.accounts as Loose[] | undefined) ?? []).map((a) => ({ openingBalanceMinor: 0, ...a })),
    recurrences: [],
  }),
  // v2 -> v3: cartões de crédito.
  2: (d) => ({ ...d, cards: [] }),
  // v3 -> v4: investimentos e cotações (os campos novos de cartão são opcionais).
  3: (d) => ({ ...d, investments: [], investmentMoves: [], market: { quotes: {}, cdi: null } }),
};

export function migrate(env: { schemaVersion: number; data: unknown }): FinanceData {
  if (!Number.isInteger(env.schemaVersion) || env.schemaVersion < 1) {
    throw new Error('Versão de dados desconhecida.');
  }
  if (env.schemaVersion > SCHEMA_VERSION) {
    throw new Error('Os dados foram salvos por uma versão mais nova do app. Atualize a página.');
  }
  let data = env.data as Loose;
  for (let v = env.schemaVersion; v < SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw new Error(`Migração ausente para a versão ${v}.`);
    data = step(data);
  }
  return data as unknown as FinanceData;
}

export function localStorageStore(storage: Storage = window.localStorage): FinanceStore {
  return {
    load() {
      const raw = storage.getItem(KEY);
      if (raw === null) return null;
      const env = JSON.parse(raw) as Envelope;
      return migrate(env);
    },
    save(data) {
      const env: Envelope = { schemaVersion: SCHEMA_VERSION, savedAt: new Date().toISOString(), data };
      storage.setItem(KEY, JSON.stringify(env));
    },
    clear() {
      storage.removeItem(KEY);
    },
  };
}
