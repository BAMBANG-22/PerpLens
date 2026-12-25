import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, Star } from 'lucide-react';
import type { SymbolDirectoryItem } from '../types/market.ts';
import { formatPct, formatPrice, formatUsdCompact } from '../lib/format.ts';

interface SymbolPickerProps {
  selectedSymbol: string;
  directory: SymbolDirectoryItem[];
  watchlist: string[];
  onSelectSymbol: (symbol: string) => void;
  onToggleWatchlist: (symbol: string) => void;
}

export function SymbolPicker({
  selectedSymbol,
  directory,
  watchlist,
  onSelectSymbol,
  onToggleWatchlist,
}: SymbolPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyWatchlist, setOnlyWatchlist] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const watchSet = useMemo(() => new Set(watchlist), [watchlist]);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    const list = directory.filter((item) => {
      if (onlyWatchlist && !watchSet.has(item.symbol)) return false;
      if (!q) return true;
      return item.symbol.includes(q) || item.baseAsset.includes(q);
    });
    return list.slice(0, 60);
  }, [directory, query, onlyWatchlist, watchSet]);

  const isPinned = watchSet.has(selectedSymbol);

  return (
    <div ref={containerRef} className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={() => onToggleWatchlist(selectedSymbol)}
        title={isPinned ? 'Hapus dari Watchlist' : 'Tambahkan ke Watchlist'}
        className="text-[#6E675F] hover:text-[#D9A85B] transition-colors shrink-0"
      >
        <Star
          className={`h-4 w-4 ${isPinned ? 'fill-[#D9A85B] text-[#D9A85B]' : ''}`}
        />
      </button>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded-md py-0.5 text-[17px] font-semibold tracking-tight text-[#ECE7E1] hover:text-[#D9A85B] transition-colors whitespace-nowrap"
      >
        <span>{selectedSymbol}</span>
        <ChevronDown className="h-3.5 w-3.5 text-[#A19990]" />
      </button>

      <span className="text-[11px] text-[#6E675F] whitespace-nowrap">Perpetual</span>

      {open && (
        <div className="absolute left-0 top-full z-40 mt-2 w-[320px] overflow-hidden rounded-lg border border-[#2A2622] bg-[#181614] shadow-2xl shadow-black/50">
          <div className="border-b border-[#2A2622] p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E675F]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filtered.length > 0) {
                    onSelectSymbol(filtered[0].symbol);
                    setOpen(false);
                    setQuery('');
                  }
                }}
                placeholder="Cari semua pair USDT-M…"
                className="w-full rounded-md border border-[#2A2622] bg-[#11100F] py-1.5 pl-8 pr-2.5 text-xs text-[#ECE7E1] placeholder-[#6E675F] focus:border-[#D9A85B] focus:outline-none"
              />
            </div>

            <div className="mt-2.5 flex items-center gap-3 text-[11px]">
              <button
                type="button"
                onClick={() => setOnlyWatchlist(false)}
                className={!onlyWatchlist ? 'font-semibold text-[#D9A85B]' : 'text-[#A19990] hover:text-[#ECE7E1]'}
              >
                Semua ({directory.length})
              </button>
              <button
                type="button"
                onClick={() => setOnlyWatchlist(true)}
                className={onlyWatchlist ? 'font-semibold text-[#D9A85B]' : 'text-[#A19990] hover:text-[#ECE7E1]'}
              >
                Watchlist ({watchlist.length})
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[#2A2622]/60">
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-[#A19990]">
                {onlyWatchlist ? 'Belum ada pair di Watchlist.' : 'Pair tidak ditemukan.'}
              </div>
            ) : (
              filtered.map((item) => {
                const pinned = watchSet.has(item.symbol);
                const active = item.symbol === selectedSymbol;
                return (
                  <div
                    key={item.symbol}
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-[11px] transition-colors hover:bg-[#1F1C19] ${
                      active ? 'bg-[#1F1C19]' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(item.symbol)}
                        className="text-[#6E675F] hover:text-[#D9A85B] shrink-0"
                        aria-label={`Toggle watchlist ${item.symbol}`}
                      >
                        <Star className={`h-3 w-3 ${pinned ? 'fill-[#D9A85B] text-[#D9A85B]' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSymbol(item.symbol);
                          setOpen(false);
                          setQuery('');
                        }}
                        className="text-left min-w-0"
                      >
                        <div className="font-semibold text-[#ECE7E1] whitespace-nowrap">
                          {item.symbol}
                        </div>
                        <div className="text-[10px] tabular-nums text-[#6E675F]">
                          Vol {formatUsdCompact(item.quoteVolume24hUsd)}
                        </div>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSymbol(item.symbol);
                        setOpen(false);
                        setQuery('');
                      }}
                      className="text-right shrink-0"
                    >
                      <div className="tabular-nums text-[#ECE7E1]">
                        {formatPrice(item.price)}
                      </div>
                      <div
                        className={`text-[10px] tabular-nums ${
                          item.priceChange24hPct >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'
                        }`}
                      >
                        {formatPct(item.priceChange24hPct)}
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
