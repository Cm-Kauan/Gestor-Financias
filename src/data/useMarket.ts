import { useCallback, useEffect, useRef, useState } from 'react';
import { todayIso } from '../domain/dates';
import { positionFor, quoteKey } from '../domain/investments';
import type { ForeignCurrency, Quote } from '../domain/types';
import { fetchFx, fetchStock, MarketError, updateCdi } from './market';
import type { Finance } from './useFinance';

/** Preferências de cotação ficam fora dos dados do app: a chave nunca entra na cópia exportada. */
const KEY = 'controle-financeiro:cotacoes';
export interface MarketPrefs { brapiToken: string | null; auto: boolean }

export function loadMarketPrefs(): MarketPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<MarketPrefs>;
    return { brapiToken: typeof p.brapiToken === 'string' && p.brapiToken ? p.brapiToken : null, auto: p.auto !== false };
  } catch {
    return { brapiToken: null, auto: true };
  }
}
/** Retorna false se o navegador não deixou salvar. */
export function saveMarketPrefs(p: MarketPrefs): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch { return false; }
}
export function clearMarketPrefs() {
  try { localStorage.removeItem(KEY); } catch { /* armazenamento bloqueado: não há o que apagar */ }
}

/** O plano gratuito da brapi só renova os preços a cada 30 minutos. */
const FRESH_MS = 30 * 60_000;

export function useMarket(finance: Finance) {
  const ref = useRef(finance);
  ref.current = finance;
  const running = useRef(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const refresh = useCallback(async (force: boolean) => {
    if (running.current) return;
    running.current = true;
    setLoading(true);
    const { data, mergeMarket } = ref.current;
    const today = todayIso();
    const failed: string[] = [];
    const fresh = (q?: Quote) => q !== undefined && (q.source === 'bcb' || q.source === 'brapi') && Date.now() - Date.parse(q.fetchedAt) < FRESH_MS;
    const run = async (job: () => Promise<void>) => {
      try { await job(); } catch (e) { failed.push(e instanceof MarketError ? e.message : 'Erro inesperado ao atualizar cotações.'); }
    };

    const held = data.investments.filter((a) => positionFor(a, data.investmentMoves, data.market, today).open);
    const currencies = new Set<string>(['USD', 'EUR', ...held.filter((a) => a.kind === 'moeda').map((a) => a.ticker!)]);
    const jobs = [...currencies].map((c) => run(async () => {
      if (!force && fresh(data.market.quotes[`FX:${c}`])) return;
      mergeMarket({ [`FX:${c}`]: await fetchFx(c as ForeignCurrency, today) });
    }));

    const cdiIds = new Set(held.filter((a) => a.kind === 'cdi').map((a) => a.id));
    const first = data.investmentMoves.filter((m) => cdiIds.has(m.assetId)).map((m) => m.date).sort()[0];
    if (first) {
      jobs.push(run(async () => {
        const next = await updateCdi(data.market.cdi, first, today);
        if (next !== data.market.cdi) mergeMarket({}, next);
      }));
    }

    // Uma por vez: a brapi gratuita não aceita consultas simultâneas.
    const token = loadMarketPrefs().brapiToken;
    jobs.push((async () => {
      for (const a of held.filter((x) => x.kind === 'acao' || x.kind === 'fii')) {
        const key = quoteKey(a)!;
        if (!force && fresh(data.market.quotes[key])) continue;
        await run(async () => mergeMarket({ [key]: await fetchStock(a.ticker!, token) }));
      }
    })());

    await Promise.all(jobs);
    setErrors(failed);
    setLoading(false);
    running.current = false;
  }, []);

  return { loading, errors, refresh };
}

/** Atualiza ao abrir a tela e quando a carteira muda, se a atualização automática estiver ligada. */
export function useAutoRefresh(refresh: (force: boolean) => Promise<void>, signature: string, loading: boolean) {
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (loading || done.current === signature) return;
    done.current = signature;
    if (loadMarketPrefs().auto) void refresh(false);
  }, [signature, refresh, loading]);
}
