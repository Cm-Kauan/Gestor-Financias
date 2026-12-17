import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

interface ToastMsg { id: number; text: string; actionLabel?: string; onAction?: () => void }
const Ctx = createContext<(t: Omit<ToastMsg, 'id'>) => void>(() => {});

export function useToast() { return useContext(Ctx); }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const show = useCallback((t: Omit<ToastMsg, 'id'>) => setMsg({ ...t, id: Date.now() }), []);
  useEffect(() => {
    if (!msg) return;
    const timer = window.setTimeout(() => setMsg(null), 7000);
    return () => window.clearTimeout(timer);
  }, [msg]);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {msg && (
          <div className="toast" key={msg.id}>
            <span>{msg.text}</span>
            <span style={{ display: 'flex', gap: 4 }}>
              {msg.onAction && (
                <button type="button" className="btn-sm" onClick={() => { msg.onAction?.(); setMsg(null); }}>
                  {msg.actionLabel ?? 'Desfazer'}
                </button>
              )}
              <button type="button" className="btn-sm" aria-label="Fechar aviso" onClick={() => setMsg(null)}>✕</button>
            </span>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
