import { useEffect, useRef, useState } from 'react';
import { formatDate, todayIso } from '../../domain/dates';
import { doubts, draftFrom, findDuplicate, imageRef, itemStatus, KEEP_DAYS, type ImageImport, type Suggestion, type SuggestionKind } from '../../domain/imports';
import { formatMinor } from '../../domain/money';
import { loadClaudeKey } from '../../data/extractor';
import { loadFile } from '../../data/images';
import type { Finance } from '../../data/useFinance';
import type { Images as ImagesState } from '../../data/useImages';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toast';
import { DEFAULT_IOF_BPS, TransactionForm } from '../components/TransactionForm';

const kindLabel: Record<SuggestionKind, [string, string]> = {
  despesa: ['Saída', 'despesa'], receita: ['Entrada', 'receita'], transferencia: ['Transferência', 'transferencia'],
  estorno: ['Estorno', 'receita'], pagamento_fatura: ['Pagamento de fatura', 'transferencia'],
};
const dayOf = (iso: string) => formatDate(todayIso(new Date(iso)));

function ImageCard({ img, finance, images, hasKey }: { img: ImageImport; finance: Finance; images: ImagesState; hasKey: boolean }) {
  const { data } = finance;
  const toast = useToast();
  const [file, setFile] = useState<Blob | null>(null);
  const [url, setUrl] = useState('');
  const [missing, setMissing] = useState(false);
  const [open, setOpen] = useState<Suggestion | 'manual' | null>(null);

  useEffect(() => {
    let alive = true, made = '';
    loadFile(img.id).then((f) => {
      if (!alive) return;
      if (!f) { setMissing(true); return; }
      made = URL.createObjectURL(f);
      setFile(f); setUrl(made);
    }, () => { if (alive) setMissing(true); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [img.id]);

  const busy = images.busy.includes(img.id);
  const items = img.reading?.items ?? [];
  const states = items.map((s) => itemStatus(img.id, s, data.transactions));
  const pending = states.filter((s) => s === 'pendente').length;
  const saved = data.transactions.some((t) => t.imageRef?.startsWith(`${img.id}/`));
  const error = images.readErrors[img.id];

  /** Chamado depois de resolver um item: se era o último, o prazo recomeça. */
  const afterResolve = (key: string) => {
    if (!items.some((s, i) => s.key !== key && states[i] === 'pendente')) void images.restartClock(img.id);
  };
  function discard(s: Suggestion) {
    void images.setDiscarded(img.id, s.key, true).then(() => afterResolve(s.key));
    toast({ text: 'Sugestão descartada.', actionLabel: 'Desfazer', onAction: () => void images.setDiscarded(img.id, s.key, false) });
  }
  const current = open === 'manual' ? null : open;
  const dup = current ? findDuplicate(current, img.id, data.transactions) : undefined;

  return (
    <section className="card image-card" aria-label={`Imagem ${img.name}`}>
      <div className="image-side">
        {url ? <a href={url} target="_blank" rel="noreferrer" aria-label="Abrir a imagem inteira"><img src={url} alt={img.reading?.summary || `Imagem enviada: ${img.name}`} /></a>
          : <p className="small muted">{missing ? 'A imagem não está mais guardada.' : 'Abrindo…'}</p>}
        <p className="small muted">Enviada em {dayOf(img.createdAt)}. Some depois de {dayOf(img.keepUntil)}.</p>
      </div>

      <div className="image-main">
        {img.reading ? (
          <>
            <p><strong>{img.reading.summary || 'Imagem lida.'}</strong></p>
            <p className="small muted" role="status">
              {items.length === 0 ? 'Nenhum lançamento encontrado.' : pending > 0 ? `${pending} de ${items.length} para revisar. Nada é lançado sem você confirmar.` : 'Tudo revisado.'}
              {img.reading.costUsd !== undefined && ` Custo aproximado da leitura: US$ ${img.reading.costUsd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}.`}
            </p>
          </>
        ) : (
          <p className="muted" role="status">{busy ? 'Lendo a imagem… pode levar até um minuto.' : 'Ainda não lida.'}</p>
        )}
        {error && <p className="banner error" role="alert">{error}</p>}

        {items.length > 0 && (
          <ul className="tx-list">
            {items.map((s, i) => {
              const d = findDuplicate(s, img.id, data.transactions);
              const check = doubts(s);
              const label = s.description || 'Sem descrição';
              return (
                <li key={s.key} className="tx-item">
                  <div>
                    <div className="desc">{label}</div>
                    <div className="meta">
                      <span className={`pill ${kindLabel[s.kind][1]}`}>{kindLabel[s.kind][0]}</span>
                      <span>{s.date ? formatDate(s.date) : 'sem data'}</span>
                      {s.installments > 1 && <span className="pill">{s.installments}×</span>}
                      {s.installmentLine && <span className="pill">Parcela {s.installmentLine}</span>}
                      {states[i] === 'lancado' && <span className="pill receita">✓ Lançado</span>}
                      {states[i] === 'descartado' && <span className="pill">Descartado</span>}
                    </div>
                    {states[i] === 'pendente' && (
                      <>
                        {check.length > 0 && <p className="small">Conferir: {check.join(', ')}.</p>}
                        {d && <p className="small warn"><span aria-hidden="true">⚠ </span>{d.sameDay ? 'Parece que já foi lançado' : 'Pode já ter sido lançado'}: “{d.tx.description}”, {formatDate(d.tx.occurredAt)}.</p>}
                      </>
                    )}
                  </div>
                  <div className="side">
                    <strong className="num">{s.amountMinor === null ? 'sem valor' : formatMinor(s.amountMinor, s.currency)}</strong>
                    <div className="actions">
                      {states[i] === 'pendente' && (
                        <>
                          {s.kind === 'pagamento_fatura'
                            ? <a className="btn btn-ghost btn-sm" href="#/cartoes">Ir para Cartões</a>
                            : <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(s)} aria-label={`Revisar ${label}`}>Revisar</button>}
                          <button type="button" className="btn-ghost btn-sm" onClick={() => discard(s)} aria-label={`Descartar ${label}`}>Descartar</button>
                        </>
                      )}
                      {states[i] === 'descartado' && <button type="button" className="btn-ghost btn-sm" onClick={() => void images.setDiscarded(img.id, s.key, false)} aria-label={`Reabrir ${label}`}>Reabrir</button>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {items.some((s) => s.kind === 'pagamento_fatura') && <p className="small muted">Pagamento de fatura se registra na área Cartões, para não contar a compra duas vezes.</p>}

        <div className="image-actions">
          {busy ? (
            <button type="button" className="btn-secondary" onClick={() => images.cancel(img.id)}>Cancelar leitura</button>
          ) : (
            <>
              {hasKey && file && !saved && (
                <button type="button" className={img.reading ? 'btn-secondary' : 'btn-primary'} onClick={() => { setOpen(null); void images.read(img.id, file, data.categories); }}>
                  {img.reading ? 'Ler de novo' : 'Ler com o Claude'}
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={() => setOpen('manual')}>Lançar à mão</button>
            </>
          )}
          <ConfirmButton confirmLabel="Confirmar: excluir imagem" onConfirm={() => { void images.remove(img.id); toast({ text: 'Imagem excluída. Os lançamentos continuam.' }); }}>Excluir imagem</ConfirmButton>
        </div>
      </div>

      {open && (
        <div className="image-form">
          {current && (
            <div className="preview">
              {current.evidence && <p className="small">Na imagem: “{current.evidence}”</p>}
              {doubts(current).length > 0 && <p className="small"><strong>Conferir:</strong> {doubts(current).join(', ')}.</p>}
              {current.kind === 'despesa' && !draftFrom(current, data, 0).cardId && (current.method === 'cartao_credito' || current.method === 'desconhecido') && (
                <p className="small"><strong>Confira “Pago com”.</strong> {current.method === 'cartao_credito' ? 'A imagem indica cartão de crédito, mas não sei qual.' : 'A imagem não mostra como foi pago.'}</p>
              )}
              {current.currency !== 'BRL' && <p className="small"><strong>Valor em {current.currency}.</strong> Informe o valor em reais{draftFrom(current, data, 0).foreign ? ', ou escolha o cartão e busque a cotação' : ''}.</p>}
              {current.installmentLine && <p className="small"><strong>Parcela {current.installmentLine} de uma compra.</strong> Se a compra já foi lançada parcelada, descarte esta sugestão.</p>}
              {dup && <p className="small warn"><span aria-hidden="true">⚠ </span><strong>Possível duplicata:</strong> já existe “{dup.tx.description}”, {formatMinor(dup.tx.amountMinor)}, em {formatDate(dup.tx.occurredAt)}.</p>}
            </div>
          )}
          <TransactionForm
            key={current?.key ?? 'manual'}
            data={data}
            title={current ? 'Revisar e lançar' : 'Lançar à mão'}
            submitLabel={dup ? 'Lançar mesmo assim' : 'Confirmar lançamento'}
            initial={current ? draftFrom(current, data, DEFAULT_IOF_BPS) : undefined}
            onCancel={() => setOpen(null)}
            onSubmit={(draft) => {
              finance.addTransaction(draft, { imageRef: imageRef(img.id, current?.key ?? `manual-${Date.now().toString(36)}`) });
              if (current) afterResolve(current.key); else void images.restartClock(img.id);
              toast({ text: `“${draft.description.trim()}” lançado.` });
              setOpen(null);
            }}
          />
        </div>
      )}
    </section>
  );
}

export function Images({ finance, images }: { finance: Finance; images: ImagesState }) {
  const [problems, setProblems] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const hasKey = loadClaudeKey() !== null;
  const { add } = images;

  async function receive(files: File[]) {
    if (files.length === 0) return;
    setAdding(true);
    setProblems(await add(files));
    setAdding(false);
  }
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length > 0) { e.preventDefault(); void receive(files); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [add]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="page-header">
        <h1>Imagens</h1>
        <button type="button" className="btn-primary" disabled={adding} onClick={() => input.current?.click()}>{adding ? 'Preparando…' : 'Adicionar imagens'}</button>
        <input ref={input} className="file-input" type="file" accept="image/*" multiple aria-label="Escolher imagens"
          onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void receive(files); }} />
      </div>

      {!hasKey && (
        <div className="banner info">
          <span><strong>Para o app ler as imagens, falta a chave do Claude.</strong> Sem ela, você ainda pode guardar a imagem e lançar à mão olhando para ela.</span>
          <a className="btn btn-secondary btn-sm" href="#/configuracoes">Configurar</a>
        </div>
      )}
      {images.storeError && <div className="banner error" role="alert">O navegador não deixou guardar ou abrir as imagens. O espaço pode estar cheio, ou a navegação é privada.</div>}
      {problems.length > 0 && <div className="banner error" role="alert"><span>{problems.map((p) => <span key={p} style={{ display: 'block' }}>{p}</span>)}</span></div>}

      <p className="small muted">
        Ao tocar em “Ler com o Claude”, a imagem inteira é enviada para a Anthropic, junto com a data de hoje e os nomes das suas categorias.
        Corte antes o que não quiser enviar. As imagens ficam só neste aparelho, por {KEEP_DAYS} dias depois da revisão, e não vão na cópia exportada.
      </p>

      {images.images === null ? <p className="muted">Abrindo…</p> : images.images.length === 0 ? (
        <div className="card empty">
          <strong>Nenhuma imagem.</strong>
          <span>Envie prints, comprovantes, notas, extratos ou faturas. No computador, também dá para colar com Ctrl+V ou ⌘V.</span>
        </div>
      ) : images.images.map((i) => <ImageCard key={i.id} img={i} finance={finance} images={images} hasKey={hasKey} />)}
    </>
  );
}
