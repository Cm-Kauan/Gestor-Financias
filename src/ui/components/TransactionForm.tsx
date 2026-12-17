import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { todayIso } from '../../domain/dates';
import { minorToInput, parseMoneyToMinor } from '../../domain/money';
import type { FinanceData, Transaction, TransactionType } from '../../domain/types';
import { validateTransaction } from '../../domain/validation';
import type { TxDraft } from '../../data/useFinance';
import { typeLabel } from './TypePill';

type Errors = ReturnType<typeof validateTransaction>;

export function TransactionForm({
  data,
  editing,
  onSubmit,
  onCancel,
}: {
  data: FinanceData;
  editing?: Transaction;
  onSubmit: (draft: TxDraft) => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const accounts = data.accounts.filter((a) => !a.archivedAt);
  const [type, setType] = useState<TransactionType>(editing?.type ?? 'despesa');
  const [amount, setAmount] = useState(editing ? minorToInput(editing.amountMinor) : '');
  const [date, setDate] = useState(editing?.occurredAt ?? todayIso());
  const [description, setDescription] = useState(editing?.description ?? '');
  const [accountId, setAccountId] = useState(editing?.accountId ?? accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(editing?.toAccountId ?? '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => { amountRef.current?.focus(); }, []);

  const categories = data.categories.filter((c) => !c.archivedAt && c.kind === type);
  // Ao trocar o tipo, a categoria escolhida pode deixar de valer.
  useEffect(() => {
    if (categoryId && !categories.some((c) => c.id === categoryId)) setCategoryId('');
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseMoneyToMinor(amount);
    const draft: TxDraft = {
      type,
      amountMinor: parsed ?? 0,
      occurredAt: date,
      description,
      accountId,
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
    onSubmit(draft);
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

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby={`${uid}-title`}>
      <header>
        <h2 id={`${uid}-title`}>{editing ? 'Editar lançamento' : 'Novo lançamento'}</h2>
      </header>
      <div className="form-grid">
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

        <div>
          <label htmlFor={`${uid}-amount`}>Valor (R$)</label>
          <input ref={amountRef} {...fieldProps('amount')} inputMode="decimal" autoComplete="off" placeholder="0,00"
            value={amount} onChange={(e) => setAmount(e.target.value)} />
          {err('amount')}
        </div>

        <div>
          <label htmlFor={`${uid}-date`}>Data</label>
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
          <label htmlFor={`${uid}-account`}>{type === 'receita' ? 'Entrou na conta' : type === 'transferencia' ? 'Saiu da conta' : 'Pago com a conta'}</label>
          <select {...fieldProps('account')} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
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
            <p className="small muted" style={{ marginTop: 4 }}>Transferências entre suas contas não contam como entrada nem saída.</p>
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

        <div className="form-actions full">
          <button type="button" className="btn-secondary" onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn-primary">{editing ? 'Salvar alterações' : 'Adicionar'}</button>
        </div>
      </div>
    </form>
  );
}
