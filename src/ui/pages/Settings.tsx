import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { accountBalances } from '../../domain/ledger';
import { parseSignedMoneyToMinor, signedMinorToInput } from '../../domain/money';
import type { AccountKind, CategoryKind, FinanceData } from '../../domain/types';
import { exportJson, parseBackup } from '../../data/backup';
import { checkKey, loadClaudeKey, saveClaudeKey } from '../../data/extractor';
import type { Finance } from '../../data/useFinance';
import type { Images } from '../../data/useImages';
import { clearMarketPrefs, loadMarketPrefs, saveMarketPrefs, type MarketPrefs } from '../../data/useMarket';
import { Signed } from '../components/Amount';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toast';

const kindLabel: Record<AccountKind, string> = {
  corrente: 'Conta corrente',
  poupanca: 'Poupança',
  carteira: 'Dinheiro vivo',
  outra: 'Outra',
};

function AccountsSection({ finance }: { finance: Finance }) {
  const { data } = finance;
  const toast = useToast();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccountKind>('corrente');
  const [opening, setOpening] = useState('');
  const [formError, setFormError] = useState<{ field: 'name' | 'opening'; msg: string } | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const balances = accountBalances(data.accounts, finance.transactions);
  const activeCount = data.accounts.filter((a) => !a.archivedAt).length;

  function add(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setFormError({ field: 'name', msg: 'Dê um nome à conta.' });
    if (data.accounts.some((a) => a.name.toLowerCase() === n.toLowerCase())) return setFormError({ field: 'name', msg: 'Já existe uma conta com esse nome.' });
    const v = parseSignedMoneyToMinor(opening);
    if (v === null) return setFormError({ field: 'opening', msg: 'Valor inválido. Ex.: 1.500,00 ou -200,00' });
    finance.addAccount(n, kind, v);
    setName(''); setOpening(''); setFormError(null);
    toast({ text: `Conta “${n}” criada.` });
  }

  return (
    <section className="card" aria-labelledby="st-acc">
      <header>
        <h2 id="st-acc">Contas</h2>
        <span className="small muted">Saldo inicial = quanto havia antes do primeiro lançamento</span>
      </header>

      <div className="rows">
        {data.accounts.map((a) => (
          <div key={`${a.id}|${a.name}|${a.openingBalanceMinor}`} className={`row-edit ${a.archivedAt ? 'archived' : ''}`}>
            <div className="wide">
              <label htmlFor={`acc-name-${a.id}`}>Nome{a.archivedAt ? ' (arquivada)' : ''}</label>
              <input id={`acc-name-${a.id}`} defaultValue={a.name} maxLength={40}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== a.name) { finance.updateAccount(a.id, { name: v }); toast({ text: 'Conta renomeada.' }); }
                  else e.target.value = a.name;
                }} />
            </div>
            <div>
              <label htmlFor={`acc-kind-${a.id}`}>Tipo</label>
              <select id={`acc-kind-${a.id}`} value={a.kind} onChange={(e) => finance.updateAccount(a.id, { kind: e.target.value as AccountKind })}>
                {Object.entries(kindLabel).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`acc-open-${a.id}`}>Saldo inicial (R$)</label>
              <input id={`acc-open-${a.id}`} inputMode="decimal" defaultValue={signedMinorToInput(a.openingBalanceMinor)}
                aria-invalid={rowErrors[a.id] ? true : undefined} aria-describedby={rowErrors[a.id] ? `acc-err-${a.id}` : `acc-bal-${a.id}`}
                onBlur={(e) => {
                  const v = parseSignedMoneyToMinor(e.target.value);
                  if (v === null) { setRowErrors((r) => ({ ...r, [a.id]: 'Valor inválido.' })); return; }
                  setRowErrors((r) => { const n = { ...r }; delete n[a.id]; return n; });
                  e.target.value = signedMinorToInput(v);
                  if (v !== a.openingBalanceMinor) { finance.updateAccount(a.id, { openingBalanceMinor: v }); toast({ text: 'Saldo inicial atualizado.' }); }
                }} />
              {rowErrors[a.id]
                ? <p className="field-error" id={`acc-err-${a.id}`}><span aria-hidden="true">⚠</span> {rowErrors[a.id]}</p>
                : <p className="small muted" id={`acc-bal-${a.id}`}>Saldo hoje: <Signed minor={balances.get(a.id) ?? 0} /></p>}
            </div>
            <div className="actions">
              {a.archivedAt ? (
                <button type="button" className="btn-secondary btn-sm" onClick={() => finance.updateAccount(a.id, { archivedAt: undefined })}>Reativar</button>
              ) : (
                <button type="button" className="btn-secondary btn-sm" disabled={activeCount <= 1}
                  title={activeCount <= 1 ? 'É preciso ter pelo menos uma conta ativa' : 'Some dos formulários; o histórico continua'}
                  onClick={() => {
                    finance.updateAccount(a.id, { archivedAt: new Date().toISOString() });
                    toast({ text: `“${a.name}” arquivada.`, actionLabel: 'Desfazer', onAction: () => finance.updateAccount(a.id, { archivedAt: undefined }) });
                  }}>Arquivar</button>
              )}
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={add} className="form-grid" style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }} noValidate>
        <div>
          <label htmlFor="acc-new-name">Nova conta</label>
          <input id="acc-new-name" value={name} maxLength={40} placeholder="Ex.: Nubank, Caixinha" onChange={(e) => setName(e.target.value)}
            aria-invalid={formError?.field === 'name' ? true : undefined} aria-describedby={formError?.field === 'name' ? 'acc-new-err' : undefined} />
          {formError?.field === 'name' && <p className="field-error" id="acc-new-err"><span aria-hidden="true">⚠</span> {formError.msg}</p>}
        </div>
        <div>
          <label htmlFor="acc-new-kind">Tipo</label>
          <select id="acc-new-kind" value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
            {Object.entries(kindLabel).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="acc-new-open">Saldo inicial (R$)</label>
          <input id="acc-new-open" inputMode="decimal" placeholder="0,00" value={opening} onChange={(e) => setOpening(e.target.value)}
            aria-invalid={formError?.field === 'opening' ? true : undefined} aria-describedby={formError?.field === 'opening' ? 'acc-new-open-err' : undefined} />
          {formError?.field === 'opening' && <p className="field-error" id="acc-new-open-err"><span aria-hidden="true">⚠</span> {formError.msg}</p>}
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button type="submit" className="btn-primary">Criar conta</button>
        </div>
      </form>
    </section>
  );
}

