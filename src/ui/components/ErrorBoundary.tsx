import { Component, type ReactNode } from 'react';

/** Se uma tela quebrar, mostra uma mensagem em vez de deixar tudo em branco. Os dados salvos não são tocados. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="banner error" role="alert">
        <span><strong>Esta tela encontrou um erro.</strong> Seus dados salvos não foram alterados. Tente outra área ou recarregue a página.</span>
        <button type="button" className="btn-secondary btn-sm" onClick={() => window.location.reload()}>Recarregar</button>
      </div>
    );
  }
}
