import { formatMinor } from '../../domain/money';
import type { TransactionType } from '../../domain/types';

const sign: Record<TransactionType, string> = { receita: '+', despesa: '−', transferencia: '' };
const spoken: Record<TransactionType, string> = { receita: 'entrada de', despesa: 'saída de', transferencia: 'transferência de' };

/** Valor com sinal em texto (não depende só da cor). */
export function Amount({ minor, type, refund = false, className = '' }: { minor: number; type?: TransactionType; refund?: boolean; className?: string }) {
  const text = formatMinor(minor);
  if (!type) return <span className={`num ${className}`}>{text}</span>;
  if (refund) {
    return (
      <span className={`num amount receita ${className}`}>
        <span aria-hidden="true">+ {text}</span><span className="sr-only">estorno de {text}</span>
      </span>
    );
  }
  return (
    <span className={`num amount ${type} ${className}`}>
      <span aria-hidden="true">{sign[type] && `${sign[type]} `}{text}</span>
      <span className="sr-only">{spoken[type]} {text}</span>
    </span>
  );
}

/** Resultado (pode ser negativo): sinal explícito. */
export function Signed({ minor }: { minor: number }) {
  const text = formatMinor(Math.abs(minor));
  const prefix = minor > 0 ? '+ ' : minor < 0 ? '− ' : '';
  return (
    <span className={`num ${minor < 0 ? 'amount-negative' : ''}`} style={{ color: minor < 0 ? 'var(--danger)' : undefined }}>
      <span aria-hidden="true">{prefix}{text}</span>
      <span className="sr-only">{minor < 0 ? `negativo, ${text}` : text}</span>
    </span>
  );
}
