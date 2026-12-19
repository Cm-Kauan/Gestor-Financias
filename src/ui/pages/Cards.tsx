import { useMemo, useState, type FormEvent } from 'react';
import {
  annualFeeDue, cardUsage, cycleFor, openStatementMonth, statementFor, statementToPay, statusLabel, upcomingStatements, type Statement,
} from '../../domain/cards';
import { formatDate, formatMonthShort, shiftMonth, todayIso } from '../../domain/dates';
import { formatMinor, minorToInput, parseMoneyToMinor } from '../../domain/money';
import type { CreditCard, Transaction } from '../../domain/types';
import { validateCard } from '../../domain/validation';
import { purchaseGroup, type CardInput, type Finance, type TxDraft } from '../../data/useFinance';
import { Amount } from '../components/Amount';
import { TransactionForm } from '../components/TransactionForm';
import { useToast } from '../components/Toast';

const monthNames = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const days = Array.from({ length: 31 }, (_, i) => i + 1);

function CardForm({ finance, editing, onDone }: { finance: Finance; editing?: CreditCard; onDone: (id?: string) => void }) {
  const { data } = finance;
  const accounts = data.accounts.filter((a) => !a.archivedAt);
  const [name, setName] = useState(editing?.name ?? '');
  const [closingDay, setClosingDay] = useState(editing?.closingDay ?? 1);
  const [dueDay, setDueDay] = useState(editing?.dueDay ?? 10);
  const [limit, setLimit] = useState(editing?.limitMinor ? minorToInput(editing.limitMinor) : '');
  const [payFrom, setPayFrom] = useState(editing?.payFromAccountId ?? accounts[0]?.id ?? '');
  const fee0 = editing?.annualFee;
  const [fee, setFee] = useState(fee0 ? minorToInput(fee0.amountMinor) : '');
  const [feeMonth, setFeeMonth] = useState(fee0?.month ?? 1);
  const [feeParts, setFeeParts] = useState(fee0?.installments ?? 1);
  const [errors, setErrors] = useState<ReturnType<typeof validateCard>>({});
  const toast = useToast();

  function submit(e: FormEvent) {
    e.preventDefault();
    const limitMinor = limit.trim() === '' ? undefined : parseMoneyToMinor(limit) ?? -1;
    const annualFee = fee.trim() === '' ? undefined
      : { amountMinor: parseMoneyToMinor(fee) ?? 0, month: feeMonth, installments: feeParts, skippedYears: fee0?.skippedYears ?? [] };
    const input: CardInput = { name: name.trim(), closingDay, dueDay, limitMinor, payFromAccountId: payFrom || undefined, annualFee };
    const errs = validateCard(input, data, editing?.id);
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) { document.getElementById(`card-${first}`)?.focus(); return; }
    if (editing) {
      finance.updateCard(editing.id, input);
      toast({ text: 'Cartão atualizado.' });
      onDone(editing.id);
    } else {
      const id = finance.addCard(input);
      toast({ text: `Cartão “${input.name}” criado.` });
      onDone(id);
    }
  }

  const fp = (k: keyof typeof errors) => ({
    id: `card-${k}`,
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `card-${k}-err` : undefined,
  });
  const er = (k: keyof typeof errors) => errors[k] && <p className="field-error" id={`card-${k}-err`}><span aria-hidden="true">⚠</span> {errors[k]}</p>;
  const example = cycleFor({ closingDay, dueDay }, '2027-03');

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="card-form-title">
      <header><h2 id="card-form-title">{editing ? `Editar ${editing.name}` : 'Novo cartão'}</h2></header>
      <div className="form-grid">
        <div className="full">
          <label htmlFor="card-name">Nome</label>
          <input {...fp('name')} value={name} maxLength={40} placeholder="Ex.: Nubank, Itaú Visa" onChange={(e) => setName(e.target.value)} autoFocus />
          {er('name')}
        </div>
        <div>
          <label htmlFor="card-closingDay">Dia do fechamento</label>
          <select {...fp('closingDay')} value={closingDay} onChange={(e) => setClosingDay(Number(e.target.value))}>
            {days.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          {er('closingDay')}
        </div>
        <div>
          <label htmlFor="card-dueDay">Dia do vencimento</label>
          <select {...fp('dueDay')} value={dueDay} onChange={(e) => setDueDay(Number(e.target.value))}>
            {days.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          {er('dueDay')}
        </div>
        <p className="full small preview-line">
          Exemplo: a fatura que fecha em {formatDate(example.closingDate)} recebe compras de {formatDate(example.periodStart)} a {formatDate(example.periodEnd)} e vence em {formatDate(example.dueDate)}.
          {editing && ' Mudar os dias vale para compras novas; as já lançadas ficam na fatura em que caíram.'}
        </p>
        <div>
          <label htmlFor="card-limit">Limite (R$, opcional)</label>
          <input {...fp('limit')} inputMode="decimal" placeholder="Ex.: 5.000,00" value={limit} onChange={(e) => setLimit(e.target.value)} />
          {er('limit')}
        </div>
        <div>
          <label htmlFor="card-payFrom">Pagar a fatura com</label>
          <select {...fp('payFrom')} value={payFrom} onChange={(e) => setPayFrom(e.target.value)}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          {er('payFrom')}
        </div>
        <div>
          <label htmlFor="card-annualFee">Anuidade, total do ano (R$, opcional)</label>
          <input {...fp('annualFee')} inputMode="decimal" placeholder="Em branco = sem anuidade" value={fee} onChange={(e) => setFee(e.target.value)} />
          {er('annualFee')}
        </div>
        {fee.trim() !== '' && (
          <>
            <div>
              <label htmlFor="card-feeMonth">Mês da cobrança</label>
              <select id="card-feeMonth" value={feeMonth} onChange={(e) => setFeeMonth(Number(e.target.value))}>
                {monthNames.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="card-feeParts">Parcelas da anuidade</label>
              <select id="card-feeParts" value={feeParts} onChange={(e) => setFeeParts(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}×</option>)}
              </select>
            </div>
            <p className="full small muted">Todo ano, nesse mês, a anuidade aparece aqui para você confirmar, ajustar ou pular.</p>
          </>
        )}
        <div className="form-actions full">
          <button type="button" className="btn-secondary" onClick={() => onDone()}>Cancelar</button>
          <button type="submit" className="btn-primary">{editing ? 'Salvar' : 'Criar cartão'}</button>
        </div>
      </div>
    </form>
  );
}

