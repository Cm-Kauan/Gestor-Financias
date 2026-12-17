import { useEffect, useState, type ReactNode } from 'react';

/** Ação destrutiva em dois cliques, sem janela modal do navegador. */
export function ConfirmButton({ onConfirm, children, confirmLabel }: { onConfirm: () => void; children: ReactNode; confirmLabel: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 5000);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={`btn-danger ${armed ? 'armed' : ''}`}
      onClick={() => {
        if (armed) { setArmed(false); onConfirm(); } else setArmed(true);
      }}
      onBlur={() => setArmed(false)}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}
