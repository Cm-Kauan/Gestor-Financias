import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatMonth, formatMonthShort } from '../../domain/dates';
import { formatMinor } from '../../domain/money';
import { niceTicks } from '../../domain/reports';
import type { YearMonth } from '../../domain/types';

export interface ChartSeries { name: string; color: string; values: number[] }

const axisMoney = (minor: number, compact: boolean) => {
  const reais = minor / 100;
  return compact && reais !== 0
    ? `${(reais / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
    : reais.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
};

/** Barra com a ponta dos dados arredondada e a base reta, para cima ou para baixo do zero. */
function barPath(x: number, w: number, y0: number, y1: number): string {
  const r = Math.min(4, w / 2, Math.abs(y1 - y0));
  const s = y1 < y0 ? r : -r;
  return `M${x},${y0}V${y1 + s}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + s}V${y0}Z`;
}

/** Valores por mês, em barras ou linha, com leitura por ponteiro e teclado e tabela equivalente. */
export function TimeChart({ label, months, series, extra = [], kind = 'bar', height = 240, domain, table = true }: {
  /** O que o gráfico mostra, para leitores de tela e legenda da tabela. */
  label: string;
  months: YearMonth[];
  series: ChartSeries[];
  /** Valores que explicam o ponto: aparecem na leitura e na tabela, não como marcas. */
  extra?: { name: string; values: number[] }[];
  kind?: 'bar' | 'line';
  height?: number;
  /** Escala comum entre gráficos pequenos. */
  domain?: [number, number];
  table?: boolean;
}) {
  const uid = useId();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(200, el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const all = series.flatMap((s) => s.values);
  const lo = Math.min(...all), hi = Math.max(...all);
  const ticks = niceTicks(domain?.[0] ?? (kind === 'bar' ? Math.min(0, lo) : lo), domain?.[1] ?? (kind === 'bar' ? Math.max(0, hi) : hi), height < 180 ? 2 : 4);
  const min = ticks[0]!, max = ticks.at(-1)!;
  const compact = Math.max(Math.abs(min), Math.abs(max)) >= 1_000_000;
  const left = 8 + Math.max(...ticks.map((t) => axisMoney(t, compact).length)) * 7;
  const top = 22, bottom = 26, right = 8;
  const plotW = width - left - right;
  const y = (v: number) => top + ((max - v) / (max - min)) * (height - top - bottom);
  const band = plotW / months.length;
  const cx = (i: number) => left + band * (i + 0.5);
  const gap = 2;
  const barW = Math.max(2, Math.min(24, (band * 0.7 - gap * (series.length - 1)) / series.length));
  const every = Math.max(1, Math.ceil(58 / band));

  // Um só rótulo direto: o último ponto da linha, ou a maior barra de uma série única.
  const only = series.length === 1 ? series[0]! : undefined;
  const marked = !only ? -1 : kind === 'line' ? months.length - 1 : hi > 0 ? only.values.indexOf(hi) : -1;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - left;
    setActive(Math.min(months.length - 1, Math.max(0, Math.floor(x / band))));
  };
  const onKey = (e: KeyboardEvent) => {
    const last = months.length - 1, cur = active ?? last;
    const next = e.key === 'ArrowLeft' ? cur - 1 : e.key === 'ArrowRight' ? cur + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (e.key === 'Escape') setActive(null);
    if (next === null) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, next)));
  };
  const rows = [...series, ...extra.map((x) => ({ ...x, color: undefined }))];

  return (
    <div>
      {series.length > 1 && (
        <ul className="chart-legend">
          {series.map((s) => <li key={s.name}><span className="swatch" style={{ background: s.color }} aria-hidden="true" />{s.name}</li>)}
        </ul>
      )}
      <div ref={box} className="chart-box">
        <svg width={width} height={height} role="img" tabIndex={0} aria-label={`${label}. Use as setas para ler cada mês.`}
          aria-describedby={active !== null ? `${uid}-tip` : undefined}
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }}
          onFocus={() => setActive((a) => a ?? months.length - 1)} onBlur={() => setActive(null)} onKeyDown={onKey}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'gridline'} />
              <text x={left - 6} y={y(t) + 4} textAnchor="end">{axisMoney(t, compact)}</text>
            </g>
          ))}
          {months.map((m, i) => (months.length - 1 - i) % every === 0 && (
            <text key={m} x={cx(i)} y={height - 8} textAnchor="middle">{formatMonthShort(m).replace('/20', '/')}</text>
          ))}
          {kind === 'line' && active !== null && <line x1={cx(active)} x2={cx(active)} y1={top} y2={height - bottom} className="crosshair" />}
          {kind === 'bar'
            ? months.map((m, i) => series.map((s, k) => {
              const v = s.values[i]!;
              if (v === 0) return null;
              const x = cx(i) - (barW * series.length + gap * (series.length - 1)) / 2 + k * (barW + gap);
              return <path key={`${m}${s.name}`} className="mark" d={barPath(x, barW, y(0), y(v))} fill={s.color} opacity={active === null || active === i ? 1 : 0.55} />;
            }))
            : series.map((s) => (
              <g key={s.name}>
                <polyline points={s.values.map((v, i) => `${cx(i)},${y(v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {s.values.map((v, i) => (i === s.values.length - 1 || i === active) && <circle key={i} cx={cx(i)} cy={y(v)} r={5} fill={s.color} className="dot" />)}
              </g>
            ))}
          {only && marked >= 0 && (
            <text className="direct" y={y(only.values[marked]!) - 9}
              x={cx(marked) > width - 60 ? width - right : Math.max(left + 2, cx(marked) - 36)}
              textAnchor={cx(marked) > width - 60 ? 'end' : 'start'}>{formatMinor(only.values[marked]!)}</text>
          )}
        </svg>
        {active !== null && active < months.length && (
          <div id={`${uid}-tip`} role="status" className="chart-tip"
            style={cx(active) < width / 2 ? { left: cx(active) + 14 } : { right: width - cx(active) + 14 }}>
            <div className="small">{formatMonth(months[active]!)}</div>
            {rows.map((r) => (
              <div key={r.name} className="tip-row">
                <span className="key" style={{ background: r.color ?? 'transparent' }} aria-hidden="true" />
                <strong className="num">{formatMinor(r.values[active]!)}</strong> <span>{r.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {kind === 'line' && min > 0 && <p className="small muted">A escala não começa do zero, para a variação aparecer.</p>}
      {table && (
        <details className="chart-table">
          <summary className="small">Ver como tabela</summary>
          <div className="table-scroll">
            <table className="table">
              <caption className="sr-only">{label}</caption>
              <thead><tr><th scope="col">Mês</th>{rows.map((r) => <th key={r.name} scope="col" className="num">{r.name}</th>)}</tr></thead>
              <tbody>
                {months.map((m, i) => (
                  <tr key={m}><th scope="row">{formatMonthShort(m)}</th>{rows.map((r) => <td key={r.name} className="num">{formatMinor(r.values[i]!)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