function PayForm({ finance, statement, onDone }: { finance: Finance; statement: Statement; onDone: () => void }) {
  const { data } = finance;
  const toast = useToast();
  const accounts = data.accounts.filter((a) => !a.archivedAt);
  const [amount, setAmount] = useState(minorToInput(statement.remainingMinor));
  const [date, setDate] = useState(todayIso());
  const [accountId, setAccountId] = useState(statement.card.payFromAccountId ?? accounts[0]?.id ?? '');
  const [error, setError] = useState('');
  const label = formatMonthShort(statement.cycle.month);

  function submit(e: FormEvent) {
    e.preventDefault();
    const v = parseMoneyToMinor(amount);
    if (v === null) { setError('Informe um valor maior que zero.'); document.getElementById('pay-amount')?.focus(); return; }
    if (v > statement.remainingMinor) { setError(`O valor passa do que falta pagar (${formatMinor(statement.remainingMinor)}).`); document.getElementById('pay-amount')?.focus(); return; }
    finance.payStatement(statement.card, statement.cycle.month, v, date, accountId, label);
    toast({ text: v === statement.remainingMinor ? `Fatura de ${label} paga.` : `Pagamento parcial de ${formatMinor(v)} registrado.` });
    onDone();
  }

  return (
    <form className="card attention" onSubmit={submit} noValidate aria-labelledby="pay-title">
      <header><h2 id="pay-title">Pagar fatura de {label}</h2><span className="small muted">Falta {formatMinor(statement.remainingMinor)}</span></header>
      <p className="small muted" style={{ marginTop: -6, marginBottom: 12 }}>
        O pagamento sai da conta, mas não conta como gasto: as compras já foram contadas quando você as fez.
      </p>
      <div className="form-grid">
        <div>
          <label htmlFor="pay-amount">Valor pago (R$)</label>
          <input id="pay-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'pay-err' : undefined} autoFocus />
          {error && <p className="field-error" id="pay-err"><span aria-hidden="true">⚠</span> {error}</p>}
        </div>
        <div>
          <label htmlFor="pay-date">Data do pagamento</label>
          <input id="pay-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="full">
          <label htmlFor="pay-account">Saiu da conta</label>
          <select id="pay-account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div className="form-actions full">
          <button type="button" className="btn-secondary" onClick={onDone}>Cancelar</button>
          <button type="submit" className="btn-primary">Registrar pagamento</button>
        </div>
      </div>
    </form>
  );
}

