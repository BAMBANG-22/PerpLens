import { RefreshCw } from 'lucide-react';

export type AppView = 'screener' | 'terminal' | 'journal' | 'guide';

interface HeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export function Header({ activeView, onChangeView, onRefresh, isRefreshing }: HeaderProps) {
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'screener', label: 'Markets' },
    { id: 'terminal', label: 'Terminal' },
    { id: 'journal', label: 'Jurnal' },
    { id: 'guide', label: 'Panduan' },
  ];

  return (
    <header className="sticky top-0 z-30 h-13 border-b border-[#2A2622] bg-[#161412]/95 backdrop-blur-sm">
      <div className="flex h-full w-full items-center justify-between gap-8 px-5">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('screener')}
          className="text-[16px] font-semibold tracking-tight text-[#ECE7E1] whitespace-nowrap shrink-0 transition-colors hover:text-[#D9A85B] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D9A85B] rounded-md"
        >
          PerpLens
        </button>

        {/* Zone 2: Clean single-line text links */}
        <nav aria-label="Navigasi utama" className="flex items-center gap-7">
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

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#D9A85B] px-3.5 py-1.5 text-xs font-semibold text-[#141210] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E4B76E] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D9A85B]"
        >
          <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Memindai…' : 'Refresh'}</span>
        </button>
      </div>
    </header>
  );
}
