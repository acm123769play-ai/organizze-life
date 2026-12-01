import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(error);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center p-6">
          <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-card">
            <h1 className="text-lg font-semibold text-slate-900">Algo deu errado</h1>
            <p className="mt-2 text-sm text-slate-500">Seus dados estão seguros. Recarregue a página para continuar.</p>
            <p className="mt-2 break-words text-xs text-slate-400">{this.state.error.message}</p>
            <button onClick={() => location.reload()} className="mt-4 rounded-xl bg-brand-900 px-4 py-2 text-sm font-medium text-white">
              Recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
