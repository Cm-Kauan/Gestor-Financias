import { formatMonth, shiftMonth } from '../../domain/dates';
import type { YearMonth } from '../../domain/types';

export function MonthPicker({ value, onChange }: { value: YearMonth; onChange: (m: YearMonth) => void }) {
  const label = formatMonth(value);
  return (
    <div className="month-picker" role="group" aria-label="Mês">
      <button type="button" className="btn-ghost btn-sm" onClick={() => onChange(shiftMonth(value, -1))}
        aria-label={`Mês anterior: ${formatMonth(shiftMonth(value, -1))}`}>‹</button>
      <span className="label" aria-live="polite">{label.charAt(0).toUpperCase() + label.slice(1)}</span>
      <button type="button" className="btn-ghost btn-sm" onClick={() => onChange(shiftMonth(value, 1))}
        aria-label={`Próximo mês: ${formatMonth(shiftMonth(value, 1))}`}>›</button>
    </div>
  );
}