/** Estorno de uma compra: sugere o valor da compra inteira, mesmo parcelada. */
const refundDraft = (cardId: string, from?: Transaction & { totalMinor?: number }): Partial<TxDraft> => ({
  type: 'despesa', refund: true, cardId,
  ...(from && { amountMinor: from.totalMinor ?? from.amountMinor, description: `Estorno: ${from.description}`.slice(0, 120), categoryId: from.categoryId }),
});

type Mode = { kind: 'none' } | { kind: 'newCard' } | { kind: 'editCard' } | { kind: 'purchase' } | { kind: 'refund'; from?: Transaction } | { kind: 'fee'; year: number } | { kind: 'pay'; statement: Statement };

export function Cards({ finance }: { finance: Finance }) {
  const { data } = finance;
  const toast = useToast();
  const today = todayIso();
  const active = data.cards.filter((c) => !c.archivedAt);
  const [selectedId, setSelectedId] = useState<string | undefined>(active[0]?.id);
  const card = data.cards.find((c) => c.id === selectedId) ?? active[0];
  const [monthByCard, setMonthByCard] = useState<Record<string, string>>({});
  const [mode, setModeRaw] = useState<Mode>({ kind: 'none' });
  const setMode = (m: Mode) => { setModeRaw(m); if (m.kind !== 'none') window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const toPay = useMemo(() => (card ? statementToPay(card, data.transactions, today) : null), [card, data.transactions, today]);
  const month = card ? monthByCard[card.id] ?? toPay?.cycle.month ?? openStatementMonth(card, today) : '';
  const setMonth = (m: string) => card && setMonthByCard((s) => ({ ...s, [card.id]: m }));
  const statement = useMemo(() => (card ? statementFor(card, month, data.transactions, today) : null), [card, month, data.transactions, today]);
  const usage = card ? cardUsage(card, data.transactions) : null;
  const feeYear = card ? annualFeeDue(card, data.transactions, today) : null;
  const upcoming = card ? upcomingStatements(card, data.transactions, today) : [];
  const catName = (id?: string) => data.categories.find((c) => c.id === id)?.name ?? 'Sem categoria';
  const accName = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? 'Conta removida';

  if (data.cards.length === 0 || mode.kind === 'newCard') {
    return (
      <>
        <div className="page-header"><h1>Cartões</h1></div>
        {data.cards.length === 0 && (
          <section className="card">
            <p><strong>Nenhum cartão cadastrado.</strong></p>
            <p className="muted" style={{ marginTop: 6 }}>
              Cadastre o cartão com os dias de fechamento e vencimento. As compras no cartão contam como gasto na data da compra;
              o pagamento da fatura só tira o dinheiro da conta, sem contar de novo.
            </p>
          </section>
        )}
        <CardForm finance={finance} onDone={(id) => { if (id) setSelectedId(id); setMode({ kind: 'none' }); }} />
      </>
    );
  }
  if (!card || !statement || !usage) return null;

  const usedPct = card.limitMinor ? Math.min(100, Math.max(0, (usage.usedMinor / card.limitMinor) * 100)) : 0;
  const c = statement.cycle;

  return (
    <>
      <div className="page-header">
        <h1>Cartões</h1>
        {mode.kind === 'none' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={() => setMode({ kind: 'purchase' })} disabled={!!card.archivedAt}>+ Compra no cartão</button>
            <button type="button" className="btn-secondary" onClick={() => setMode({ kind: 'refund' })} disabled={!!card.archivedAt}>+ Estorno ou crédito</button>
            <button type="button" className="btn-secondary" onClick={() => setMode({ kind: 'newCard' })}>+ Novo cartão</button>
          </div>
        )}
      </div>

      {data.cards.length > 1 && (
        <div className="card-tabs" role="group" aria-label="Escolher cartão">
          {data.cards.map((x) => (
            <button key={x.id} type="button" className="btn-secondary btn-sm" aria-pressed={x.id === card.id}
              onClick={() => { setSelectedId(x.id); setMode({ kind: 'none' }); }}>
              {x.name}{x.archivedAt ? ' (arquivado)' : ''}
            </button>
          ))}
        </div>
      )}

      {mode.kind === 'editCard' && <CardForm finance={finance} editing={card} onDone={() => setMode({ kind: 'none' })} />}
      {mode.kind === 'pay' && <PayForm finance={finance} statement={mode.statement} onDone={() => setMode({ kind: 'none' })} />}
      {mode.kind === 'purchase' && (
        <TransactionForm
          data={data}
          title={`Compra no ${card.name}`}
          lockType
          initial={{ type: 'despesa', cardId: card.id }}
          onCancel={() => setMode({ kind: 'none' })}
          onSubmit={(draft) => {
            finance.addTransaction(draft);
            toast({ text: (draft.installmentCount ?? 1) > 1 ? `Compra em ${draft.installmentCount}× adicionada.` : 'Compra adicionada.' });
            setMode({ kind: 'none' });
          }}
        />
      )}

      {mode.kind === 'refund' && (
        <TransactionForm
          key={mode.from?.id ?? 'refund'}
          data={data}
          title={`Estorno no ${card.name}`}
          submitLabel="Registrar estorno"
          lockType
          note="O estorno diminui a fatura em que cair e o gasto da categoria no mês. Se passar do total da fatura, o crédito vai para a próxima."
          initial={refundDraft(card.id, mode.from && { ...mode.from, totalMinor: purchaseGroup(data, mode.from).reduce((a, t) => a + t.amountMinor, 0) })}
          onCancel={() => setMode({ kind: 'none' })}
          onSubmit={(draft) => { finance.addTransaction(draft); toast({ text: 'Estorno registrado.' }); setMode({ kind: 'none' }); }}
        />
      )}
      {mode.kind === 'fee' && card.annualFee && (
        <TransactionForm
          data={data}
          title={`Anuidade ${mode.year} do ${card.name}`}
          submitLabel="Confirmar anuidade"
          lockType
          note="Confira o valor e a data com a fatura do banco antes de confirmar."
          initial={{
            type: 'despesa', cardId: card.id, amountMinor: card.annualFee.amountMinor, installmentCount: card.annualFee.installments,
            description: `Anuidade ${card.name} ${mode.year}`, categoryId: data.categories.find((x) => x.id === 'cat-outros')?.id,
          }}
          onCancel={() => setMode({ kind: 'none' })}
          onSubmit={(draft) => { finance.addTransaction(draft, { annualFeeYear: mode.year }); toast({ text: 'Anuidade lançada.' }); setMode({ kind: 'none' }); }}
        />
      )}

      {feeYear !== null && card.annualFee && mode.kind === 'none' && (
        <div className="banner info" role="note">
          <span>Anuidade de <strong>{feeYear}</strong>: {formatMinor(card.annualFee.amountMinor)}{card.annualFee.installments > 1 && ` em ${card.annualFee.installments}×`}. Ainda não foi lançada.</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-primary btn-sm" onClick={() => setMode({ kind: 'fee', year: feeYear })}>Conferir e lançar</button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => {
              const before = card.annualFee!;
              finance.updateCard(card.id, { annualFee: { ...before, skippedYears: [...before.skippedYears, feeYear] } });
              toast({ text: `Anuidade de ${feeYear} pulada.`, actionLabel: 'Desfazer', onAction: () => finance.updateCard(card.id, { annualFee: before }) });
            }}>Pular este ano</button>
          </span>
        </div>
      )}

      {toPay && mode.kind === 'none' && (
        <div className={`banner ${toPay.status === 'vencida' ? 'error' : 'warning'}`} role="note">
          <span>
            <span aria-hidden="true">{toPay.status === 'vencida' ? '⚠ ' : '● '}</span>
            Fatura de <strong>{formatMonthShort(toPay.cycle.month)}</strong>: falta pagar <strong>{formatMinor(toPay.remainingMinor)}</strong>
            {toPay.status === 'vencida' ? `, venceu em ${formatDate(toPay.cycle.dueDate)}.` : `, vence em ${formatDate(toPay.cycle.dueDate)}.`}
          </span>
          <button type="button" className="btn-primary btn-sm" onClick={() => { setMonth(toPay.cycle.month); setMode({ kind: 'pay', statement: toPay }); }}>Pagar</button>
        </div>
      )}

      <div className="grid two">
        <section className="card" aria-labelledby="card-summary">
          <header>
            <h2 id="card-summary">{card.name}</h2>
            <span className="small muted">Fecha dia {card.closingDay} · vence dia {card.dueDay}</span>
          </header>
          {card.limitMinor ? (
            <>
              <div className={`meter ${usage.usedMinor > card.limitMinor ? 'over' : ''}`} role="img"
                aria-label={`${usedPct.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% do limite usado`}>
                <div style={{ width: `${usedPct}%` }} />
              </div>
              <dl className="kv compact" style={{ marginTop: 10 }}>
                <dt>Limite</dt><dd className="num">{formatMinor(card.limitMinor)}</dd>
                <dt>Usado (inclui parcelas futuras)</dt><dd className="num">{formatMinor(Math.max(0, usage.usedMinor))}</dd>
                <dt><strong>Disponível</strong></dt>
                <dd className="num" style={{ color: (usage.availableMinor ?? 0) < 0 ? 'var(--danger)' : undefined }}>
                  <strong>{(usage.availableMinor ?? 0) < 0 && '− '}{formatMinor(Math.abs(usage.availableMinor ?? 0))}</strong>
                </dd>
              </dl>
            </>
          ) : (
            <dl className="kv compact">
              <dt>Em aberto (inclui parcelas futuras)</dt><dd className="num">{formatMinor(Math.max(0, usage.usedMinor))}</dd>
            </dl>
          )}
          <p className="small muted" style={{ marginTop: 10 }}>Limite informado por você; confira o valor oficial no app do banco.</p>
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setMode({ kind: 'editCard' })}>Editar cartão</button>
            {card.archivedAt ? (
              <button type="button" className="btn-secondary btn-sm" onClick={() => finance.updateCard(card.id, { archivedAt: undefined })}>Reativar</button>
            ) : (
              <button type="button" className="btn-secondary btn-sm" title="Some das opções de pagamento; o histórico continua"
                onClick={() => { finance.updateCard(card.id, { archivedAt: new Date().toISOString() }); toast({ text: `“${card.name}” arquivado.`, actionLabel: 'Desfazer', onAction: () => finance.updateCard(card.id, { archivedAt: undefined }) }); }}>
                Arquivar
              </button>
            )}
          </div>
        </section>

        <section className="card" aria-labelledby="card-next">
          <header><h2 id="card-next">Próximas faturas</h2><span className="small muted">Parcelas já compradas</span></header>
          {upcoming.length === 0 ? (
            <p className="muted">Nenhuma parcela futura.</p>
          ) : (
            <table className="table">
              <thead><tr><th scope="col">Fatura</th><th scope="col">Vence</th><th scope="col" className="num">Já comprometido</th></tr></thead>
              <tbody>
                {upcoming.map((u) => (
                  <tr key={u.month}>
                    <td><button type="button" className="btn-ghost btn-sm" style={{ padding: '0 4px', minHeight: 0 }} onClick={() => setMonth(u.month)}>{formatMonthShort(u.month)}</button></td>
                    <td>{formatDate(u.dueDate)}</td>
                    <td className="num">{formatMinor(u.totalMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="stmt-title">
        <div className="statement-head" style={{ marginBottom: 12 }}>
          <div className="month-picker" role="group" aria-label="Fatura">
            <button type="button" className="btn-ghost btn-sm" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={`Fatura anterior: ${formatMonthShort(shiftMonth(month, -1))}`}>‹</button>
            <h2 id="stmt-title" className="label" aria-live="polite" style={{ fontSize: '1rem' }}>Fatura de {formatMonthShort(month)}</h2>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setMonth(shiftMonth(month, 1))} aria-label={`Próxima fatura: ${formatMonthShort(shiftMonth(month, 1))}`}>›</button>
          </div>
          <span className={`status ${statement.status}`}>{statusLabel[statement.status]}</span>
        </div>

        <div className="tiles" style={{ marginBottom: 12 }}>
          <div className="tile"><p className="label">Total</p><p className="value">{statement.totalMinor < 0 ? <><Amount minor={-statement.totalMinor} /> <span className="small">de crédito</span></> : <Amount minor={statement.totalMinor} />}</p>
            <p className="hint">Compras de {formatDate(c.periodStart)} a {formatDate(c.periodEnd)}</p></div>
          <div className="tile"><p className="label">Pago</p><p className="value"><Amount minor={statement.paidMinor} /></p>
            <p className="hint">Fecha {formatDate(c.closingDate)}</p></div>
          <div className="tile"><p className="label">Falta pagar</p><p className="value"><Amount minor={statement.remainingMinor} /></p>
            <p className="hint">Vence {formatDate(c.dueDate)}</p></div>
        </div>

        {(statement.creditInMinor > 0 || statement.creditOutMinor > 0) && (
          <p className="small preview-line" style={{ marginBottom: 12 }}>
            {statement.creditInMinor > 0 && <>Crédito de {formatMinor(statement.creditInMinor)} vindo da fatura anterior. </>}
            {statement.creditOutMinor > 0 && <>Sobra {formatMinor(statement.creditOutMinor)} de crédito para a próxima fatura.</>}
          </p>
        )}
        {statement.remainingMinor > 0 && statement.status !== 'aberta' && mode.kind === 'none' && (
          <p style={{ marginBottom: 12 }}>
            <button type="button" className="btn-primary" onClick={() => setMode({ kind: 'pay', statement })}>Pagar esta fatura</button>
          </p>
        )}
        {statement.status === 'aberta' && (
          <p className="small muted" style={{ marginBottom: 12 }}>Fatura aberta: ainda recebe compras até {formatDate(c.periodEnd)}. O pagamento fica disponível depois do fechamento.</p>
        )}

        {statement.items.length === 0 ? (
          <p className="muted">Nenhuma compra nesta fatura.</p>
        ) : (
          <ul className="tx-list">
            {statement.items.map((t) => (
              <li key={t.id} className="tx-item">
                <div>
                  <div className="desc">{t.description}</div>
                  <div className="meta">
                    <span>{formatDate(t.occurredAt)}</span>·<span>{catName(t.categoryId)}</span>
                    {t.installmentCount && <span className="pill">Parcela {t.installmentIndex}/{t.installmentCount}</span>}
                    {t.refund && <span className="pill receita">Estorno</span>}
                    {t.foreign && <span className="pill">{formatMinor(t.foreign.amountMinor, t.foreign.currency)}</span>}
                    {t.source === 'demo' && <span className="pill demo">Exemplo</span>}
                  </div>
                </div>
                <div className="side">
                  <Amount minor={t.amountMinor} type="despesa" refund={t.refund} />
                  {!t.refund && !card.archivedAt && <button type="button" className="btn-ghost btn-sm" aria-label={`Estornar ${t.description}`} onClick={() => setMode({ kind: 'refund', from: t })}>Estornar</button>}
                </div>
              </li>
            ))}
          </ul>
        )}

        {statement.payments.length > 0 && (
          <>
            <h3 style={{ margin: '16px 0 6px' }}>Pagamentos</h3>
            <ul className="tx-list">
              {statement.payments.map((p) => (
                <li key={p.id} className="tx-item">
                  <div>
                    <div className="desc">{formatDate(p.occurredAt)}</div>
                    <div className="meta">De {accName(p.accountId)}</div>
                  </div>
                  <div className="side">
                    <Amount minor={p.amountMinor} />
                    <button type="button" className="btn-ghost btn-sm" style={{ color: 'var(--danger)' }}
                      aria-label={`Excluir pagamento de ${formatDate(p.occurredAt)}`}
                      onClick={() => { const removed = finance.removeTransaction(p.id); toast({ text: 'Pagamento excluído.', actionLabel: 'Desfazer', onAction: () => finance.restoreTransactions(removed) }); }}>
                      Excluir
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
