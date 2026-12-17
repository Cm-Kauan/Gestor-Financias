import { useState, type FormEvent } from 'react';
import type { CategoryKind } from '../../domain/types';
import { exportJson } from '../../data/storage';
import type { Finance } from '../../data/useFinance';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toast';

export function Settings({ finance }: { finance: Finance }) {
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

  function download() {
    const blob = new Blob([exportJson(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `controle-financeiro-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const usage = (id: string) => data.transactions.filter((t) => t.categoryId === id).length;

  return (
    <>
      <div className="page-header"><h1>Configurações</h1></div>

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
                <div className="cat-row" key={c.id}>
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

      <section className="card" aria-labelledby="st-data">
        <header><h2 id="st-data">Seus dados</h2></header>
        <p className="muted" style={{ marginBottom: 12 }}>
          Tudo fica salvo só neste navegador, neste aparelho. Nada é enviado para servidores.
          Limpar os dados do navegador apaga os lançamentos — exporte uma cópia de vez em quando.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" onClick={download}>Exportar cópia (JSON)</button>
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
          <ConfirmButton confirmLabel="Confirmar: apagar tudo" onConfirm={() => { finance.resetAll(); toast({ text: 'Todos os dados foram apagados.' }); }}>
            Apagar todos os dados
          </ConfirmButton>
        </div>
      </section>
    </>
  );
}
