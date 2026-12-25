const WATCHLIST_KEY = 'perplens_watchlist_v1';

export function loadWatchlist(): string[] {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed.filter(
          (s): s is string => typeof s === 'string' && /^[A-Z0-9]{2,20}USDT$/.test(s),
        ),
      ),
    ).slice(0, 100);
  } catch {
    return [];
  }
}

export function saveWatchlist(symbols: string[]): void {
  try {
    window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(symbols.slice(0, 100)));
  } catch {
    // ignore storage quota errors
  }
}

export function toggleWatchlistSymbol(list: string[], symbol: string): string[] {
  const clean = symbol.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,20}USDT$/.test(clean)) return list;
  if (list.includes(clean)) {
    return list.filter((s) => s !== clean);
  }
  return [clean, ...list].slice(0, 100);
}
