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

export const SCHEMA_VERSION = 1;
const KEY = 'controle-financeiro';

interface Envelope {
  schemaVersion: number;
  savedAt: string;
  data: FinanceData;
}

/** Migrações por versão: cada função leva da versão N para N+1. */
const migrations: Record<number, (d: unknown) => unknown> = {
  // 1: (d) => ({ ...d, novoCampo: [] }),
};

export function migrate(env: { schemaVersion: number; data: unknown }): FinanceData {
  if (env.schemaVersion > SCHEMA_VERSION) {
    throw new Error('Os dados foram salvos por uma versão mais nova do app. Atualize a página.');
  }
  let data = env.data;
  for (let v = env.schemaVersion; v < SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw new Error(`Migração ausente para a versão ${v}.`);
    data = step(data);
  }
  return data as FinanceData;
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

/** Conteúdo do arquivo de exportação (RF-12). */
export function exportJson(data: FinanceData): string {
  return JSON.stringify(
    { app: 'controle-financeiro', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data },
    null,
    2,
  );
}
