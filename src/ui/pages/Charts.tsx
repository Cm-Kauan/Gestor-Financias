import { useMemo, useState } from 'react';
import { formatDate, formatMonth, formatMonthShort, monthOf, todayIso } from '../../domain/dates';
import { portfolio } from '../../domain/investments';
import { summarizeMonth } from '../../domain/ledger';
import { formatMinor } from '../../domain/money';
import { buildReport, lastMonths, netWorth, statementTotals } from '../../domain/reports';
import type { Finance } from '../../data/useFinance';
import { Signed } from '../components/Amount';
import { TimeChart } from '../components/TimeChart';

/** Par validado para daltonismo e contraste sobre branco (docs/DECISOES.md D-011). */
const IN = 'var(--bar)', OUT = 'var(--chart-2)';
const MAX_PANELS = 6;

export function Charts({ finance }: { finance: Finance }) {
  const { data, transactions } = finance;
  const today = todayIso();
  const [count, setCount] = useState(6);
  const months = useMemo(() => lastMonths(monthOf(today), count), [today, count]);
  const r = useMemo(() => buildReport(transactions, months, {}, today), [transactions, months, today]);
  const worth = useMemo(() => netWorth(data, months, today), [data, months, today]);
  const pf = useMemo(() => portfolio(data, today), [data, today]);

  const catRows = useMemo(() => {
    const monthly = months.map((m) => new Map(summarizeMonth(transactions, m).expenseByCategory.map((c) => [c.categoryId, c.totalMinor])));
    const all = r.expenseByCategory.map((c) => ({
      key: c.categoryId ?? 'none', name: data.categories.find((x) => x.id === c.categoryId)?.name ?? 'Sem categoria',
      values: monthly.map((m) => m.get(c.categoryId) ?? 0),
    }));
    if (all.length <= MAX_PANELS) return { panels: all, all };
    const rest = all.slice(MAX_PANELS - 1);
    return { all, panels: [...all.slice(0, MAX_PANELS - 1), { key: '__demais', name: `Demais ${rest.length} categorias`, values: months.map((_, i) => rest.reduce((a, c) => a + c.values[i]!, 0)) }] };
  }, [months, transactions, r, data.categories]);
  const catValues = catRows.panels.flatMap((c) => c.values);
  const catDomain: [number, number] = [Math.min(0, ...catValues), Math.max(0, ...catValues)];

  const cards = data.cards.map((c) => ({ card: c, values: statementTotals(c.id, transactions, months) })).filter((c) => c.values.some((v) => v !== 0));
  const open = pf.positions.filter((p) => p.open).map((p) => ({ p, value: p.valueMinor ?? p.costMinor })).sort((a, b) => b.value - a.value);
  const first = worth[0], last = worth.at(-1);
  const span = `${formatMonth(months[0]!)} a ${formatMonth(months.at(-1)!)}`;

  return (
    <>
      <div className="page-header">
        <h1>Gráficos</h1>
        <fieldset>
          <legend className="sr-only">Período</legend>
          <div className="segmented">
            {[6, 12, 24].map((n) => (
              <label key={n}><input type="radio" name="chart-range" checked={count === n} onChange={() => setCount(n)} /><span>{n} meses</span></label>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="muted" style={{ marginTop: -8 }}>De {span}. O mês atual ainda está em andamento.</p>

      <section className="card" aria-labelledby="ch-flow">
        <header><h2 id="ch-flow">Entradas e saídas</h2></header>
        {r.items.length === 0 ? <p className="muted">Nenhuma entrada ou saída no período.</p> : (
          <>
            <p className="small muted chart-sum">
              Entraram {formatMinor(r.incomeMinor)} e saíram {formatMinor(r.expenseMinor)}: resultado de <Signed minor={r.resultMinor} />.
              {r.futureExpenseMinor > 0 && ` Inclui ${formatMinor(r.futureExpenseMinor)} com data depois de hoje.`}
            </p>
            <TimeChart label={`Entradas e saídas por mês, de ${span}`} months={months}
              series={[{ name: 'Entradas', color: IN, values: r.byMonth.map((m) => m.incomeMinor) }, { name: 'Saídas', color: OUT, values: r.byMonth.map((m) => m.expenseMinor) }]}
              extra={[{ name: 'Resultado', values: r.byMonth.map((m) => m.incomeMinor - m.expenseMinor) }]} />
          </>
        )}
      </section>

      <section className="card" aria-labelledby="ch-worth">
        <header><h2 id="ch-worth">Patrimônio</h2></header>
        {!last || !first ? <p className="muted">Aparece a partir do primeiro lançamento.</p> : (
          <>
            <p className="small muted chart-sum">
              {formatMinor(last.totalMinor)} em {formatDate(last.date)}
              {worth.length > 1 && <>, <Signed minor={last.totalMinor - first.totalMinor} /> desde {formatDate(first.date)}</>}.
              {' '}É o saldo das contas mais o valor aplicado em investimentos, menos tudo que você deve no cartão.
            </p>
            <TimeChart label="Patrimônio no fim de cada mês" kind="line" months={worth.map((w) => w.month)}
              series={[{ name: 'Patrimônio', color: IN, values: worth.map((w) => w.totalMinor) }]}
              extra={[{ name: 'Contas', values: worth.map((w) => w.accountsMinor) }, { name: 'Investimentos (aplicado)', values: worth.map((w) => w.investedMinor) }, { name: 'Dívida no cartão', values: worth.map((w) => w.cardDebtMinor) }]} />
            <p className="small muted" style={{ marginTop: 8 }}>
              Os investimentos entram pelo valor aplicado, porque o app não guarda preços antigos.
              {open.length > 0 && <> Pelas últimas cotações, eles valem {formatMinor(pf.totalMinor)} hoje.</>}
              {' '}O que foi cadastrado sem conta de origem aparece a partir da data informada.
            </p>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="ch-cat">
        <header><h2 id="ch-cat">Saídas por categoria</h2><span className="small muted">Todas na mesma escala</span></header>
        {catRows.all.length === 0 ? <p className="muted">Nenhuma saída no período.</p> : (
          <>
            <div className="chart-panels">
              {catRows.panels.map((c) => (
                <div key={c.key}>
                  <h3 className="small">{c.name}</h3>
                  <TimeChart label={`${c.name}: saídas por mês`} months={months} height={150} domain={catDomain} table={false} series={[{ name: c.name, color: OUT, values: c.values }]} />
                </div>
              ))}
            </div>
            <details className="chart-table">
              <summary className="small">Ver como tabela, com todas as categorias</summary>
              <div className="table-scroll">
                <table className="table">
                  <caption className="sr-only">Saídas por categoria e mês, de {span}</caption>
                  <thead><tr><th scope="col">Categoria</th>{months.map((m) => <th key={m} scope="col" className="num">{formatMonthShort(m)}</th>)}<th scope="col" className="num">Total</th></tr></thead>
                  <tbody>{catRows.all.map((c) => <tr key={c.key}><th scope="row">{c.name}</th>{c.values.map((v, i) => <td key={months[i]} className="num">{formatMinor(v)}</td>)}<td className="num"><strong>{formatMinor(c.values.reduce((a, v) => a + v, 0))}</strong></td></tr>)}</tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </section>

      {cards.map(({ card, values }) => (
        <section key={card.id} className="card" aria-labelledby={`ch-card-${card.id}`}>
          <header><h2 id={`ch-card-${card.id}`}>Faturas: {card.name}</h2><span className="small muted">Pelo mês em que fecham</span></header>
          <TimeChart label={`Total das faturas do ${card.name}, compras menos estornos`} months={months} height={200} series={[{ name: 'Total da fatura', color: OUT, values }]} />
        </section>
      ))}

      {open.length > 0 && (
        <section className="card" aria-labelledby="ch-inv">
          <header><h2 id="ch-inv">Investimentos hoje</h2><a className="small" href="#/investimentos">Ver detalhes</a></header>
          <p className="small muted chart-sum">{formatMinor(pf.totalMinor)} pelas últimas cotações guardadas, para {formatMinor(pf.costMinor)} aplicados.{pf.unpriced > 0 && ` ${pf.unpriced} sem cotação, pelo valor aplicado.`}</p>
          <table className="bars">
            <caption className="sr-only">Valor atual de cada investimento</caption>
            <thead className="sr-only"><tr><th scope="col">Investimento</th><td>Proporção</td><td>Valor</td><td>% do total</td></tr></thead>
            <tbody>
              {open.map(({ p, value }) => (
                <tr key={p.asset.id} title={`${p.asset.name}: ${formatMinor(value)}, aplicado ${formatMinor(p.costMinor)}`}>
                  <th scope="row">{p.asset.name}</th>
                  <td aria-hidden="true"><div className="track"><div className="fill" style={{ width: `${Math.max(0.5, (value / open[0]!.value) * 100)}%` }} /></div></td>
                  <td className="val num">{formatMinor(value)}</td>
                  <td className="pct num">{((value / pf.totalMinor) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
