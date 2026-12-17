import { formatDate, formatMonth } from '../../domain/dates';
import type { Occurrence } from '../../domain/recurrence';
import type { FinanceData } from '../../domain/types';
import { Amount } from './Amount';

/** Ocorrências de recorrências esperando você confirmar, ajustar ou pular. */
export function DueList({
  items,
  data,
  showMonth = false,
  onConfirm,
  onAdjust,
  onSkip,
}: {
  items: Occurrence[];
  data: FinanceData;
  showMonth?: boolean;
  onConfirm: (o: Occurrence) => void;
  onAdjust: (o: Occurrence) => void;
  onSkip: (o: Occurrence) => void;
}) {
  const where = (o: Occurrence) => {
    const r = o.recurrence;
    const acc = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? 'conta removida';
    if (r.type === 'transferencia') return `${acc(r.accountId)} → ${acc(r.toAccountId)}`;
    const cat = data.categories.find((c) => c.id === r.categoryId)?.name ?? 'Sem categoria';
    const card = r.cardId ? data.cards.find((c) => c.id === r.cardId)?.name : undefined;
    return card ? `${cat} · ${card}` : cat;
  };
  return (
    <ul className="due-list">
      {items.map((o) => {
        const label = `${o.recurrence.description} de ${formatDate(o.date)}`;
        return (
          <li key={`${o.recurrence.id}|${o.month}`} className="due-item">
            <div>
              <div style={{ fontWeight: 600 }}>{o.recurrence.description}</div>
              <div className="small muted">
                {o.due ? formatDate(o.date) : `Previsto para ${formatDate(o.date)}`}
                {showMonth && ` · ${formatMonth(o.month)}`} · {where(o)}
              </div>
            </div>
            <Amount minor={o.recurrence.amountMinor} type={o.recurrence.type} />
            <div className="buttons">
              <button type="button" className="btn-primary btn-sm" onClick={() => onConfirm(o)} aria-label={`Confirmar ${label}`}>Confirmar</button>
              <button type="button" className="btn-secondary btn-sm" onClick={() => onAdjust(o)} aria-label={`Ajustar ${label}`}>Ajustar</button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => onSkip(o)} aria-label={`Pular ${label}`}>Pular</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
