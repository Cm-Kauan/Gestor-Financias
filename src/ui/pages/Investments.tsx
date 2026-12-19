import { useMemo, useState, type FormEvent } from 'react';
import { formatDate, todayIso } from '../../domain/dates';
import { isUnitKind, kindLabel, moveTypesFor, portfolio, quoteKey, sortMoves, type Position } from '../../domain/investments';
import { bpsToInput, formatMicro, microToInput, minorToInput, mulDiv, parseMicro, parseMoneyToMinor, parsePercentToBps } from '../../domain/money';
import type { InvestmentAsset, InvestmentKind, InvestmentMove, MoveType, QuoteSource } from '../../domain/types';
import { FOREIGN_CURRENCIES, validateAsset, validateMove } from '../../domain/validation';
import type { AssetInput, Finance, MoveInput } from '../../data/useFinance';
import { useAutoRefresh, useMarket } from '../../data/useMarket';
import { Amount, Signed } from '../components/Amount';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toast';

const currencyName: Record<string, string> = {
  USD: 'Dólar americano', EUR: 'Euro', GBP: 'Libra esterlina', CAD: 'Dólar canadense', AUD: 'Dólar australiano', CHF: 'Franco suíço',
};
const sourceLabel: Record<QuoteSource | 'informado', string> = {
  brapi: 'brapi.dev', bcb: 'Banco Central', manual: 'informado por você', demo: 'preço de exemplo, fictício', informado: 'informado por você',
};
const formatAsOf = (s: string) =>
  s.length > 10 ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : formatDate(s);

function moveLabel(type: MoveType, kind: InvestmentKind): string {
  const unit = isUnitKind(kind);
  switch (type) {
    case 'compra': return unit ? 'Compra' : 'Aplicação';
    case 'venda': return unit ? 'Venda' : 'Resgate';
    case 'provento': return 'Provento (dividendo, JCP, rendimento)';
    case 'quantidade': return 'Desdobramento, grupamento ou bonificação';
    case 'saldo': return 'Informar saldo atual';
  }
}

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? <p className="field-error" id={id}><span aria-hidden="true">⚠</span> {text}</p> : null;
}

