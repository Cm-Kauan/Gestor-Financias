import type { TransactionType } from '../../domain/types';

export const typeLabel: Record<TransactionType, string> = {
  receita: 'Entrada',
  despesa: 'Saída',
  transferencia: 'Transferência',
};

export function TypePill({ type }: { type: TransactionType }) {
  return <span className={`pill ${type}`}>{typeLabel[type]}</span>;
}
