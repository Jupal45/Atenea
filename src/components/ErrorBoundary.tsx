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
      <div className="bg-white border border-[#E4E4E7] p-8 max-w-lg w-full mx-auto text-center space-y-4">
        <div className="inline-flex items-center justify-center w-10 h-10 bg-[#FEF2F2] text-[#B91C1C] mx-auto">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-[#18181B]">
            {this.props.title ?? 'Ocurrió un problema al cargar esta sección'}
          </h2>
          <p className="text-sm text-[#52525B] leading-relaxed">
            {this.props.description ??
              'Tus datos siguen guardados en este navegador. Puedes reintentar o volver a la galería.'}
          </p>
        </div>
        {this.state.errorMessage && (
          <p className="text-[11px] font-mono text-[#71717A] bg-[#FAFAFA] border border-[#E4E4E7] px-3 py-2 break-words text-left">
            {this.state.errorMessage}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 h-9 px-4 bg-[#1D3557] text-white text-xs font-medium hover:bg-[#142640] transition-colors"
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
              className="inline-flex items-center gap-1.5 h-9 px-4 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#1D3557] transition-colors"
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
        <main className="min-h-screen bg-[#FAFAFA] flex items-center justify-center px-6 py-10">
          {card}
        </main>
      );
    }

    return <div className="py-12 px-4">{card}</div>;
  }
}
