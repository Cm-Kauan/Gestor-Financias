import { useEffect, useState } from 'react';
import { monthOf, todayIso } from './domain/dates';
import type { YearMonth } from './domain/types';
import { useFinance } from './data/useFinance';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { ToastProvider } from './ui/components/Toast';
import { ComingSoon } from './ui/pages/ComingSoon';
import { Overview } from './ui/pages/Overview';
import { Settings } from './ui/pages/Settings';
import { Transactions } from './ui/pages/Transactions';

const routes = [
  { path: 'visao-geral', label: 'Visão geral' },
  { path: 'lancamentos', label: 'Entradas e saídas' },
  { path: 'cartoes', label: 'Cartões', soon: true },
  { path: 'investimentos', label: 'Investimentos', soon: true },
  { path: 'imagens', label: 'Imagens', soon: true },
  { path: 'relatorios', label: 'Relatórios', soon: true },
  { path: 'graficos', label: 'Gráficos', soon: true },
  { path: 'configuracoes', label: 'Configurações' },
] as const;
type RoutePath = (typeof routes)[number]['path'];

function readRoute(): RoutePath {
  const p = window.location.hash.replace(/^#\/?/, '');
  return (routes.find((r) => r.path === p)?.path ?? 'visao-geral') as RoutePath;
}

export function App() {
  const finance = useFinance();
  const [route, setRoute] = useState<RoutePath>(readRoute);
  const [month, setMonth] = useState<YearMonth>(() => monthOf(todayIso()));

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute());
      document.getElementById('main')?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const label = routes.find((r) => r.path === route)?.label;
    document.title = `${label} · Controle Financeiro`;
  }, [route]);

  let page;
  switch (route) {
    case 'visao-geral': page = <Overview finance={finance} month={month} setMonth={setMonth} />; break;
    case 'lancamentos': page = <Transactions finance={finance} month={month} setMonth={setMonth} />; break;
    case 'configuracoes': page = <Settings finance={finance} />; break;
    case 'cartoes': page = <ComingSoon title="Cartões" phase="Fase 4" items={['Cartões com dia de fechamento e vencimento', 'Fatura atual e próxima, com compras e parcelas', 'Pagamento da fatura sem contar a compra duas vezes', 'Limite informado por você']} />; break;
    case 'investimentos': page = <ComingSoon title="Investimentos" phase="Fase 5" items={['Ações, FIIs e aplicações ligadas ao CDI', 'Aportes e avaliações com data e fonte', 'Câmbio e cotações com horário da última atualização']} />; break;
    case 'imagens': page = <ComingSoon title="Imagens" phase="Fase 7" items={['Enviar print ou comprovante', 'Campos sugeridos com nível de confiança', 'Detecção de duplicatas', 'Nada é salvo sem sua confirmação']} />; break;
    case 'relatorios': page = <ComingSoon title="Relatórios" phase="Fase 6" items={['Mensal, trimestral, semestral e anual', 'Totais que batem com os lançamentos', 'Filtros por categoria e conta']} />; break;
    case 'graficos': page = <ComingSoon title="Gráficos" phase="Fase 6" items={['Fluxo de caixa mês a mês', 'Despesas por categoria ao longo do tempo', 'Patrimônio e investimentos', 'Sempre com tabela alternativa']} />; break;
  }

  return (
    <ToastProvider>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Pular para o conteúdo</a>
      <div className="app">
        <aside className="sidebar">
          <div className="brand"><img src="./icon.svg" alt="" />Controle Financeiro</div>
          <nav className="nav" aria-label="Áreas do app">
            {routes.map((r) => (
              <a key={r.path} href={`#/${r.path}`} aria-current={route === r.path ? 'page' : undefined}>
                {r.label}
                {'soon' in r && r.soon && <span className="soon">· em breve</span>}
              </a>
            ))}
          </nav>
        </aside>
        <main id="main" className="main" tabIndex={-1} style={{ outline: 'none' }}>
          {finance.loadError && (
            <div className="banner error" role="alert">
              <span><strong>Não consegui abrir seus dados salvos.</strong> {finance.loadError} Nada foi apagado; o app abriu vazio e não vai sobrescrever o que está salvo.</span>
            </div>
          )}
          {finance.saveError && <div className="banner error" role="alert">{finance.saveError}</div>}
          {finance.hasDemo && route !== 'configuracoes' && (
            <div className="banner info">
              <span><strong>Dados de exemplo.</strong> Os valores são fictícios, para você conhecer o app.</span>
              <a className="btn btn-secondary btn-sm" href="#/configuracoes">Remover exemplos</a>
            </div>
          )}
          <ErrorBoundary resetKey={route}>{page}</ErrorBoundary>
        </main>
      </div>
    </ToastProvider>
  );
}
