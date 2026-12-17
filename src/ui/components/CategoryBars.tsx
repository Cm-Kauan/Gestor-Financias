import type { CategoryTotal } from '../../domain/ledger';
import { formatMinor } from '../../domain/money';
import type { Category } from '../../domain/types';

/**
 * Barras horizontais de um só tom (o trabalho é magnitude, não identidade).
 * É uma tabela de verdade: nome, barra, valor e %, então a leitura não depende do gráfico.
 */
export function CategoryBars({
  totals,
  categories,
  caption,
  limit,
}: {
  totals: CategoryTotal[];
  categories: Category[];
  caption: string;
  limit?: number;
}) {
  const total = totals.reduce((a, t) => a + t.totalMinor, 0);
  const max = totals[0]?.totalMinor ?? 0;
  let rows = totals;
  if (limit && totals.length > limit) {
    // Excedentes viram "Outras", em vez de sumirem.
    const rest = totals.slice(limit - 1);
    rows = [
      ...totals.slice(0, limit - 1),
      { categoryId: '__outras', totalMinor: rest.reduce((a, t) => a + t.totalMinor, 0), count: rest.reduce((a, t) => a + t.count, 0) },
    ];
  }
  const name = (id: string | undefined) =>
    id === '__outras' ? 'Outras categorias' : categories.find((c) => c.id === id)?.name ?? 'Sem categoria';

  return (
    <table className="bars">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only">
        <tr><th scope="col">Categoria</th><td>Proporção</td><td>Valor</td><td>% do total</td></tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const pct = total > 0 ? (r.totalMinor / total) * 100 : 0;
          const width = max > 0 ? Math.max((r.totalMinor / max) * 100, 0.5) : 0;
          return (
            <tr key={r.categoryId ?? 'none'} title={`${name(r.categoryId)}: ${formatMinor(r.totalMinor)} em ${r.count} lançamento${r.count === 1 ? '' : 's'}`}>
              <th scope="row">{name(r.categoryId)}</th>
              <td aria-hidden="true"><div className="track"><div className="fill" style={{ width: `${width}%` }} /></div></td>
              <td className="val num">{formatMinor(r.totalMinor)}</td>
              <td className="pct num">{pct.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
