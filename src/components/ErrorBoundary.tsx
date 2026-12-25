import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan saat memproses sinkronisasi data.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#11100F] px-5 text-[#ECE7E1]">
          <div className="max-w-md rounded-lg border border-[#2A2622] bg-[#181614] p-6 text-center">
            <h1 className="text-base font-semibold text-[#ECE7E1]">
              Sinkronisasi Perlu Dimuat Ulang
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#A19990]">
              Terjadi kendala saat mengakses data akun. Pastikan Anda login menggunakan akun Google
              yang terverifikasi lalu muat ulang halaman.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-md bg-[#D9A85B] px-4 py-1.5 text-xs font-semibold text-[#141210] transition-colors hover:bg-[#E4B76E]"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
