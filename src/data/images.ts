import type { ImageImport } from '../domain/imports';

/**
 * Imagens ficam no IndexedDB deste navegador, fora dos dados do app:
 * não entram na cópia exportada e somem depois do prazo (D-012).
 */
const DB = 'controle-financeiro-imagens';

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('meta', { keyPath: 'id' });
      req.result.createObjectStore('files');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch((e: unknown) => { opening = null; throw e; });
  return opening;
}

/** Roda numa transação única sobre metadados e arquivos: ou grava tudo, ou nada. */
async function run<T>(mode: IDBTransactionMode, job: (meta: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['meta', 'files'], mode);
    const req = job(tx.objectStore('meta'), tx.objectStore('files'));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

export const listImages = async (): Promise<ImageImport[]> => (await run<ImageImport[]>('readonly', (m) => m.getAll())) ?? [];
export const loadFile = (id: string): Promise<Blob | undefined> => run<Blob>('readonly', (_, f) => f.get(id));
export const addImage = async (meta: ImageImport, file: Blob): Promise<void> => { await run('readwrite', (m, f) => { m.put(meta); f.put(file, meta.id); }); };
export const saveMeta = async (meta: ImageImport): Promise<void> => { await run('readwrite', (m) => { m.put(meta); }); };
export const deleteImages = async (ids: string[]): Promise<void> => { await run('readwrite', (m, f) => { for (const id of ids) { m.delete(id); f.delete(id); } }); };
export const clearImages = async (): Promise<void> => { await run('readwrite', (m, f) => { m.clear(); f.clear(); }); };
