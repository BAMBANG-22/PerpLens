import { LogIn, LogOut, RefreshCw } from 'lucide-react';

export type AppView = 'screener' | 'terminal' | 'journal' | 'guide';

export interface HeaderAuthUser {
  email: string | null;
  displayName: string | null;
}

interface HeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  authReady: boolean;
  authUser: HeaderAuthUser | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  activeView,
  onChangeView,
  onRefresh,
  isRefreshing,
  authReady,
  authUser,
  authBusy,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'screener', label: 'Markets' },
    { id: 'terminal', label: 'Terminal' },
    { id: 'journal', label: 'Jurnal' },
    { id: 'guide', label: 'Panduan' },
  ];

  const shortAccountLabel =
    authUser?.displayName?.split(' ')[0] ||
    authUser?.email?.split('@')[0] ||
    'Akun';

  return (
    <header className="sticky top-0 z-30 h-13 border-b border-[#2A2622] bg-[#161412]/95 backdrop-blur-sm">
      <div className="flex h-full w-full items-center justify-between gap-3 px-3 sm:gap-6 sm:px-5">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('screener')}
          className="text-[16px] font-semibold tracking-tight text-[#ECE7E1] whitespace-nowrap shrink-0 transition-colors hover:text-[#D9A85B] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D9A85B] rounded-md"
        >
          PerpLens
        </button>

        {/* Zone 2: Clean single-line text links */}
        <nav aria-label="Navigasi utama" className="flex items-center gap-4 overflow-x-auto sm:gap-7">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`relative py-3.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D9A85B] ${
                  isActive
                    ? 'text-[#ECE7E1]'
                    : 'text-[#A19990] hover:text-[#ECE7E1]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#D9A85B]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Cloud Sync Auth + Refresh */}
        <div className="flex items-center gap-2 shrink-0">
          {authReady && !authUser && (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              title="Masuk dengan Google untuk menyinkronkan Jurnal, Watchlist, dan preferensi antar perangkat"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2622] bg-[#11100F] px-2.5 py-1.5 text-xs font-medium text-[#ECE7E1] whitespace-nowrap shrink-0 transition-colors hover:border-[#D9A85B] hover:text-[#D9A85B] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D9A85B]"
            >
              <LogIn className="h-3 w-3" />
              <span className="hidden sm:inline">{authBusy ? 'Masuk…' : 'Masuk Google'}</span>
              <span className="sm:hidden">{authBusy ? '…' : 'Masuk'}</span>
            </button>
          )}

          {authReady && authUser && (
            <div className="inline-flex items-center gap-1 rounded-md border border-[#2A2622] bg-[#11100F] pl-2.5 pr-1 py-1 text-xs">
              <span
                title={`Sinkron aktif: ${authUser.email ?? shortAccountLabel}`}
                className="flex items-center gap-1.5 text-[#ECE7E1] whitespace-nowrap"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#47A87B]" aria-hidden="true" />
                <span className="hidden md:inline max-w-[110px] truncate">{shortAccountLabel}</span>
              </span>
              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                title={`Keluar (${authUser.email ?? 'Akun'})`}
                className="rounded p-1 text-[#A19990] transition-colors hover:bg-[#1F1C19] hover:text-[#D16266] disabled:opacity-60"
              >
                <LogOut className="h-3 w-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#D9A85B] px-3 py-1.5 text-xs font-semibold text-[#141210] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E4B76E] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D9A85B]"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRefreshing ? 'Memindai…' : 'Refresh'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
