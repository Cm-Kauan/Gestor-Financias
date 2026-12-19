import { useMemo } from 'react';
import { portfolio } from '../../domain/investments';
import { annualFeeDue, openStatementMonth, statementFor, statementToPay } from '../../domain/cards';
import { formatDate, formatMonthShort, todayIso } from '../../domain/dates';
import { accountBalances, sortByDateDesc, summarizeMonth } from '../../domain/ledger';
import type { YearMonth } from '../../domain/types';
import type { Finance } from '../../data/useFinance';
import { Amount, Signed } from '../components/Amount';
import { formatMinor } from '../../domain/money';
import { CategoryBars } from '../components/CategoryBars';
import { MonthPicker } from '../components/MonthPicker';

const plural = (n: number) => `${n} lançamento${n === 1 ? '' : 's'}`;

export function Overview({ finance, month, setMonth }: { finance: Finance; month: YearMonth; setMonth: (m: YearMonth) => void }) {
  const { data } = finance;
  const txs = finance.transactions;
  const s = useMemo(() => summarizeMonth(txs, month), [txs, month]);
  const balances = useMemo(() => accountBalances(data.accounts, txs), [data.accounts, txs]);
  const inv = useMemo(() => portfolio(data, todayIso()), [data]);
  const invOpen = inv.positions.filter((p) => p.open).length;
  const recent = useMemo(
    () => sortByDateDesc(txs.filter((t) => t.occurredAt.startsWith(month))).slice(0, 5),
    [txs, month],
  );
  const catName = (id?: string) => data.categories.find((c) => c.id === id)?.name;
  const accName = (id?: string) => data.accounts.find((a) => a.id === id)?.name;
  const cardName = (id?: string) => data.cards.find((c) => c.id === id)?.name ?? 'cartão removido';
  const totalBalance = [...balances.values()].reduce((a, v) => a + v, 0);

  return (
    <>
      <div className="page-header">
        <h1>Visão geral</h1>
        <MonthPicker value={month} onChange={setMonth} />
      </div>

      <section className="tiles" aria-label="Resumo do mês">
        <div className="tile">
          <p className="label">Entradas</p>
          <p className="value"><Amount minor={s.incomeMinor} /></p>
          <p className="hint">{plural(s.incomeByCategory.reduce((a, c) => a + c.count, 0))}</p>
        </div>
        <div className="tile">
          <p className="label">Saídas</p>
          <p className="value"><Amount minor={s.expenseMinor} /></p>
          <p className="hint">{plural(s.expenseByCategory.reduce((a, c) => a + c.count, 0))}</p>
        </div>
        <div className="tile">
          <p className="label">Resultado do mês</p>
          <p className="value"><Signed minor={s.resultMinor} /></p>
          <p className="hint">Entradas menos saídas</p>
        </div>
        <div className="tile">
          <p className="label">Saldo nas contas</p>
          <p className="value"><Signed minor={totalBalance} /></p>
          <p className="hint">Saldos iniciais + lançamentos</p>
        </div>
      </section>

      {finance.due.length > 0 && (
        <div className="banner info" role="note">
          <span><strong>{finance.due.length} lançamento{finance.due.length === 1 ? "" : "s"} recorrente{finance.due.length === 1 ? "" : "s"} esperando confirmação.</strong> Só entram nos totais depois de confirmados.</span>
          <a className="btn btn-primary btn-sm" href="#/lancamentos" onClick={() => setMonth(finance.due[0]!.month)}>Revisar</a>
        </div>
      )}

      {s.pendingCount > 0 && (
        <p className="banner warning" role="note">
          <span><span aria-hidden="true">⚠ </span>{s.pendingCount} lançamento(s) em revisão não entram nos totais.</span>
        </p>
      )}

      <div className="grid two">
        <section className="card" aria-labelledby="ov-cat">
          <header>
            <h2 id="ov-cat">Para onde foi o dinheiro</h2>
            <span className="small muted">Saídas por categoria</span>
          </header>
          {s.expenseByCategory.length === 0 ? (
            <div className="empty"><strong>Nenhuma saída neste mês.</strong><a className="btn btn-secondary" href="#/lancamentos">Registrar lançamento</a></div>
          ) : (
            <CategoryBars totals={s.expenseByCategory} categories={data.categories} caption={`Saídas por categoria em ${month}`} limit={7} />
          )}
        </section>

        <div className="grid">
          <section className="card" aria-labelledby="ov-acc">
            <header>
              <h2 id="ov-acc">Contas</h2>
              <span className="small muted">Saldo calculado</span>
            </header>
            <dl className="kv">
              {data.accounts.filter((a) => !a.archivedAt || (balances.get(a.id) ?? 0) !== 0).map((a) => (
                <div key={a.id} style={{ display: 'contents' }}>
                  <dt>{a.name}{a.archivedAt && <span className="small muted"> (arquivada)</span>}</dt>
                  <dd><Signed minor={balances.get(a.id) ?? 0} /></dd>
                </div>
              ))}
            </dl>
            {s.cardPaymentMinor > 0 && (
              <p className="small muted" style={{ marginTop: 10 }}>
                <Amount minor={s.cardPaymentMinor} /> em pagamentos de fatura neste mês (não contam como saída: as compras já contaram).
              </p>
            )}
            {s.investedMinor !== 0 && (
              <p className="small muted" style={{ marginTop: 10 }}>
                <Amount minor={Math.abs(s.investedMinor)} /> {s.investedMinor > 0 ? 'a mais em aportes do que em resgates' : 'a mais em resgates do que em aportes'} de investimentos neste mês (não contam como saída nem entrada).
              </p>
            )}
            {s.transferMinor > 0 && (
              <p className="small muted" style={{ marginTop: 10 }}>
                <Amount minor={s.transferMinor} /> transferidos entre contas neste mês (não contam como saída).
              </p>
            )}
          </section>

          {invOpen > 0 && (
            <section className="card" aria-labelledby="ov-inv">
              <header>
                <h2 id="ov-inv">Investimentos</h2>
                <a className="small" href="#/investimentos">Ver detalhes</a>
              </header>
              <dl className="kv">
                <dt>Valor atual <span className="small muted">({invOpen} {invOpen === 1 ? 'posição' : 'posições'}, estimativa)</span></dt>
                <dd><Amount minor={inv.totalMinor} /></dd>
                <dt>Resultado em aberto</dt>
                <dd><Signed minor={inv.totalMinor - inv.costMinor} /></dd>
              </dl>
              <p className="small muted" style={{ marginTop: 10 }}>
                {inv.unpriced > 0 ? `${inv.unpriced} sem cotação, contando pelo valor aplicado. ` : ''}Com as últimas cotações guardadas; a atualização acontece na área Investimentos.
              </p>
            </section>
          )}

          {data.cards.some((c) => !c.archivedAt) && (
            <section className="card" aria-labelledby="ov-cards">
              <header>
                <h2 id="ov-cards">Cartões</h2>
                <a className="small" href="#/cartoes">Ver faturas</a>
              </header>
              <ul className="due-list">
                {data.cards.filter((c) => !c.archivedAt).map((c) => {
                  const today = todayIso();
                  const open = statementFor(c, openStatementMonth(c, today), data.transactions, today);
                  const pay = statementToPay(c, data.transactions, today);
                  return (
                    <li key={c.id} className="due-item" style={{ gridTemplateColumns: '1fr auto' }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{c.name}</div>
                        <div className="small muted">Fatura atual ({formatMonthShort(open.cycle.month)}, fecha {formatDate(open.cycle.closingDate)})</div>
                        {pay ? (
                          <div className="small" style={{ color: pay.status === 'vencida' ? 'var(--danger)' : 'var(--warning)' }}>
                            <span aria-hidden="true">{pay.status === 'vencida' ? '⚠ ' : '● '}</span>
                            A pagar: <span className="num">{formatMinor(pay.remainingMinor)}</span> — {pay.status === 'vencida' ? 'venceu' : 'vence'} {formatDate(pay.cycle.dueDate)}
                          </div>
                        ) : (
                          <div className="small" style={{ color: 'var(--success)' }}><span aria-hidden="true">✓ </span>Nenhuma fatura fechada a pagar</div>
                        )}
                        {annualFeeDue(c, data.transactions, today) !== null && (
                          <div className="small muted">Anuidade esperando confirmação em <a href="#/cartoes">Cartões</a></div>
                        )}
                      </div>
                      <Amount minor={open.remainingMinor} />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="card" aria-labelledby="ov-recent">
            <header>
              <h2 id="ov-recent">Últimos do mês</h2>
              <a className="small" href="#/lancamentos">Ver todos</a>
            </header>
            {recent.length === 0 ? (
              <p className="muted">Sem lançamentos neste mês.</p>
            ) : (
              <ul className="tx-list">
                {recent.map((t) => (
                  <li key={t.id} className="tx-item">
                    <div>
                      <div className="desc">{t.description}</div>
                      <div className="meta">
                        <span>{formatDate(t.occurredAt)}</span>·
                        <span>{t.investmentMoveId ? 'Investimentos' : t.type === 'transferencia' ? `${accName(t.accountId)} → ${t.toCardId ? cardName(t.toCardId) : accName(t.toAccountId)}` : t.cardId ? `${catName(t.categoryId)} · ${cardName(t.cardId)}` : catName(t.categoryId)}</span>
                      </div>
                    </div>
                    <div className="side"><Amount minor={t.amountMinor} type={t.type} refund={t.refund} /></div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
