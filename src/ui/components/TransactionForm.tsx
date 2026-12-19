import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { cycleFor, planInstallments } from '../../domain/cards';
import { formatDate, formatMonthShort, isValidIsoDate, todayIso } from '../../domain/dates';
import { bpsToInput, foreignToBrl, formatMinor, microToInput, minorToInput, parseMicro, parseMoneyToMinor, parsePercentToBps } from '../../domain/money';
import type { FinanceData, ForeignCurrency, TransactionType } from '../../domain/types';
import { FOREIGN_CURRENCIES, MAX_INSTALLMENTS, validateTransaction } from '../../domain/validation';
import { fetchFx, MarketError } from '../../data/market';
import type { TxDraft } from '../../data/useFinance';
import { typeLabel } from './TypePill';

type Errors = ReturnType<typeof validateTransaction>;

/** O campo "Pago com" guarda conta ou cartão: "acc:<id>" ou "card:<id>". */
const encode = (d: Partial<TxDraft>) => (d.cardId ? `card:${d.cardId}` : d.accountId ? `acc:${d.accountId}` : '');

/** IOF de compra internacional no cartão: 3,5% (Decreto 12.499/2025). Editável: há bancos que isentam. */
export const DEFAULT_IOF_BPS = 350;

export function TransactionForm({
  data,
  title,
  initial,
  submitLabel = 'Adicionar',
  allowRepeat = false,
  lockType = false,
  allowInstallments = true,
  note,
  onSubmit,
  onCancel,
}: {
  data: FinanceData;
  title: string;
  /** Valores iniciais (edição, ou ajuste de uma recorrência antes de confirmar). */
  initial?: Partial<TxDraft>;
  submitLabel?: string;
  /** Mostra "Repetir todo mês" (só ao criar). */
  allowRepeat?: boolean;
  lockType?: boolean;
  allowInstallments?: boolean;
  note?: string;
  onSubmit: (draft: TxDraft, opts: { repeatMonthly: boolean }) => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const firstActive = data.accounts.find((a) => !a.archivedAt)?.id ?? '';
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'despesa');
  const [amount, setAmount] = useState(initial?.amountMinor ? minorToInput(initial.amountMinor) : '');
  const [date, setDate] = useState(initial?.occurredAt ?? todayIso());
  const [description, setDescription] = useState(initial?.description ?? '');
  const [source, setSource] = useState(encode(initial ?? {}) || `acc:${firstActive}`);
  const [toAccountId, setToAccountId] = useState(initial?.toAccountId ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? '');
  const [installments, setInstallments] = useState(initial?.installmentCount ?? 1);
  const [repeat, setRepeat] = useState(false);
  const refund = initial?.refund === true;
  const f0 = initial?.foreign;
  const [foreignOn, setForeignOn] = useState(f0 !== undefined);
  const [fx, setFx] = useState({
    currency: (f0?.currency ?? 'USD') as ForeignCurrency,
    amount: f0 ? minorToInput(f0.amountMinor) : '',
    rate: f0?.rateMicro ? microToInput(f0.rateMicro) : '',
    iof: bpsToInput(f0?.iofBps ?? DEFAULT_IOF_BPS),
  });
  const [rateInfo, setRateInfo] = useState<{ busy?: boolean; text?: string }>({});
  const [errors, setErrors] = useState<Errors>({});
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => { amountRef.current?.focus(); }, []);

  // Contas e cartões arquivados não aparecem, a não ser o que este lançamento já usa.
  const accounts = data.accounts.filter((a) => !a.archivedAt || a.id === initial?.accountId || a.id === initial?.toAccountId);
  const cards = data.cards.filter((c) => !c.archivedAt || c.id === initial?.cardId);
  const categories = data.categories.filter((c) => !c.archivedAt && c.kind === type);

  const [kind, sourceId] = source.split(':') as ['acc' | 'card', string];
  const card = kind === 'card' && type === 'despesa' ? data.cards.find((c) => c.id === sourceId) : undefined;
  const accountId = kind === 'acc' ? sourceId : '';

  // Ao trocar o tipo, categoria e cartão podem deixar de valer.
  useEffect(() => {
    if (categoryId && !categories.some((c) => c.id === categoryId)) setCategoryId('');
    if (type !== 'despesa' && kind === 'card') setSource(`acc:${data.cards.find((c) => c.id === sourceId)?.payFromAccountId ?? firstActive}`);
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  const parsed = parseMoneyToMinor(amount);
  const useForeign = Boolean(card && foreignOn && !refund);
  const readFx = (v: typeof fx) => ({ amountMinor: parseMoneyToMinor(v.amount) ?? 0, rateMicro: parseMicro(v.rate, true) ?? 0, iofBps: parsePercentToBps(v.iof) ?? -1 });
  const converted = (v: typeof fx) => {
    const r = readFx(v);
    return r.amountMinor > 0 && r.rateMicro > 0 && r.iofBps >= 0 ? foreignToBrl(r.amountMinor, r.rateMicro, r.iofBps) : null;
  };
  const conv = useForeign ? converted(fx) : null;
  /** Mudou algo na moeda: recalcula o valor em reais (que continua editável). */
  function changeFx(patch: Partial<typeof fx>) {
    const next = { ...fx, ...patch };
    setFx(next);
    const c = converted(next);
    if (c) setAmount(minorToInput(c.totalMinor));
  }
  async function loadRate() {
    const today = todayIso();
    const asked = fx.currency;
    setRateInfo({ busy: true });
    try {
      const q = await fetchFx(asked, isValidIsoDate(date) && date < today ? date : today);
      setFx((cur) => {
        if (cur.currency !== asked) return cur;
        const next = { ...cur, rate: microToInput(q.priceMicro) };
        const c = converted(next);
        if (c) setAmount(minorToInput(c.totalMinor));
        return next;
      });
      setRateInfo({ text: `PTAX de venda de ${formatDate(q.asOf)}, Banco Central.` });
    } catch (e) {
      setRateInfo({ text: e instanceof MarketError ? e.message : 'Não consegui buscar a cotação.' });
    }
  }
  const plan = card && parsed && isValidIsoDate(date) ? planInstallments(card, parsed, date, installments) : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    const draft: TxDraft = {
      type,
      amountMinor: parsed ?? 0,
      occurredAt: date,
      description,
      accountId: card ? undefined : accountId,
      cardId: card?.id,
      installmentCount: card ? installments : undefined,
      refund: refund ? true : undefined,
      foreign: useForeign ? { currency: fx.currency, ...readFx(fx) } : undefined,
      toAccountId: type === 'transferencia' ? toAccountId : undefined,
      categoryId: type === 'transferencia' ? undefined : categoryId,
    };
    const errs = validateTransaction({ ...draft, currency: 'BRL', source: 'manual', status: 'confirmado' }, data);
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    onSubmit(draft, { repeatMonthly: allowRepeat && repeat && installments === 1 });
  }

  const fieldProps = (name: keyof Errors) => ({
    id: `${uid}-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${uid}-${name}-err` : undefined,
  });
  const err = (name: keyof Errors) =>
    errors[name] && (
      <p className="field-error" id={`${uid}-${name}-err`}>
        <span aria-hidden="true">⚠</span> {errors[name]}
      </p>
    );
  const day = Number(date.slice(8, 10)) || 1;

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby={`${uid}-title`}>
      <header>
        <h2 id={`${uid}-title`}>{title}</h2>
      </header>
      {note && <p className="muted small" style={{ marginTop: -6, marginBottom: 12 }}>{note}</p>}
      <div className="form-grid">
        {!lockType && (
          <fieldset className="full">
            <legend>Tipo</legend>
            <div className="segmented">
              {(['despesa', 'receita', 'transferencia'] as const).map((t) => (
                <label key={t}>
                  <input type="radio" name={`${uid}-type`} value={t} checked={type === t} onChange={() => setType(t)} />
                  <span>{typeLabel[t]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div>
          <label htmlFor={`${uid}-amount`}>{refund ? 'Valor estornado (R$)' : useForeign ? 'Valor final em reais (R$)' : card && installments > 1 ? 'Valor total da compra (R$)' : 'Valor (R$)'}</label>
          <input ref={amountRef} {...fieldProps('amount')} inputMode="decimal" autoComplete="off" placeholder="0,00"
            value={amount} onChange={(e) => setAmount(e.target.value)} />
          {err('amount')}
        </div>

        <div>
          <label htmlFor={`${uid}-date`}>{refund ? 'Data do estorno' : card ? 'Data da compra' : 'Data'}</label>
          <input type="date" {...fieldProps('date')} value={date} onChange={(e) => setDate(e.target.value)} />
          {err('date')}
        </div>

        <div className="full">
          <label htmlFor={`${uid}-description`}>Descrição</label>
          <input {...fieldProps('description')} maxLength={120} autoComplete="off"
            placeholder={type === 'transferencia' ? 'Ex.: Guardar na poupança' : 'Ex.: Mercado do mês'}
            value={description} onChange={(e) => setDescription(e.target.value)} />
          {err('description')}
        </div>

        <div>
          <label htmlFor={`${uid}-account`}>{type === 'receita' ? 'Entrou na conta' : type === 'transferencia' ? 'Saiu da conta' : refund ? 'Cartão' : 'Pago com'}</label>
          <select {...fieldProps('account')} value={source} onChange={(e) => setSource(e.target.value)}>
            {type === 'despesa' && cards.length > 0 ? (
              <>
                {!refund && <optgroup label="Contas">
                  {accounts.map((a) => <option key={a.id} value={`acc:${a.id}`}>{a.name}{a.archivedAt ? ' (arquivada)' : ''}</option>)}
                </optgroup>}
                <optgroup label="Cartões de crédito">
                  {cards.map((c) => <option key={c.id} value={`card:${c.id}`}>{c.name}{c.archivedAt ? ' (arquivado)' : ''}</option>)}
                </optgroup>
              </>
            ) : (
              accounts.map((a) => <option key={a.id} value={`acc:${a.id}`}>{a.name}{a.archivedAt ? ' (arquivada)' : ''}</option>)
            )}
          </select>
          {err('account')}
        </div>

        {type === 'transferencia' ? (
          <div>
            <label htmlFor={`${uid}-toAccount`}>Foi para a conta</label>
            <select {...fieldProps('toAccount')} value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
              <option value="">Escolha…</option>
              {accounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            {err('toAccount')}
            <p className="small muted" style={{ marginTop: 4 }}>Transferências entre suas contas não contam como entrada nem saída. Para pagar fatura, use a área Cartões.</p>
          </div>
        ) : (
          <div>
            <label htmlFor={`${uid}-category`}>Categoria</label>
            <select {...fieldProps('category')} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Escolha…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {err('category')}
          </div>
        )}

        {card && !refund && (
          <div className="full">
            <div className="check-row">
              <input type="checkbox" id={`${uid}-fx`} checked={foreignOn} onChange={(e) => setForeignOn(e.target.checked)} />
              <label htmlFor={`${uid}-fx`} style={{ margin: 0 }}>Compra em outra moeda</label>
            </div>
            {foreignOn && (
              <fieldset className="form-grid" style={{ marginTop: 12 }}>
                <legend className="sr-only">Compra em outra moeda</legend>
                <div>
                  <label htmlFor={`${uid}-fxcur`}>Moeda</label>
                  <select id={`${uid}-fxcur`} value={fx.currency}
                    onChange={(e) => { changeFx({ currency: e.target.value as ForeignCurrency, rate: '' }); setRateInfo({}); }}>
                    {FOREIGN_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor={`${uid}-foreign`}>Valor em {fx.currency}</label>
                  <input {...fieldProps('foreign')} inputMode="decimal" autoComplete="off" placeholder="0,00" value={fx.amount} onChange={(e) => changeFx({ amount: e.target.value })} />
                  {err('foreign')}
                </div>
                <div>
                  <label htmlFor={`${uid}-fxrate`}>Cotação (R$ por {fx.currency})</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input id={`${uid}-fxrate`} inputMode="decimal" autoComplete="off" value={fx.rate} onChange={(e) => { changeFx({ rate: e.target.value }); setRateInfo({}); }} />
                    <button type="button" className="btn-secondary" disabled={rateInfo.busy} onClick={() => void loadRate()}>{rateInfo.busy ? 'Buscando…' : 'Buscar'}</button>
                  </div>
                  <p className="small muted" role="status" style={{ marginTop: 4 }}>{rateInfo.text}</p>
                </div>
                <div>
                  <label htmlFor={`${uid}-fxiof`}>IOF (%)</label>
                  <input id={`${uid}-fxiof`} inputMode="decimal" autoComplete="off" value={fx.iof} onChange={(e) => changeFx({ iof: e.target.value })} />
                </div>
                <p className="full small preview-line" aria-live="polite">
                  {conv && <><strong>{formatMinor(conv.baseMinor)}</strong> + IOF {formatMinor(conv.iofMinor)} = <strong>{formatMinor(conv.totalMinor)}</strong>. </>}
                  O banco costuma cobrar uma cotação um pouco maior. Quando a fatura chegar, ajuste o valor final em reais.
                </p>
              </fieldset>
            )}
          </div>
        )}

        {card && !refund && allowInstallments && (
          <div>
            <label htmlFor={`${uid}-installments`}>Parcelas</label>
            <select {...fieldProps('installments')} value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>
              {Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n === 1 ? 'À vista (1×)' : `${n}×`}</option>
              ))}
            </select>
            {err('installments')}
          </div>
        )}

        {card && (
          <p className="full small preview-line" aria-live="polite">
            {plan ? (
              <>
                {plan.length > 1
                  ? <>{plan.length}× de <strong>{formatMinor(plan[1]!.amountMinor)}</strong>{plan[0]!.amountMinor !== plan[1]!.amountMinor && <> (1ª de {formatMinor(plan[0]!.amountMinor)})</>}. </>
                  : null}
                {plan.length > 1 ? '1ª parcela' : refund ? 'Abate' : 'Entra'} na fatura de <strong>{formatMonthShort(plan[0]!.statementMonth)}</strong>, que vence em {formatDate(cycleFor(card, plan[0]!.statementMonth).dueDate)}
                {plan.length > 1 && <>; última em {formatMonthShort(plan[plan.length - 1]!.statementMonth)}</>}.
              </>
            ) : (
              <>Compras até o dia {card.closingDay - 1 || 'anterior ao fechamento'} entram na fatura do mês; a partir do dia {card.closingDay}, na seguinte.</>
            )}
          </p>
        )}

        {allowRepeat && installments === 1 && (
          <div className="full check-row">
            <input type="checkbox" id={`${uid}-repeat`} checked={repeat} onChange={(e) => setRepeat(e.target.checked)}
              aria-describedby={`${uid}-repeat-hint`} />
            <div>
              <label htmlFor={`${uid}-repeat`} style={{ margin: 0 }}>Repetir todo mês</label>
              <p className="small muted" id={`${uid}-repeat-hint`}>
                {repeat
                  ? `Todo dia ${day}, este lançamento aparece em "A confirmar". Nada é registrado sem você confirmar.`
                  : 'Para aluguel, salário, assinaturas e outras contas fixas.'}
              </p>
            </div>
          </div>
        )}

        <div className="form-actions full">
          <button type="button" className="btn-secondary" onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn-primary">{submitLabel}</button>
        </div>
      </div>
    </form>
  );
}
