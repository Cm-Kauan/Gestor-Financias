import { useState } from 'react';
import { formatMonth, monthOf, shiftMonth, todayIso } from '../../domain/dates';
import { minorToInput, parseMoneyToMinor } from '../../domain/money';
import type { Finance } from '../../data/useFinance';
import { ConfirmButton } from './ConfirmButton';
import { useToast } from './Toast';
import { typeLabel } from './TypePill';

/** Lista as recorrências com edição de valor/dia, pausa e exclusão. */
export function RecurrenceManager({ finance }: { finance: Finance }) {
  const { data } = finance;
  const toast = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const recs = [...data.recurrences].sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.description.localeCompare(b.description));
  const thisMonth = monthOf(todayIso());

  if (recs.length === 0) {
    return (
      <p className="muted">
        Nenhuma recorrência. Ao criar um lançamento, marque <strong>“Repetir todo mês”</strong> para contas fixas como aluguel e salário.
      </p>
    );
  }

  const setErr = (id: string, msg?: string) => setErrors((e) => {
    const next = { ...e };
    if (msg) next[id] = msg; else delete next[id];
    return next;
  });

  return (
    <div className="rows">
      {recs.map((r) => {
        const ended = r.endMonth !== undefined && r.endMonth < thisMonth;
        return (
          <div key={`${r.id}|${r.amountMinor}`} className={`row-edit ${r.paused || ended ? 'archived' : ''}`}>
            <div className="wide">
              <div style={{ fontWeight: 600 }}>{r.description}</div>
              <div className="small muted">
                {typeLabel[r.type]} · desde {formatMonth(r.startMonth)}
                {r.paused && ' · pausada'}
                {r.endMonth && ` · até ${formatMonth(r.endMonth)}`}
              </div>
            </div>
            <div>
              <label htmlFor={`rec-amt-${r.id}`}>Valor (R$)</label>
              <input id={`rec-amt-${r.id}`} inputMode="decimal" defaultValue={minorToInput(r.amountMinor)}
                aria-invalid={errors[r.id] ? true : undefined} aria-describedby={errors[r.id] ? `rec-err-${r.id}` : undefined}
                onBlur={(e) => {
                  const v = parseMoneyToMinor(e.target.value);
                  if (v === null) { setErr(r.id, 'Valor inválido.'); return; }
                  setErr(r.id);
                  e.target.value = minorToInput(v);
                  if (v !== r.amountMinor) { finance.updateRecurrence(r.id, { amountMinor: v }); toast({ text: 'Valor atualizado para os próximos meses.' }); }
                }} />
              {errors[r.id] && <p className="field-error" id={`rec-err-${r.id}`}><span aria-hidden="true">⚠</span> {errors[r.id]}</p>}
            </div>
            <div>
              <label htmlFor={`rec-day-${r.id}`}>Dia do mês</label>
              <select id={`rec-day-${r.id}`} value={r.dayOfMonth}
                onChange={(e) => finance.updateRecurrence(r.id, { dayOfMonth: Number(e.target.value) })}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}{d > 28 ? ' (ou último dia)' : ''}</option>)}
              </select>
            </div>
            <div className="actions">
              {!ended && (
                <button type="button" className="btn-secondary btn-sm"
                  onClick={() => { finance.updateRecurrence(r.id, { paused: !r.paused }); toast({ text: r.paused ? 'Recorrência retomada.' : 'Recorrência pausada.' }); }}>
                  {r.paused ? 'Retomar' : 'Pausar'}
                </button>
              )}
              {!r.endMonth && (
                <button type="button" className="btn-secondary btn-sm" title="Para de aparecer a partir do próximo mês; mantém o histórico"
                  onClick={() => { finance.updateRecurrence(r.id, { endMonth: thisMonth }); toast({ text: `Encerrada após ${formatMonth(thisMonth)}.`, actionLabel: 'Desfazer', onAction: () => finance.updateRecurrence(r.id, { endMonth: undefined }) }); }}>
                  Encerrar
                </button>
              )}
              {r.endMonth && (
                <button type="button" className="btn-secondary btn-sm"
                  onClick={() => finance.updateRecurrence(r.id, { endMonth: undefined, paused: false })}>
                  Reativar
                </button>
              )}
              <ConfirmButton small confirmLabel="Confirmar exclusão" onConfirm={() => { finance.removeRecurrence(r.id); toast({ text: 'Recorrência excluída. Lançamentos já confirmados foram mantidos.' }); }}>
                Excluir
              </ConfirmButton>
            </div>
          </div>
        );
      })}
      <p className="small muted" style={{ marginTop: 8 }}>
        Mudar o valor ou o dia vale para os meses ainda não confirmados. Encerrar mantém o histórico e para de sugerir a partir de {formatMonth(shiftMonth(thisMonth, 1))}.
      </p>
    </div>
  );
}