function QuotesSection() {
  const toast = useToast();
  const [prefs, setPrefs] = useState(loadMarketPrefs);
  const [token, setToken] = useState('');
  function save(next: MarketPrefs, msg: string) {
    if (!saveMarketPrefs(next)) { toast({ text: 'O navegador não deixou salvar esta preferência.' }); return; }
    setPrefs(next);
    toast({ text: msg });
  }
  return (
    <section className="card" aria-labelledby="st-quotes">
      <header><h2 id="st-quotes">Cotações</h2></header>
      <p className="muted" style={{ marginBottom: 12 }}>
        CDI e câmbio vêm do Banco Central, sem cadastro. Ações e FIIs vêm da brapi.dev, que pede uma chave gratuita
        (<a href="https://brapi.dev/dashboard" target="_blank" rel="noreferrer">criar a chave</a>).
        O app envia só o código do ativo, a moeda ou o período. A brapi fica sabendo quais ativos você consulta, mas não quantos tem.
      </p>
      <div className="check-row" style={{ marginBottom: 14 }}>
        <input type="checkbox" id="qt-auto" checked={prefs.auto}
          onChange={(e) => save({ ...prefs, auto: e.target.checked }, e.target.checked ? 'Atualização automática ligada.' : 'Atualização automática desligada.')} />
        <label htmlFor="qt-auto" style={{ margin: 0 }}>Atualizar sozinho ao abrir Investimentos</label>
      </div>
      <form className="form-grid" noValidate onSubmit={(e) => {
        e.preventDefault();
        const t = token.trim();
        if (!/^[\x21-\x7e]+$/.test(t)) { toast({ text: 'Cole a chave da brapi, sem espaços.' }); return; }
        save({ ...prefs, brapiToken: t }, 'Chave salva neste navegador.');
        setToken('');
      }}>
        <div>
          <label htmlFor="qt-token">Chave da brapi {prefs.brapiToken ? '(já há uma salva)' : '(nenhuma salva)'}</label>
          <input id="qt-token" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)}
            placeholder={prefs.brapiToken ? 'Cole outra para trocar' : 'Cole a chave aqui'} />
          <p className="small muted" style={{ marginTop: 4 }}>Fica só neste navegador e não vai na cópia exportada.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="submit" className="btn-primary">Salvar chave</button>
          {prefs.brapiToken && <button type="button" className="btn-secondary" onClick={() => save({ ...prefs, brapiToken: null }, 'Chave removida.')}>Remover chave</button>}
        </div>
      </form>
    </section>
  );
}

