import { useCallback, useEffect, useRef, useState } from 'react';
import { todayIso } from '../domain/dates';
import { fingerprint, isExpired, keepUntil, ReadingError, type ImageImport } from '../domain/imports';
import type { Category } from '../domain/types';
import { loadClaudeKey, prepareImage, readWithClaude } from './extractor';
import { addImage, clearImages, deleteImages, listImages, saveMeta } from './images';

const MAX_FILE = 30 * 1024 * 1024;
const newId = () => `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Fica no App: uma leitura em andamento (que tem custo) continua se você mudar de área. */
export function useImages() {
  const [images, setImages] = useState<ImageImport[] | null>(null);
  const [storeError, setStoreError] = useState(false);
  const [readErrors, setReadErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string[]>([]);
  const list = useRef<ImageImport[]>([]);
  const jobs = useRef(new Map<string, AbortController>());

  const show = (next: ImageImport[]) => { list.current = next; setImages(next); };
  const guard = useCallback(async (job: Promise<void>) => {
    try { await job; setStoreError(false); return true; } catch { setStoreError(true); return false; }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const all = await listImages();
        const now = new Date();
        const old = all.filter((i) => isExpired(i, now)).map((i) => i.id);
        if (old.length > 0) await deleteImages(old);
        show(all.filter((i) => !old.includes(i.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      } catch { setStoreError(true); show([]); }
    })();
  }, []);

  /** Retorna uma mensagem para cada arquivo que não entrou. */
  const add = useCallback(async (files: File[]): Promise<string[]> => {
    const problems: string[] = [];
    for (const file of files) {
      try {
        if (file.size > MAX_FILE) throw new ReadingError('Arquivo grande demais (máximo 30 MB).');
        const mark = fingerprint(new Uint8Array(await file.arrayBuffer()));
        if (list.current.some((i) => i.fingerprint === mark)) throw new ReadingError('Esta imagem já está na lista.');
        const ready = await prepareImage(file);
        const now = new Date();
        const meta: ImageImport = { id: newId(), name: file.name || 'Imagem colada', createdAt: now.toISOString(), keepUntil: keepUntil(now), fingerprint: mark };
        if (await guard(addImage(meta, ready))) show([meta, ...list.current]);
      } catch (e) {
        problems.push(`${file.name || 'Imagem'}: ${e instanceof ReadingError ? e.message : 'não consegui abrir.'}`);
      }
    }
    return problems;
  }, [guard]);

  const update = useCallback(async (id: string, change: (i: ImageImport) => ImageImport) => {
    const cur = list.current.find((i) => i.id === id);
    if (!cur) return; // apagada enquanto era lida
    const next = change(cur);
    show(list.current.map((i) => (i.id === id ? next : i)));
    await guard(saveMeta(next));
  }, [guard]);

  const read = useCallback(async (id: string, file: Blob, categories: Category[]) => {
    const key = loadClaudeKey();
    if (!key || jobs.current.has(id)) return;
    const ctl = new AbortController();
    jobs.current.set(id, ctl);
    setBusy([...jobs.current.keys()]);
    setReadErrors(({ [id]: _, ...rest }) => rest);
    const out = await readWithClaude(key, file, { categories, today: todayIso(), signal: ctl.signal });
    jobs.current.delete(id);
    setBusy([...jobs.current.keys()]);
    if (out.ok) await update(id, (i) => ({ ...i, reading: { at: new Date().toISOString(), ...out.result } }));
    else if (out.error) setReadErrors((r) => ({ ...r, [id]: out.error! }));
  }, [update]);
  const cancel = useCallback((id: string) => jobs.current.get(id)?.abort(), []);

  const setDiscarded = useCallback((id: string, key: string, discarded: boolean) => update(id, (i) => (i.reading ? {
    ...i, reading: { ...i.reading, items: i.reading.items.map((s) => (s.key === key ? { ...s, discarded: discarded ? true as const : undefined } : s)) },
  } : i)), [update]);
  /** Terminou a revisão: os 30 dias contam a partir daqui. */
  const restartClock = useCallback((id: string) => update(id, (i) => ({ ...i, keepUntil: keepUntil(new Date()) })), [update]);

  const remove = useCallback(async (id: string) => {
    jobs.current.get(id)?.abort();
    if (await guard(deleteImages([id]))) show(list.current.filter((i) => i.id !== id));
  }, [guard]);
  const clear = useCallback(async () => {
    for (const c of jobs.current.values()) c.abort();
    if (await guard(clearImages())) show([]);
  }, [guard]);

  return { images, storeError, readErrors, busy, add, read, cancel, setDiscarded, restartClock, remove, clear };
}

export type Images = ReturnType<typeof useImages>;
