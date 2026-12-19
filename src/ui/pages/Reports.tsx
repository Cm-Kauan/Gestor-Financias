import { useMemo, useState } from 'react';
import { formatDate, formatMonth, formatMonthShort, todayIso } from '../../domain/dates';
import { formatMinor } from '../../domain/money';
import { buildReport, periodOf, reportCsv, shiftPeriod, type PeriodKind } from '../../domain/reports';
import type { YearMonth } from '../../domain/types';
import type { Finance } from '../../data/useFinance';
import { Amount, Signed } from '../components/Amount';
import { CategoryBars } from '../components/CategoryBars';

const kinds: [PeriodKind, string][] = [[1, 'Mês'], [3, 'Trimestre'], [6, 'Semestre'], [12, 'Ano']];
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Reports({ finance, month, setMonth }: { finance: Finance; month: YearMonth; setMonth: (m: YearMonth) => void }) {
  const { data, transactions } = finance;
  const today = todayIso();
  const [kind, setKind] = useState<PeriodKind>(1);
  const [categoryId, setCategoryId] = useState('');
  const [source, setSource] = useState('');
  const [listOpen, setListOpen] = useState(false);

  const period = useMemo(() => periodOf(kind, month), [kind, month]);
  const previous = shiftPeriod(period, -1), next = shiftPeriod(period, 1);
  const filter = useMemo(() => ({ categoryId: categoryId || undefined, source: source || undefined }), [categoryId, source]);
  const r = useMemo(() => buildReport(transactions, period.months, filter, today), [transactions, period, filter, today]);
  const before = useMemo(() => buildReport(transactions, shiftPeriod(period, -1).months, filter, today), [transactions, period, filter, today]);

  const name = (list: { id: string; name: string }[], id?: string) => list.find((x) => x.id === id)?.name;
  const ongoing = today.slice(0, 7) >= period.months[0]! && today.slice(0, 7) <= period.months.at(-1)!;
  const filtered = Boolean(categoryId || source);
  const label = capital(period.label);

  function download() {
    const url = URL.createObjectURL(new Blob([reportCsv(r.items, data)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-${period.months[0]}-a-${period.months.at(-1)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-header">
        <h1>Relatórios</h1>
        <button type="button" className="btn-secondary" onClick={download} disabled={r.items.length === 0}>Baixar planilha (CSV)</button>
      </div>

      <section className="card report-filters" aria-label="Período e filtros">
        <fieldset>
          <legend>Período</legend>
          <div className="segmented">
            {kinds.map(([k, l]) => (
              <label key={k}><input type="radio" name="report-kind" checked={kind === k} onChange={() => setKind(k)} /><span>{l}</span></label>
            ))}
          </div>
        </fieldset>
        <div className="month-picker" role="group" aria-label="Mudar período">
          <button type="button" className="btn-ghost btn-sm" onClick={() => setMonth(previous.months[0]!)} aria-label={`Período anterior: ${previous.label}`}>‹</button>
          <span className="label" aria-live="polite">{label}</span>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setMonth(next.months[0]!)} aria-label={`Próximo período: ${next.label}`}>›</button>
        </div>
        <div>
          <label htmlFor="rp-cat">Categoria</label>
          <select id="rp-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Todas</option>
            <optgroup label="Saídas">{data.categories.filter((c) => c.kind === 'despesa').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
            <optgroup label="Entradas">{data.categories.filter((c) => c.kind === 'receita').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          </select>
        </div>
        <div>
          <label htmlFor="rp-src">Conta ou cartão</label>
          <select id="rp-src" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Todos</option>
            <optgroup label="Contas">{data.accounts.map((a) => <option key={a.id} value={`acc:${a.id}`}>{a.name}</option>)}</optgroup>
            {data.cards.length > 0 && <optgroup label="Cartões">{data.cards.map((c) => <option key={c.id} value={`card:${c.id}`}>{c.name}</option>)}</optgroup>}
          </select>
        </div>
      </section>

      <section className="tiles" aria-label={`Totais de ${period.label}`}>
        <div className="tile">
          <p className="label">Entradas</p><p className="value"><Amount minor={r.incomeMinor} /></p>
          <p className="hint">{capital(previous.label)}: {formatMinor(before.incomeMinor)}</p>
        </div>
        <div className="tile">
          <p className="label">Saídas</p><p className="value"><Amount minor={r.expenseMinor} /></p>
          <p className="hint">{capital(previous.label)}: {formatMinor(before.expenseMinor)}</p>
        </div>
        <div className="tile">
          <p className="label">Resultado</p><p className="value"><Signed minor={r.resultMinor} /></p>
          <p className="hint">{capital(previous.label)}: <Signed minor={before.resultMinor} /></p>
        </div>
      </section>

      {(ongoing || r.futureExpenseMinor > 0 || r.pendingCount > 0 || filtered) && (
        <ul className="small muted report-notes">
          {filtered && <li>Com filtros aplicados: os totais são só do que foi filtrado.</li>}
          {ongoing && <li>Período em andamento: a comparação com o anterior ainda é parcial.</li>}
          {r.futureExpenseMinor > 0 && <li>As saídas incluem {formatMinor(r.futureExpenseMinor)} com data depois de hoje, como parcelas já compradas.</li>}
          {r.pendingCount > 0 && <li>{r.pendingCount} lançamento(s) em revisão ficaram fora dos totais.</li>}
        </ul>
      )}

      {r.items.length === 0 ? (
        <section className="card empty">
          <strong>Nada {filtered ? 'com esses filtros' : 'registrado'} em {period.label}.</strong>
          {filtered && <button type="button" className="btn-secondary" onClick={() => { setCategoryId(''); setSource(''); }}>Limpar filtros</button>}
        </section>
      ) : (
        <>
          {kind > 1 && (
            <section className="card" aria-labelledby="rp-months">
              <header><h2 id="rp-months">Mês a mês</h2></header>
              <div className="table-scroll">
                <table className="table compact">
                  <thead><tr><th scope="col">Mês</th><th scope="col" className="num">Entradas</th><th scope="col" className="num">Saídas</th><th scope="col" className="num">Resultado</th></tr></thead>
                  <tbody>
                    {r.byMonth.map((m) => (
                      <tr key={m.month}>
                        <td><button type="button" className="btn-ghost btn-sm link-cell" onClick={() => { setKind(1); setMonth(m.month); }} aria-label={`Abrir relatório de ${formatMonth(m.month)}`}>{formatMonthShort(m.month).slice(0, 3)}</button></td>
                        <td className="num">{formatMinor(m.incomeMinor)}</td><td className="num">{formatMinor(m.expenseMinor)}</td>
                        <td className="num"><Signed minor={m.incomeMinor - m.expenseMinor} /></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><th scope="row">Total</th><td className="num">{formatMinor(r.incomeMinor)}</td><td className="num">{formatMinor(r.expenseMinor)}</td><td className="num"><Signed minor={r.resultMinor} /></td></tr></tfoot>
                </table>
              </div>
            </section>
          )}

          <div className="grid two">
            {([['Saídas por categoria', r.expenseByCategory], ['Entradas por categoria', r.incomeByCategory]] as const).map(([title, totals]) => (
              <section key={title} className="card" aria-label={title}>
                <header><h2>{title}</h2></header>
                {totals.length === 0 ? <p className="muted">Nada neste período.</p> : <CategoryBars totals={totals} categories={data.categories} caption={`${title} em ${period.label}`} />}
              </section>
            ))}
          </div>

          <section className="card" aria-label="Lançamentos do relatório">
            <details open={listOpen} onToggle={(e) => setListOpen(e.currentTarget.open)}>
              <summary><strong>Ver lançamentos que formam estes totais ({r.items.length})</strong></summary>
              {listOpen && (
                <ul className="tx-list" style={{ marginTop: 12 }}>
                  {r.items.map((t) => (
                    <li key={t.id} className="tx-item">
                      <div>
                        <div className="desc">{t.description}</div>
                        <div className="meta">
                          <span>{formatDate(t.occurredAt)}</span>·<span>{name(data.categories, t.categoryId) ?? 'Sem categoria'}</span>·
                          <span>{(t.cardId ? name(data.cards, t.cardId) : name(data.accounts, t.accountId)) ?? 'Removido'}</span>
                          {t.installmentCount && <span className="pill">Parcela {t.installmentIndex}/{t.installmentCount}</span>}
                          {t.refund && <span className="pill receita">Estorno</span>}
                        </div>
                      </div>
                      <div className="side"><Amount minor={t.amountMinor} type={t.type} refund={t.refund} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </section>
        </>
      )}
      <p className="small muted">Transferências entre contas, pagamentos de fatura, aportes e resgates não são entrada nem saída, por isso não aparecem aqui.</p>
    </>
  );
}