function ClaudeSection() {
  const toast = useToast();
  const [saved, setSaved] = useState(() => loadClaudeKey() !== null);
  const [key, setKey] = useState('');
  const [status, setStatus] = useState<{ busy?: boolean; error?: string }>({});

  async function save(e: FormEvent) {
    e.preventDefault();
    const k = key.trim();
    if (!/^sk-ant-[\x21-\x7e]+$/.test(k) || k.startsWith('sk-ant-admin')) {
      setStatus({ error: 'Cole uma chave de API comum, que começa com “sk-ant-”.' });
      return;
    }
    setStatus({ busy: true });
    const error = await checkKey(k);
    if (error) { setStatus({ error: `Não salvei a chave. ${error}` }); return; }
    if (!saveClaudeKey(k)) { setStatus({ error: 'O navegador não deixou salvar a chave.' }); return; }
    setStatus({});
    setSaved(true);
    setKey('');
    toast({ text: 'Chave conferida e salva neste navegador.' });
  }

  return (
    <section className="card" aria-labelledby="st-claude">
      <header><h2 id="st-claude">Leitura de imagens</h2></header>
      <p className="muted" style={{ marginBottom: 12 }}>
        O Claude lê seus prints e comprovantes com uma chave de API sua
        (<a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">criar a chave</a>).
        O uso é cobrado na sua conta da API, por leitura. Crie uma chave só para este app e defina um limite de gasto baixo no site.
        Nada é enviado até você tocar em “Ler com o Claude”.
      </p>
      <form className="form-grid" noValidate onSubmit={(e) => void save(e)}>
        <div>
          <label htmlFor="cl-key">Chave do Claude {saved ? '(já há uma salva)' : '(nenhuma salva)'}</label>
          <input id="cl-key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)}
            placeholder={saved ? 'Cole outra para trocar' : 'Cole a chave aqui'}
            aria-invalid={status.error ? true : undefined} aria-describedby={status.error ? 'cl-err' : 'cl-hint'} />
          {status.error
            ? <p className="field-error" id="cl-err" role="alert"><span aria-hidden="true">⚠</span> {status.error}</p>
            : <p className="small muted" id="cl-hint" style={{ marginTop: 4 }}>Fica só neste navegador e não vai na cópia exportada. Quem usar este navegador também consegue usá-la.</p>}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="submit" className="btn-primary" disabled={status.busy}>{status.busy ? 'Conferindo…' : 'Salvar chave'}</button>
          {saved && <button type="button" className="btn-secondary" onClick={() => {
            if (saveClaudeKey(null)) { setSaved(false); toast({ text: 'Chave removida.' }); } else toast({ text: 'O navegador não deixou remover a chave.' });
          }}>Remover chave</button>}
        </div>
      </form>
    </section>
  );
}

function DataSection({ finance, images, onReset }: { finance: Finance; images: Images; onReset: () => void }) {
  const { data } = finance;
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ data: FinanceData; exportedAt?: string; fileName: string } | null>(null);
  const [importError, setImportError] = useState('');

  function download() {
    const blob = new Blob([exportJson(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `controle-financeiro-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    setPending(null);
    setImportError('');
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { setImportError('Arquivo grande demais para ser uma cópia deste app.'); return; }
    const result = parseBackup(await file.text());
    if (!result.ok) { setImportError(result.error); return; }
    setPending({ data: result.data, exportedAt: result.exportedAt, fileName: file.name });
  }

  const count = (d: FinanceData) => `${d.transactions.length} lançamentos, ${d.accounts.length} contas, ${d.categories.length} categorias, ${d.recurrences.length} recorrências, ${d.cards.length} cartões, ${d.investments.length} investimentos`;

  return (
    <section className="card" aria-labelledby="st-data">
      <header><h2 id="st-data">Seus dados</h2></header>
      <p className="muted" style={{ marginBottom: 12 }}>
        Tudo fica salvo só neste navegador, neste aparelho. A internet é usada em dois casos: cotações, que não levam seus valores, e imagens que você mandar o Claude ler.
        As imagens não entram na cópia exportada.
        Limpar os dados do navegador apaga os lançamentos — exporte uma cópia de vez em quando.
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn-secondary" onClick={download}>Exportar cópia (JSON)</button>
        <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>Restaurar cópia…</button>
        <input ref={fileRef} className="file-input" type="file" accept="application/json,.json" onChange={pick} aria-label="Arquivo de cópia" />
        {finance.hasDemo ? (
          <ConfirmButton confirmLabel="Confirmar: remover exemplos" onConfirm={() => { finance.removeDemo(); toast({ text: 'Dados de exemplo removidos.' }); }}>
            Remover dados de exemplo
          </ConfirmButton>
        ) : (
          <button type="button" className="btn-secondary" onClick={() => { finance.loadDemo(); toast({ text: 'Dados de exemplo carregados.' }); }}
            disabled={data.transactions.length > 0} title={data.transactions.length > 0 ? 'Disponível só com o app vazio' : undefined}>
            Carregar dados de exemplo
          </button>
        )}
        <ConfirmButton confirmLabel="Confirmar: apagar tudo" onConfirm={() => { finance.resetAll(); clearMarketPrefs(); saveClaudeKey(null); void images.clear(); onReset(); toast({ text: 'Todos os dados foram apagados.' }); }}>
          Apagar todos os dados
        </ConfirmButton>
      </div>

      {importError && (
        <p className="banner error" role="alert" style={{ marginTop: 12 }}>
          <span><span aria-hidden="true">⚠ </span>Não restaurei nada. {importError}</span>
        </p>
      )}

      {pending && (
        <div className="preview" role="region" aria-label="Prévia da cópia">
          <p><strong>{pending.fileName}</strong>{pending.exportedAt && <> — exportada em {new Date(pending.exportedAt).toLocaleString('pt-BR')}</>}</p>
          <p className="small">Na cópia: {count(pending.data)}.</p>
          <p className="small">Agora no app: {count(data)}.</p>
          <p className="small" style={{ color: 'var(--danger)' }}>
            <span aria-hidden="true">⚠ </span>Restaurar <strong>substitui tudo</strong> que está no app pelos dados da cópia. Se quiser guardar o estado atual, exporte antes.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <ConfirmButton confirmLabel="Confirmar: substituir tudo" onConfirm={() => {
              finance.replaceAll(pending.data);
              setPending(null);
              toast({ text: 'Cópia restaurada.' });
            }}>Substituir pelos dados da cópia</ConfirmButton>
            <button type="button" className="btn-secondary" onClick={() => setPending(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}

function CategoriesSection({ finance }: { finance: Finance }) {
  const { data } = finance;
  const toast = useToast();
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<CategoryKind>('despesa');
  const [error, setError] = useState('');

  function addCategory(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return setError('Dê um nome à categoria.');
    if (data.categories.some((c) => c.kind === newKind && c.name.toLowerCase() === name.toLowerCase())) {
      return setError('Já existe uma categoria com esse nome.');
    }
    finance.addCategory(name, newKind);
    setNewName('');
    setError('');
    toast({ text: `Categoria “${name}” criada.` });
  }

  const usage = (id: string) => data.transactions.filter((t) => t.categoryId === id).length;

  return (
    <section className="card" aria-labelledby="st-cat">
      <header><h2 id="st-cat">Categorias</h2></header>
      <form onSubmit={addCategory} className="form-grid" style={{ marginBottom: 16 }} noValidate>
        <div>
          <label htmlFor="cat-name">Nova categoria</label>
          <input id="cat-name" value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)}
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'cat-err' : undefined} />
          {error && <p className="field-error" id="cat-err"><span aria-hidden="true">⚠</span> {error}</p>}
        </div>
        <div>
          <label htmlFor="cat-kind">Tipo</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <select id="cat-kind" value={newKind} onChange={(e) => setNewKind(e.target.value as CategoryKind)}>
              <option value="despesa">Saída</option>
              <option value="receita">Entrada</option>
            </select>
            <button type="submit" className="btn-primary">Criar</button>
          </div>
        </div>
      </form>

      <div className="grid two">
        {(['despesa', 'receita'] as const).map((kind) => (
          <div key={kind}>
            <h3 style={{ marginBottom: 6 }}>{kind === 'despesa' ? 'Saídas' : 'Entradas'}</h3>
            {data.categories.filter((c) => c.kind === kind).map((c) => (
              <div className="cat-row" key={`${c.id}|${c.name}`}>
                <label className="sr-only" htmlFor={`cat-${c.id}`}>Nome da categoria</label>
                <input id={`cat-${c.id}`} defaultValue={c.name} maxLength={40}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== c.name) { finance.renameCategory(c.id, v); toast({ text: 'Categoria renomeada.' }); }
                    else e.target.value = c.name;
                  }} />
                <span className="small muted num" style={{ minWidth: 70, textAlign: 'right' }}>{usage(c.id)} uso{usage(c.id) === 1 ? '' : 's'}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export function Settings({ finance, images }: { finance: Finance; images: Images }) {
  const [resets, setResets] = useState(0);
  return (
    <>
      <div className="page-header"><h1>Configurações</h1></div>
      <AccountsSection finance={finance} />
      <CategoriesSection finance={finance} />
      <QuotesSection key={`q${resets}`} />
      <ClaudeSection key={`c${resets}`} />
      <DataSection finance={finance} images={images} onReset={() => setResets((n) => n + 1)} />
    </>
  );
}
