import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, ArrowLeft, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  title?: string;
  description?: string;
  onReset?: () => void;
  resetLabel?: string;
  onBack?: () => void;
  backLabel?: string;
  resetKey?: string | number;
  fullScreen?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Captura errores de renderizado de React para evitar pantallas blancas y
 * ofrecer una recuperación limpia en español.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Error inesperado al mostrar esta vista.';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught render error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const card = (
      <div className="app-card p-8 max-w-lg w-full mx-auto text-center space-y-4">
        <div className="rounded-lg inline-flex items-center justify-center w-10 h-10 bg-[#FEF2F2] dark:bg-[#1C1214] border border-transparent dark:border-red-900/50 text-[#B91C1C] dark:text-rose-300 mx-auto">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-[#18181B] dark:text-white">
            {this.props.title ?? 'Ocurrió un problema al cargar esta sección'}
          </h2>
          <p className="text-sm text-[#52525B] dark:text-zinc-300 leading-relaxed">
            {this.props.description ??
              'Tus datos siguen guardados en este navegador. Puedes reintentar o volver a la galería.'}
          </p>
        </div>
        {this.state.errorMessage && (
          <p className="app-panel text-[11px] font-mono text-[#71717A] dark:text-zinc-400 px-3 py-2 break-words text-left">
            {this.state.errorMessage}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={this.handleRetry}
            className="rounded-lg inline-flex items-center gap-1.5 h-9 px-4 bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white text-xs font-medium hover:bg-[#142640] dark:hover:bg-[#3F3F46] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{this.props.resetLabel ?? 'Reintentar'}</span>
          </button>
          {this.props.onBack && (
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                this.props.onBack?.();
              }}
              className="app-panel inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium text-[#18181B] dark:text-white hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{this.props.backLabel ?? 'Volver a la galería'}</span>
            </button>
          )}
        </div>
      </div>
    );

    if (this.props.fullScreen) {
      return (
        <main className="min-h-screen app-canvas flex items-center justify-center px-6 py-10">
          {card}
        </main>
      );
    }

    return <div className="py-12 px-4">{card}</div>;
  }
}
