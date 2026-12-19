import { useMemo, useState } from 'react';
import { formatDate, formatMonth, todayIso } from '../../domain/dates';
import { formatMinor } from '../../domain/money';
import { sortByDateDesc, summarizeMonth } from '../../domain/ledger';
import { pendingOccurrences, type Occurrence } from '../../domain/recurrence';
import type { Transaction, TransactionType, YearMonth } from '../../domain/types';
import { draftForEdit, type Finance } from '../../data/useFinance';
import { Amount, Signed } from '../components/Amount';
import { DueList } from '../components/DueList';
import { MonthPicker } from '../components/MonthPicker';
import { RecurrenceManager } from '../components/RecurrenceManager';
import { TransactionForm } from '../components/TransactionForm';
import { useToast } from '../components/Toast';
import { TypePill } from '../components/TypePill';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

type Mode =
  | { kind: 'closed' }
  | { kind: 'new' }
  | { kind: 'edit'; tx: Transaction }
  | { kind: 'adjust'; occ: Occurrence };

export function Transactions({ finance, month, setMonth }: { finance: Finance; month: YearMonth; setMonth: (m: YearMonth) => void }) {
  const { data } = finance;
  const toast = useToast();
  const [mode, setModeRaw] = useState<Mode>({ kind: 'closed' });
  const [typeFilter, setTypeFilter] = useState<'' | TransactionType>('');
  const [catFilter, setCatFilter] = useState('');
  const [query, setQuery] = useState('');

  const setMode = (m: Mode) => {
    setModeRaw(m);
    if (m.kind !== 'closed') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const catName = (id?: string) => data.categories.find((c) => c.id === id)?.name ?? 'Sem categoria';
  const accName = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? 'Conta removida';
  const cardName = (id?: string) => data.cards.find((c) => c.id === id)?.name ?? 'Cartão removido';
  const where = (t: Transaction) =>
    t.investmentMoveId && t.type === 'transferencia'
      ? t.accountId ? `${accName(t.accountId)} → Investimentos` : `Investimentos → ${accName(t.toAccountId)}`
      : t.type === 'transferencia'
      ? `${accName(t.accountId)} → ${t.toCardId ? cardName(t.toCardId) : accName(t.toAccountId)}`
      : `${catName(t.categoryId)} · ${t.cardId ? cardName(t.cardId) : accName(t.accountId)}`;
  const recName = (id?: string) => data.recurrences.find((r) => r.id === id) !== undefined;

  const pending = useMemo(
    () => pendingOccurrences(data.recurrences, data.transactions, month, todayIso()),
    [data.recurrences, data.transactions, month],
  );

  const filtered = useMemo(() => {
    const q = norm(query.trim());
    return sortByDateDesc(
      finance.transactions.filter(
        (t) =>
          t.occurredAt.startsWith(month) &&
          (!typeFilter || t.type === typeFilter) &&
          (!catFilter || t.categoryId === catFilter) &&
          (!q || norm(t.description).includes(q) || norm(catName(t.categoryId)).includes(q)),
      ),
    );
  }, [data, month, typeFilter, catFilter, query]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = useMemo(() => summarizeMonth(filtered, month), [filtered, month]);
  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of filtered) m.set(t.occurredAt, [...(m.get(t.occurredAt) ?? []), t]);
    return [...m.entries()];
  }, [filtered]);

  const hasFilters = Boolean(typeFilter || catFilter || query);

  function remove(t: Transaction) {
    const removed = finance.removeTransaction(t.id);
    toast({
      text: removed.length > 1
        ? `Compra “${t.description}” excluída (${removed.length} parcelas).`
        : t.recurrenceId && recName(t.recurrenceId)
          ? `“${t.description}” excluído. Ele volta para “A confirmar”.`
          : `“${t.description}” excluído.`,
      actionLabel: 'Desfazer',
      onAction: () => finance.restoreTransactions(removed),
    });
  }

  function confirm(o: Occurrence) {
    finance.confirmOccurrence(o);
    toast({ text: `“${o.recurrence.description}” confirmado.` });
  }
  function skip(o: Occurrence) {
    finance.skipOccurrence(o);
    toast({ text: `“${o.recurrence.description}” pulado em ${formatMonth(o.month)}.` });
  }

  return (
    <>
      <div className="page-header">
        <h1>Entradas e saídas</h1>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <MonthPicker value={month} onChange={setMonth} />
          {mode.kind === 'closed' && (
            <button type="button" className="btn-primary" onClick={() => setMode({ kind: 'new' })}>+ Novo lançamento</button>
          )}
        </div>
      </div>

      {mode.kind === 'new' && (
        <TransactionForm
          key="new"
          data={data}
          title="Novo lançamento"
          allowRepeat
          onCancel={() => setMode({ kind: 'closed' })}
          onSubmit={(draft, { repeatMonthly }) => {
            finance.addTransaction(draft, { repeatMonthly });
            toast({ text: repeatMonthly ? 'Lançamento adicionado. Ele vai aparecer todo mês para confirmar.' : 'Lançamento adicionado.' });
            if (!draft.occurredAt.startsWith(month)) setMonth(draft.occurredAt.slice(0, 7));
            setMode({ kind: 'closed' });
          }}
        />
      )}
      {mode.kind === 'edit' && (
        <TransactionForm
          key={mode.tx.id}
          data={data}
          title={mode.tx.refund ? 'Editar estorno' : 'Editar lançamento'}
          lockType={mode.tx.refund}
          submitLabel="Salvar alterações"
          initial={draftForEdit(data, mode.tx)}
          note={mode.tx.purchaseId
            ? `Compra parcelada em ${mode.tx.installmentCount}×: a alteração refaz todas as parcelas.`
            : mode.tx.recurrenceId && recName(mode.tx.recurrenceId) ? 'Este lançamento veio de uma recorrência. A alteração vale só para ele.' : undefined}
          onCancel={() => setMode({ kind: 'closed' })}
          onSubmit={(draft) => {
            finance.updateTransaction(mode.tx.id, draft);
            toast({ text: 'Lançamento atualizado.' });
            setMode({ kind: 'closed' });
          }}
        />
      )}
      {mode.kind === 'adjust' && (
        <TransactionForm
          key={`adj-${mode.occ.recurrence.id}-${mode.occ.month}`}
          data={data}
          title={`Confirmar “${mode.occ.recurrence.description}”`}
          submitLabel="Confirmar lançamento"
          lockType
          allowInstallments={false}
          note="Ajuste o que mudou neste mês. A recorrência continua com o valor original."
          initial={{ ...mode.occ.recurrence, occurredAt: mode.occ.date }}
          onCancel={() => setMode({ kind: 'closed' })}
          onSubmit={(draft) => {
            finance.confirmOccurrence(mode.occ, draft);
            toast({ text: `“${draft.description}” confirmado.` });
            setMode({ kind: 'closed' });
          }}
        />
      )}

      {pending.length > 0 && (
        <section className="card attention" aria-labelledby="tx-due">
          <header>
            <h2 id="tx-due">A confirmar em {formatMonth(month)}</h2>
            <span className="small muted">{pending.length} recorrente{pending.length === 1 ? '' : 's'}</span>
          </header>
          <DueList items={pending} data={data} onConfirm={confirm} onSkip={skip}
            onAdjust={(o) => setMode({ kind: 'adjust', occ: o })} />
          <p className="small muted" style={{ marginTop: 8 }}>Itens a confirmar não entram nos totais até você confirmar.</p>
        </section>
      )}

      <section className="card" aria-label="Filtros">
        <div className="filters">
          <div className="search">
            <label htmlFor="f-q">Buscar</label>
            <input id="f-q" type="search" placeholder="Descrição ou categoria" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div>
            <label htmlFor="f-type">Tipo</label>
            <select id="f-type" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value as '' | TransactionType); setCatFilter(''); }}>
              <option value="">Todos</option>
              <option value="despesa">Saídas</option>
              <option value="receita">Entradas</option>
              <option value="transferencia">Transferências</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-cat">Categoria</label>
            <select id="f-cat" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} disabled={typeFilter === 'transferencia'}>
              <option value="">Todas</option>
              {data.categories
                .filter((c) => !typeFilter || c.kind === typeFilter)
                .map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
      </section>

      <section className="tiles" aria-label={hasFilters ? 'Totais com filtros aplicados' : 'Totais do mês'}>
        <div className="tile"><p className="label">Entradas</p><p className="value"><Amount minor={s.incomeMinor} /></p></div>
        <div className="tile"><p className="label">Saídas</p><p className="value"><Amount minor={s.expenseMinor} /></p></div>
        <div className="tile">
          <p className="label">Resultado</p><p className="value"><Signed minor={s.resultMinor} /></p>
          {hasFilters && <p className="hint">Considerando os filtros</p>}
        </div>
      </section>

      <section aria-label="Lançamentos">
        {groups.length === 0 ? (
          <div className="card empty">
            <strong>{hasFilters ? 'Nenhum lançamento com esses filtros.' : 'Nenhum lançamento neste mês.'}</strong>
            {hasFilters ? (
              <button type="button" className="btn-secondary" onClick={() => { setQuery(''); setTypeFilter(''); setCatFilter(''); }}>Limpar filtros</button>
            ) : (
              <button type="button" className="btn-primary" onClick={() => setMode({ kind: 'new' })}>Registrar o primeiro</button>
            )}
          </div>
        ) : (
          groups.map(([date, txs]) => (
            <div className="tx-group" key={date}>
              <h3>{formatDate(date)}</h3>
              <ul className="tx-list">
                {txs.map((t) => (
                  <li key={t.id} className="tx-item">
                    <div>
                      <div className="desc">{t.description}</div>
                      <div className="meta">
                        <TypePill type={t.type} />
                        <span>{where(t)}</span>
                        {t.installmentCount && <span className="pill">Parcela {t.installmentIndex}/{t.installmentCount}</span>}
                        {t.toCardId && <span className="pill transferencia">Pagamento de fatura</span>}
                        {t.investmentMoveId && <span className="pill transferencia">Investimento</span>}
                        {t.refund && <span className="pill receita">Estorno</span>}
                        {t.foreign && <span className="pill">{formatMinor(t.foreign.amountMinor, t.foreign.currency)}</span>}
                        {t.recurrenceId && <span className="pill">↻ Recorrente</span>}
                        {t.imageRef && <span className="pill">De imagem</span>}
                        {t.source === 'demo' && <span className="pill demo">Exemplo</span>}
                        {t.status === 'em_revisao' && <span className="pill">Em revisão</span>}
                      </div>
                    </div>
                    <div className="side">
                      <Amount minor={t.amountMinor} type={t.type} refund={t.refund} />
                      <div className="actions">
                        {t.investmentMoveId ? (
                          <a className="btn btn-ghost btn-sm" href="#/investimentos" aria-label={`Ver ${t.description} em Investimentos`}>Ver</a>
                        ) : t.toCardId ? (
                          <a className="btn btn-ghost btn-sm" href="#/cartoes" aria-label={`Ver ${t.description} em Cartões`}>Ver</a>
                        ) : (
                          <button type="button" className="btn-ghost btn-sm" onClick={() => setMode({ kind: 'edit', tx: t })}
                            aria-label={`Editar ${t.description}`}>Editar</button>
                        )}
                        {!t.investmentMoveId && <button type="button" className="btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => remove(t)}
                          aria-label={`Excluir ${t.description}`}>Excluir</button>}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section className="card" aria-labelledby="tx-rec">
        <header>
          <h2 id="tx-rec">Recorrentes</h2>
          <span className="small muted">Contas fixas, todo mês</span>
        </header>
        <RecurrenceManager finance={finance} />
      </section>
    </>
  );
}