function AssetForm({ finance, editing, onDone }: { finance: Finance; editing?: InvestmentAsset; onDone: (newId?: string) => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<InvestmentKind>(editing?.kind ?? 'acao');
  const [name, setName] = useState(editing?.name ?? '');
  const [ticker, setTicker] = useState(editing?.ticker ?? '');
  const [cdi, setCdi] = useState(bpsToInput(editing?.cdiBps ?? 10_000));
  const [errors, setErrors] = useState<ReturnType<typeof validateAsset>>({});
  const b3 = kind === 'acao' || kind === 'fii';

  function submit(e: FormEvent) {
    e.preventDefault();
    const code = kind === 'moeda' ? ticker || 'USD' : b3 ? ticker.trim().toUpperCase() : undefined;
    const input: AssetInput = {
      kind,
      name: name.trim() || (kind === 'moeda' ? currencyName[code!] ?? '' : code ?? ''),
      ticker: code,
      cdiBps: kind === 'cdi' ? parsePercentToBps(cdi) ?? -1 : undefined,
    };
    const errs = validateAsset(input, finance.data, editing?.id);
    setErrors(errs);
    // Sem código nem nome, o erro que importa é o do código.
    const first = errs.ticker ? 'ticker' : Object.keys(errs)[0];
    if (first) { document.getElementById(`as-${first}`)?.focus(); return; }
    if (editing) {
      finance.updateAsset(editing.id, input);
      toast({ text: 'Investimento atualizado.' });
      onDone();
    } else onDone(finance.addAsset(input));
  }

  const fp = (k: keyof typeof errors) => ({ id: `as-${k}`, 'aria-invalid': errors[k] ? true : undefined, 'aria-describedby': errors[k] ? `as-${k}-err` : undefined });

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="as-title">
      <header><h2 id="as-title">{editing ? `Editar ${editing.name}` : 'Novo investimento'}</h2></header>
      <div className="form-grid">
        {!editing && (
          <div>
            <label htmlFor="as-kind">Tipo</label>
            <select id="as-kind" value={kind} onChange={(e) => { setKind(e.target.value as InvestmentKind); setTicker(''); setErrors({}); }} autoFocus>
              {Object.entries(kindLabel).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        )}
        {b3 && (
          <div>
            <label htmlFor="as-ticker">Código na B3</label>
            <input {...fp('ticker')} value={ticker} maxLength={6} autoComplete="off" autoCapitalize="characters" spellCheck={false}
              placeholder={kind === 'fii' ? 'Ex.: MXRF11' : 'Ex.: PETR4'} onChange={(e) => setTicker(e.target.value.toUpperCase())} />
            <FieldError id="as-ticker-err" text={errors.ticker} />
          </div>
        )}
        {kind === 'moeda' && (
          <div>
            <label htmlFor="as-ticker">Moeda</label>
            <select {...fp('ticker')} value={ticker || 'USD'} disabled={!!editing} onChange={(e) => setTicker(e.target.value)}>
              {FOREIGN_CURRENCIES.map((c) => <option key={c} value={c}>{currencyName[c]} ({c})</option>)}
            </select>
            <FieldError id="as-ticker-err" text={errors.ticker} />
          </div>
        )}
        {kind === 'cdi' && (
          <div>
            <label htmlFor="as-cdi">Rende quantos % do CDI</label>
            <input {...fp('cdi')} inputMode="decimal" value={cdi} onChange={(e) => setCdi(e.target.value)} />
            <FieldError id="as-cdi-err" text={errors.cdi} />
          </div>
        )}
        <div>
          <label htmlFor="as-name">Nome{b3 || kind === 'moeda' ? ' (opcional)' : ''}</label>
          <input {...fp('name')} value={name} maxLength={60} placeholder={kind === 'cdi' ? 'Ex.: CDB do banco X' : ''} onChange={(e) => setName(e.target.value)} />
          <FieldError id="as-name-err" text={errors.ticker ? undefined : errors.name} />
        </div>
        <div className="form-actions full">
          <button type="button" className="btn-secondary" onClick={() => onDone()}>Cancelar</button>
          <button type="submit" className="btn-primary">{editing ? 'Salvar' : 'Continuar para o aporte'}</button>
        </div>
      </div>
    </form>
  );
}

function MoveForm({ finance, asset, editing, onDone }: { finance: Finance; asset: InvestmentAsset; editing?: InvestmentMove; onDone: () => void }) {
  const { data } = finance;
  const toast = useToast();
  const today = todayIso();
  const unit = isUnitKind(asset.kind);
  const [type, setType] = useState<MoveType>(editing?.type ?? 'compra');
  const [date, setDate] = useState(editing?.date ?? today);
  const [qty, setQty] = useState(editing?.quantityMicro ? microToInput(editing.quantityMicro) : '');
  const [amount, setAmount] = useState(editing?.amountMinor ? minorToInput(editing.amountMinor) : '');
  const [account, setAccount] = useState(editing ? editing.accountId ?? 'none' : '');
  const [closes, setCloses] = useState(editing?.closes ?? false);
  const [errors, setErrors] = useState<ReturnType<typeof validateMove>>({});

  const asksQty = unit && type !== 'provento';
  const asksAmount = type !== 'quantidade';
  const asksAccount = type !== 'quantidade' && type !== 'saldo';
  const q = parseMicro(qty);
  const v = parseMoneyToMinor(amount);

  function submit(e: FormEvent) {
    e.preventDefault();
    const input: MoveInput = {
      assetId: asset.id, type, date,
      quantityMicro: asksQty ? q ?? 0 : undefined,
      amountMinor: asksAmount ? v ?? 0 : undefined,
      closes: !unit && type === 'venda' && closes ? true : undefined,
      accountId: asksAccount && account !== 'none' ? account : undefined,
    };
    const errs = validateMove(input, asset, data, today, editing?.id);
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) { document.getElementById(`mv-${first}`)?.focus(); return; }
    finance.saveMove(input, editing);
    toast({ text: editing ? 'Movimentação atualizada.' : 'Movimentação registrada.' });
    onDone();
  }

  const fp = (k: keyof typeof errors) => ({ id: `mv-${k}`, 'aria-invalid': errors[k] ? true : undefined, 'aria-describedby': errors[k] ? `mv-${k}-err` : undefined });

  return (
    <form className="card attention" onSubmit={submit} noValidate aria-labelledby="mv-title">
      <header><h2 id="mv-title">{editing ? 'Editar movimentação' : 'Nova movimentação'}: {asset.name}</h2></header>
      <div className="form-grid">
        <div>
          <label htmlFor="mv-type">O que aconteceu</label>
          <select id="mv-type" value={type} onChange={(e) => { setType(e.target.value as MoveType); setErrors({}); }} autoFocus>
            {moveTypesFor(asset.kind).map((t) => <option key={t} value={t}>{moveLabel(t, asset.kind)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="mv-date">Data</label>
          <input type="date" {...fp('date')} value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          <FieldError id="mv-date-err" text={errors.date} />
        </div>
        {asksQty && (
          <div>
            <label htmlFor="mv-quantity">{type === 'quantidade' ? 'Nova quantidade total' : asset.kind === 'moeda' ? `Quantidade em ${asset.ticker}` : 'Quantidade'}</label>
            <input {...fp('quantity')} inputMode="decimal" autoComplete="off" value={qty} onChange={(e) => setQty(e.target.value)} />
            <FieldError id="mv-quantity-err" text={errors.quantity} />
          </div>
        )}
        {asksAmount && (
          <div>
            <label htmlFor="mv-amount">
              {type === 'compra' ? 'Valor total pago, com taxas (R$)' : type === 'venda' ? 'Valor total recebido (R$)' : type === 'saldo' ? 'Saldo no fim desse dia (R$)' : 'Valor recebido (R$)'}
            </label>
            <input {...fp('amount')} inputMode="decimal" autoComplete="off" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <FieldError id="mv-amount-err" text={errors.amount} />
            {asksQty && q && v && <p className="small muted" style={{ marginTop: 4 }}>≈ R$ {formatMicro(mulDiv(v, 10_000_000_000, q), 2)} por unidade</p>}
          </div>
        )}
        {asksAccount && (
          <div className="full">
            <label htmlFor="mv-account">{type === 'compra' ? 'Saiu de qual conta' : 'Entrou em qual conta'}</label>
            <select {...fp('account')} value={account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">Escolha…</option>
              {data.accounts.filter((a) => !a.archivedAt || a.id === editing?.accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              <option value="none">Nenhuma: não mexer nos saldos</option>
            </select>
            <FieldError id="mv-account-err" text={errors.account} />
            <p className="small muted" style={{ marginTop: 4 }}>
              {type === 'provento'
                ? 'Com uma conta escolhida, o provento aparece como entrada no mês.'
                : 'Aportes e resgates mudam o saldo da conta, mas não contam como gasto nem como entrada. Para algo que você já tinha antes de usar o app, escolha “Nenhuma”.'}
            </p>
          </div>
        )}
        {!unit && type === 'venda' && (
          <div className="full check-row">
            <input type="checkbox" id="mv-closes" checked={closes} onChange={(e) => setCloses(e.target.checked)} />
            <label htmlFor="mv-closes" style={{ margin: 0 }}>Foi o resgate total (encerra este investimento)</label>
          </div>
        )}
        <div className="form-actions full">
          <button type="button" className="btn-secondary" onClick={onDone}>Cancelar</button>
          <button type="submit" className="btn-primary">{editing ? 'Salvar alterações' : 'Registrar'}</button>
        </div>
      </div>
    </form>
  );
}

function PriceForm({ finance, asset, onDone }: { finance: Finance; asset: InvestmentAsset; onDone: () => void }) {
  const today = todayIso();
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const toast = useToast();
  function submit(e: FormEvent) {
    e.preventDefault();
    const p = parseMicro(price, true);
    if (p === null) { setError('Informe um preço maior que zero.'); document.getElementById('pr-price')?.focus(); return; }
    finance.mergeMarket({ [quoteKey(asset)!]: { priceMicro: p, asOf: today, fetchedAt: new Date().toISOString(), source: 'manual' } });
    toast({ text: `Preço de ${asset.name} informado.` });
    onDone();
  }
  return (
    <form className="card attention" onSubmit={submit} noValidate aria-labelledby="pr-title">
      <header><h2 id="pr-title">Informar preço de {asset.name}</h2></header>
      <div className="form-grid">
        <div>
          <label htmlFor="pr-price">Preço de hoje por unidade (R$)</label>
          <input id="pr-price" inputMode="decimal" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)} autoFocus
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'pr-err' : undefined} />
          <FieldError id="pr-err" text={error} />
          <p className="small muted" style={{ marginTop: 4 }}>Vale até a próxima atualização automática.</p>
        </div>
        <div className="form-actions full">
          <button type="button" className="btn-secondary" onClick={onDone}>Cancelar</button>
          <button type="submit" className="btn-primary">Salvar preço</button>
        </div>
      </div>
    </form>
  );
}

type Mode =
  | { kind: 'none' }
  | { kind: 'newAsset' }
  | { kind: 'editAsset'; asset: InvestmentAsset }
  | { kind: 'move'; assetId: string; editing?: InvestmentMove }
  | { kind: 'price'; asset: InvestmentAsset };

function PositionCard({ finance, p, setMode }: { finance: Finance; p: Position; setMode: (m: Mode) => void }) {
  const { data } = finance;
  const toast = useToast();
  const a = p.asset;
  const unit = isUnitKind(a.kind);
  const key = quoteKey(a);
  const quote = key ? data.market.quotes[key] : undefined;
  const moves = sortMoves(data.investmentMoves.filter((m) => m.assetId === a.id)).reverse();
  const result = p.valueMinor === null ? null : p.valueMinor - p.costMinor;
  const accName = (id?: string) => data.accounts.find((x) => x.id === id)?.name;

  return (
    <section className="card" aria-labelledby={`inv-${a.id}`}>
      <header>
        <div>
          <h3 id={`inv-${a.id}`}>{a.name}</h3>
          <p className="small muted">
            {a.ticker && a.ticker !== a.name ? `${a.ticker} · ` : ''}{a.kind === 'cdi' ? `${bpsToInput(a.cdiBps ?? 0)}% do CDI` : kindLabel[a.kind]}
            {a.source === 'demo' && <> <span className="pill demo">Exemplo</span></>}
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <strong>{p.valueMinor === null ? <span className="muted">Sem cotação</span> : <Amount minor={p.valueMinor} />}</strong>
          {p.open && result !== null && <div className="small"><Signed minor={result} /></div>}
        </div>
      </header>
      <dl className="kv compact">
        {unit && p.open && <><dt>Quantidade</dt><dd className="num">{formatMicro(p.quantityMicro)}{quote && ` × R$ ${formatMicro(quote.priceMicro, 2)}`}</dd></>}
        {p.open && <><dt>Aplicado (custo médio)</dt><dd><Amount minor={p.costMinor} /></dd></>}
        {p.realizedMinor !== 0 && <><dt>Resultado do que já saiu</dt><dd><Signed minor={p.realizedMinor} /></dd></>}
        {p.incomeMinor > 0 && <><dt>Proventos recebidos</dt><dd><Amount minor={p.incomeMinor} /></dd></>}
      </dl>
      {p.open && (
        <p className="small muted" style={{ marginTop: 8 }}>
          {p.asOf && p.valueSource
            ? <>{a.kind === 'cdi' && p.valueSource === 'bcb' ? 'Estimativa com o CDI até ' : 'Valor de '}{formatAsOf(p.asOf)} · {sourceLabel[p.valueSource]}</>
            : 'Ainda sem cotação: no total, conta pelo valor aplicado.'}
          {p.stale && <span style={{ color: 'var(--warning)' }}> · <span aria-hidden="true">⚠ </span>desatualizado</span>}
        </p>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
        <button type="button" className="btn-primary btn-sm" onClick={() => setMode({ kind: 'move', assetId: a.id })} aria-label={`Movimentar ${a.name}`}>Movimentar</button>
        {unit && p.open && <button type="button" className="btn-secondary btn-sm" onClick={() => setMode({ kind: 'price', asset: a })} aria-label={`Informar preço de ${a.name}`}>Informar preço</button>}
        <button type="button" className="btn-secondary btn-sm" onClick={() => setMode({ kind: 'editAsset', asset: a })} aria-label={`Editar ${a.name}`}>Editar</button>
        <ConfirmButton small confirmLabel="Confirmar: excluir com histórico" onConfirm={() => {
          const undo = finance.removeAsset(a.id);
          toast({ text: `“${a.name}” e suas movimentações foram excluídos.`, actionLabel: 'Desfazer', onAction: undo });
        }}>Excluir</ConfirmButton>
      </div>
      <details style={{ marginTop: 12 }}>
        <summary className="small">Histórico ({moves.length})</summary>
        {moves.length === 0 ? <p className="small muted" style={{ marginTop: 8 }}>Nenhuma movimentação ainda.</p> : (
          <ul className="tx-list" style={{ marginTop: 8 }}>
            {moves.map((m) => (
              <li key={m.id} className="tx-item">
                <div>
                  <div className="desc">{moveLabel(m.type, a.kind)}{m.closes && ' total'}</div>
                  <div className="meta">
                    <span>{formatDate(m.date)}</span>
                    {m.quantityMicro !== undefined && <span>· {formatMicro(m.quantityMicro)} un.</span>}
                    {m.accountId && <span>· {accName(m.accountId)}</span>}
                  </div>
                </div>
                <div className="side">
                  {m.amountMinor !== undefined && <Amount minor={m.amountMinor} />}
                  <div className="actions">
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setMode({ kind: 'move', assetId: a.id, editing: m })}
                      aria-label={`Editar ${moveLabel(m.type, a.kind)} de ${formatDate(m.date)}`}>Editar</button>
                    <button type="button" className="btn-ghost btn-sm" style={{ color: 'var(--danger)' }}
                      aria-label={`Excluir ${moveLabel(m.type, a.kind)} de ${formatDate(m.date)}`}
                      onClick={() => {
                        const undo = finance.removeMove(m);
                        if (undo) toast({ text: 'Movimentação excluída.', actionLabel: 'Desfazer', onAction: undo });
                        else toast({ text: 'Não excluí: sem ela, uma venda posterior ficaria sem quantidade. Exclua a venda primeiro.' });
                      }}>Excluir</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}

export function Investments({ finance }: { finance: Finance }) {
  const { data } = finance;
  const today = todayIso();
  const market = useMarket(finance);
  const [mode, setModeRaw] = useState<Mode>({ kind: 'none' });
  const setMode = (m: Mode) => { setModeRaw(m); if (m.kind !== 'none') window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const close = () => setMode({ kind: 'none' });

  const signature = `${data.investments.map((a) => `${a.id}:${a.ticker ?? ''}`).join()}|${data.investmentMoves.map((m) => m.id + m.date).join()}`;
  useAutoRefresh(market.refresh, signature, market.loading);

  const pf = useMemo(() => portfolio(data, today), [data, today]);
  const open = pf.positions.filter((p) => p.open).sort((a, b) => (b.valueMinor ?? b.costMinor) - (a.valueMinor ?? a.costMinor));
  const closed = pf.positions.filter((p) => !p.open);
  const received = pf.positions.reduce((s, p) => s + p.realizedMinor + p.incomeMinor, 0);
  const currencies = [...new Set(['USD', 'EUR', ...data.investments.filter((a) => a.kind === 'moeda').map((a) => a.ticker!)])];
  const moving = mode.kind === 'move' ? data.investments.find((a) => a.id === mode.assetId) : undefined;

  return (
    <>
      <div className="page-header">
        <h1>Investimentos</h1>
        {mode.kind === 'none' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={() => setMode({ kind: 'newAsset' })}>+ Novo investimento</button>
            <button type="button" className="btn-secondary" disabled={market.loading} onClick={() => void market.refresh(true)}>
              {market.loading ? 'Atualizando…' : 'Atualizar cotações'}
            </button>
          </div>
        )}
      </div>

      {mode.kind === 'newAsset' && <AssetForm finance={finance} onDone={(id) => (id ? setMode({ kind: 'move', assetId: id }) : close())} />}
      {mode.kind === 'editAsset' && <AssetForm key={mode.asset.id} finance={finance} editing={mode.asset} onDone={close} />}
      {mode.kind === 'move' && moving && <MoveForm key={mode.editing?.id ?? moving.id} finance={finance} asset={moving} editing={mode.editing} onDone={close} />}
      {mode.kind === 'price' && <PriceForm key={mode.asset.id} finance={finance} asset={mode.asset} onDone={close} />}

      {market.errors.length > 0 && (
        <div className="banner warning" role="alert">
          <div>
            <strong><span aria-hidden="true">⚠ </span>Nem tudo foi atualizado.</strong> Os valores anteriores continuam, com a data deles.
            <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>{market.errors.map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
        </div>
      )}

      <section className="tiles" aria-label="Resumo dos investimentos">
        <div className="tile">
          <p className="label">Valor atual</p>
          <p className="value"><Amount minor={pf.totalMinor} /></p>
          <p className="hint">{pf.mixedDates ? 'Aproximado: soma valores de datas diferentes' : 'Estimativa, antes de impostos'}</p>
        </div>
        <div className="tile">
          <p className="label">Aplicado</p>
          <p className="value"><Amount minor={pf.costMinor} /></p>
          <p className="hint">Custo do que você ainda tem</p>
        </div>
        <div className="tile">
          <p className="label">Resultado em aberto</p>
          <p className="value"><Signed minor={pf.totalMinor - pf.costMinor} /></p>
          <p className="hint">{pf.unpriced > 0 ? `${pf.unpriced} sem cotação, pelo valor aplicado` : 'Valor atual menos aplicado'}</p>
        </div>
        <div className="tile">
          <p className="label">Já realizado</p>
          <p className="value"><Signed minor={received} /></p>
          <p className="hint">Vendas, resgates e proventos</p>
        </div>
      </section>

      {open.length === 0 ? (
        <section className="card empty">
          <strong>Nenhum investimento em aberto.</strong>
          <span>Cadastre ações, FIIs, renda fixa no CDI ou moeda estrangeira e registre os aportes.</span>
        </section>
      ) : (
        <div className="grid two">{open.map((p) => <PositionCard key={p.asset.id} finance={finance} p={p} setMode={setMode} />)}</div>
      )}

      {closed.length > 0 && (
        <section aria-labelledby="inv-closed">
          <h2 id="inv-closed" style={{ marginBottom: 12 }}>Encerrados ou sem aporte</h2>
          <div className="grid two">{closed.map((p) => <PositionCard key={p.asset.id} finance={finance} p={p} setMode={setMode} />)}</div>
        </section>
      )}

      <section className="card" aria-labelledby="inv-fx">
        <header><h2 id="inv-fx">Câmbio</h2><span className="small muted">PTAX de venda, Banco Central</span></header>
        <table className="table">
          <thead><tr><th scope="col">Moeda</th><th scope="col">Data</th><th scope="col" className="num">Em reais</th></tr></thead>
          <tbody>
            {currencies.map((c) => {
              const q = data.market.quotes[`FX:${c}`];
              return (
                <tr key={c}>
                  <td>{currencyName[c] ?? c}</td>
                  <td>{q ? <>{formatAsOf(q.asOf)}{q.source !== 'bcb' && <span className="small muted"> ({sourceLabel[q.source]})</span>}</> : 'sem cotação'}</td>
                  <td className="num">{q ? `R$ ${formatMicro(q.priceMicro, 2)}` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <p className="small muted">
        Valores para acompanhamento, não são saldo garantido: ações e FIIs têm atraso, e a renda fixa é calculada pelo CDI sem descontar imposto.
        Ao atualizar, o app envia só o código do ativo, a moeda ou o período; nunca quantidades ou valores.
      </p>
    </>
  );
}
