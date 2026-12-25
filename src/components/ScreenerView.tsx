import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Bell, BellOff, Lock, Search, Star, X } from 'lucide-react';
import type { AutoScanIntervalSec } from '../lib/alerts.ts';
import type {
  Interval,
  MarketRegime,
  ScannerRow,
  SymbolDirectoryItem,
  UniverseMode,
} from '../types/market.ts';
import {
  formatFunding,
  formatPct,
  formatPrice,
  formatUsdCompact,
  getRegimeColorClass,
} from '../lib/format.ts';

export interface SignalAlertItem {
  symbol: string;
  action: 'LONG' | 'SHORT';
  inWatchlist: boolean;
}

interface ScreenerViewProps {
  pairs: ScannerRow[];
  symbolDirectory: SymbolDirectoryItem[];
  watchlist: string[];
  timeframe: Interval;
  universe: UniverseMode;
  confirmedOnly: boolean;
  autoScanSec: AutoScanIntervalSec;
  soundAlertEnabled: boolean;
  newAlerts: SignalAlertItem[];
  loading: boolean;
  error: string | null;
  marketCapSynced: boolean;
  onChangeTimeframe: (tf: Interval) => void;
  onChangeUniverse: (u: UniverseMode) => void;
  onToggleConfirmedOnly: () => void;
  onChangeAutoScanSec: (sec: AutoScanIntervalSec) => void;
  onToggleSoundAlert: () => void;
  onDismissAlerts: () => void;
  onSelectPair: (symbol: string) => void;
  onToggleWatchlist: (symbol: string) => void;
  onRetry: () => void;
}

type SortKey =
  | 'setupQuality'
  | 'priceChange24hPct'
  | 'rsVsBtcPct'
  | 'rvol'
  | 'oiChangePct'
  | 'fundingRatePct'
  | 'spreadPct'
  | 'depth1PctUsd'
  | 'imbalancePct'
  | 'atrPct';

type RegimeFilter = 'ALL' | 'TREND' | 'SQUEEZE' | 'RANGE' | 'CROWDED';

export function ScreenerView({
  pairs,
  symbolDirectory,
  watchlist,
  timeframe,
  universe,
  confirmedOnly,
  autoScanSec,
  soundAlertEnabled,
  newAlerts,
  loading,
  error,
  marketCapSynced,
  onChangeTimeframe,
  onChangeUniverse,
  onToggleConfirmedOnly,
  onChangeAutoScanSec,
  onToggleSoundAlert,
  onDismissAlerts,
  onSelectPair,
  onToggleWatchlist,
  onRetry,
}: ScreenerViewProps) {
  const [search, setSearch] = useState('');
  const [regimeFilter, setRegimeFilter] = useState<RegimeFilter>('ALL');
  const [actionFilter, setActionFilter] = useState<'ALL' | 'LONG' | 'SHORT' | 'MARKET'>('ALL');
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [earlyRvolOnly, setEarlyRvolOnly] = useState(false);
  const [maxSpread, setMaxSpread] = useState<number>(0.25);
  const [sortKey, setSortKey] = useState<SortKey>('setupQuality');
  const [sortDesc, setSortDesc] = useState(true);

  useEffect(() => {
    if (universe === 'early_breakout') {
      setSortKey('rvol');
      setSortDesc(true);
    } else {
      setSortKey('setupQuality');
      setSortDesc(true);
    }
  }, [universe]);

  const watchSet = useMemo(() => new Set(watchlist), [watchlist]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((v) => !v);
    else {
      setSortKey(key);
      setSortDesc(key !== 'spreadPct');
    }
  };

  const regimeMatches = (regime: MarketRegime, filter: RegimeFilter): boolean => {
    if (filter === 'ALL') return true;
    if (filter === 'TREND') return regime === 'STRONG_TREND_UP' || regime === 'STRONG_TREND_DOWN';
    if (filter === 'SQUEEZE') return regime === 'VOLATILITY_SQUEEZE';
    if (filter === 'RANGE') return regime === 'RANGING_CHOP';
    if (filter === 'CROWDED') return regime === 'OVERCROWDED_LONG' || regime === 'OVERCROWDED_SHORT';
    return true;
  };

  const filteredPairs = useMemo(() => {
    const q = search.trim().toUpperCase();
    const list = pairs.filter((row) => {
      if (watchlistOnly && !watchSet.has(row.symbol)) return false;
      if (earlyRvolOnly && row.metrics.rvol < 1.6) return false;
      if (q && !row.symbol.includes(q) && !row.name?.toUpperCase().includes(q)) return false;
      if (!regimeMatches(row.analysis.regime, regimeFilter)) return false;
      if (actionFilter === 'LONG' && row.execution.action !== 'LONG') return false;
      if (actionFilter === 'SHORT' && row.execution.action !== 'SHORT') return false;
      if (actionFilter === 'MARKET' && !row.execution.marketOrderAllowed) return false;
      if (row.spreadPct > maxSpread) return false;
      return true;
    });

    list.sort((a, b) => {
      const getVal = (r: ScannerRow): number => {
        switch (sortKey) {
          case 'setupQuality':
            return r.analysis.setupQuality;
          case 'priceChange24hPct':
            return r.priceChange24hPct;
          case 'rsVsBtcPct':
            return r.rsVsBtcPct;
          case 'rvol':
            return r.metrics.rvol;
          case 'oiChangePct':
            return r.metrics.oiChangePct ?? -999;
          case 'fundingRatePct':
            return Math.abs(r.fundingRatePct);
          case 'spreadPct':
            return r.spreadPct;
          case 'depth1PctUsd':
            return r.depth1PctUsd;
          case 'imbalancePct':
            return r.imbalancePct;
          case 'atrPct':
            return r.metrics.atrPct;
        }
      };
      const diff = getVal(a) - getVal(b);
      return sortDesc ? -diff : diff;
    });

    return list;
  }, [pairs, search, watchlistOnly, earlyRvolOnly, watchSet, regimeFilter, actionFilter, maxSpread, sortKey, sortDesc]);

  const outsideSearchMatches = useMemo(() => {
    const q = search.trim().toUpperCase();
    if (!q) return [];
    const scannedSet = new Set(pairs.map((p) => p.symbol));
    return symbolDirectory
      .filter(
        (item) =>
          !scannedSet.has(item.symbol) &&
          (item.symbol.includes(q) || item.baseAsset.includes(q)),
      )
      .slice(0, 8);
  }, [search, pairs, symbolDirectory]);

  const outsideWatchlistSymbols = useMemo(() => {
    if (!watchlistOnly) return [];
    const scannedSet = new Set(pairs.map((p) => p.symbol));
    return watchlist.filter((sym) => !scannedSet.has(sym));
  }, [watchlistOnly, watchlist, pairs]);

  const counts = useMemo(
    () => ({
      all: pairs.length,
      longReady: pairs.filter((p) => p.execution.action === 'LONG').length,
      shortReady: pairs.filter((p) => p.execution.action === 'SHORT').length,
      marketReady: pairs.filter((p) => p.execution.marketOrderAllowed).length,
      earlyRvol: pairs.filter((p) => p.metrics.rvol >= 1.6).length,
      trend: pairs.filter((p) => regimeMatches(p.analysis.regime, 'TREND')).length,
      squeeze: pairs.filter((p) => regimeMatches(p.analysis.regime, 'SQUEEZE')).length,
      range: pairs.filter((p) => regimeMatches(p.analysis.regime, 'RANGE')).length,
      crowded: pairs.filter((p) => regimeMatches(p.analysis.regime, 'CROWDED')).length,
    }),
    [pairs],
  );

  const resetFilters = () => {
    setSearch('');
    setRegimeFilter('ALL');
    setActionFilter('ALL');
    setWatchlistOnly(false);
    setEarlyRvolOnly(false);
    setMaxSpread(0.25);
  };

  return (
    <div className="min-h-[calc(100vh-92px)] bg-[#11100F] px-3 py-3 sm:px-5 sm:py-4">
      <div className="overflow-hidden rounded-lg border border-[#2A2622] bg-[#181614]">
        {/* Universe Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2A2622] px-5">
          <div className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                { id: 'small_mid', label: 'Small & Mid Cap' },
                { id: 'micro_cap', label: 'Micro Cap ($2.5M-$30M)' },
                { id: 'early_breakout', label: 'Early Breakout' },
                { id: 'all', label: 'Campuran' },
                { id: 'high_vol', label: 'Top Likuid' },
              ] as Array<{ id: UniverseMode; label: string }>
            ).map((opt) => {
              const active = universe === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeUniverse(opt.id)}
                  className={`relative py-3.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-[#ECE7E1]' : 'text-[#A19990] hover:text-[#ECE7E1]'
                  }`}
                >
                  {opt.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#D9A85B]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Search input right-aligned inside tab header */}
          <div className="relative my-2.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E675F]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredPairs.length === 0 && outsideSearchMatches.length > 0) {
                  onSelectPair(outsideSearchMatches[0].symbol);
                }
              }}
              placeholder="Cari semua pair Binance…"
              className="w-52 rounded-md border border-[#2A2622] bg-[#11100F] py-1.5 pl-8 pr-3 text-xs text-[#ECE7E1] placeholder-[#6E675F] transition-colors focus:border-[#D9A85B] focus:outline-none sm:w-64"
            />
          </div>
        </div>

        {/* Sub-filter strip: Timeframe + Signal + Regime + Max Spread */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2622] px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-1 rounded-md bg-[#11100F] p-0.5">
              {(['5m', '15m', '1h'] as Interval[]).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => onChangeTimeframe(tf)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                    timeframe === tf
                      ? 'bg-[#26231F] text-[#ECE7E1]'
                      : 'text-[#A19990] hover:text-[#ECE7E1]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            <div className="h-3.5 w-px bg-[#2A2622]" aria-hidden="true" />

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {(
                [
                  { id: 'ALL', label: 'Semua Sinyal' },
                  { id: 'LONG', label: `Long (${counts.longReady})` },
                  { id: 'SHORT', label: `Short (${counts.shortReady})` },
                  { id: 'MARKET', label: `Siap Market (${counts.marketReady})` },
                ] as Array<{ id: 'ALL' | 'LONG' | 'SHORT' | 'MARKET'; label: string }>
              ).map((af) => (
                <button
                  key={af.id}
                  type="button"
                  onClick={() => setActionFilter(af.id)}
                  className={`text-xs whitespace-nowrap shrink-0 transition-colors ${
                    actionFilter === af.id
                      ? af.id === 'LONG'
                        ? 'font-semibold text-[#47A87B]'
                        : af.id === 'SHORT'
                          ? 'font-semibold text-[#D16266]'
                          : 'font-semibold text-[#D9A85B]'
                      : 'text-[#A19990] hover:text-[#ECE7E1]'
                  }`}
                >
                  {af.label}
                </button>
              ))}
            </div>

            <div className="h-3.5 w-px bg-[#2A2622]" aria-hidden="true" />

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {(
                [
                  { id: 'ALL', label: `Semua (${counts.all})` },
                  { id: 'TREND', label: `Trend (${counts.trend})` },
                  { id: 'SQUEEZE', label: `Squeeze (${counts.squeeze})` },
                  { id: 'RANGE', label: `Range/Sweep (${counts.range})` },
                  { id: 'CROWDED', label: `Crowded (${counts.crowded})` },
                ] as Array<{ id: RegimeFilter; label: string }>
              ).map((rf) => (
                <button
                  key={rf.id}
                  type="button"
                  onClick={() => setRegimeFilter(rf.id)}
                  className={`text-xs whitespace-nowrap shrink-0 transition-colors ${
                    regimeFilter === rf.id
                      ? 'font-medium text-[#ECE7E1]'
                      : 'text-[#A19990] hover:text-[#ECE7E1]'
                  }`}
                >
                  {rf.label}
                </button>
              ))}
            </div>

            <div className="h-3.5 w-px bg-[#2A2622]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setEarlyRvolOnly((v) => !v)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                earlyRvolOnly
                  ? 'bg-[#47A87B]/15 text-[#47A87B]'
                  : 'text-[#A19990] hover:text-[#ECE7E1]'
              }`}
            >
              RVOL ≥ 1.6x ({counts.earlyRvol})
            </button>

            <button
              type="button"
              onClick={() => setWatchlistOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                watchlistOnly
                  ? 'bg-[#D9A85B]/15 text-[#D9A85B]'
                  : 'text-[#A19990] hover:text-[#ECE7E1]'
              }`}
            >
              <Star className={`h-3 w-3 ${watchlistOnly ? 'fill-[#D9A85B]' : ''}`} />
              <span>Watchlist ({watchlist.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleConfirmedOnly}
              title={
                confirmedOnly
                  ? 'Mode Close Terkonfirmasi: hanya mengevaluasi candle yang sudah close agar sinyal tidak berkedip/repaint.'
                  : 'Mode Candle Berjalan: mengevaluasi candle yang masih terbentuk secara real-time (bisa berubah sebelum close).'
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                confirmedOnly
                  ? 'border-[#47A87B]/40 bg-[#47A87B]/10 text-[#47A87B]'
                  : 'border-[#D9A85B]/40 bg-[#D9A85B]/10 text-[#D9A85B]'
              }`}
            >
              <Lock className="h-3 w-3" />
              <span>{confirmedOnly ? 'Close Terkonfirmasi' : 'Candle Berjalan'}</span>
            </button>

            <label className="flex items-center gap-1.5 text-[11px] text-[#A19990] whitespace-nowrap">
              <span>Auto-Scan</span>
              <select
                value={autoScanSec}
                onChange={(e) => onChangeAutoScanSec(Number(e.target.value) as AutoScanIntervalSec)}
                className="rounded-md border border-[#2A2622] bg-[#11100F] px-2 py-1 text-[11px] tabular-nums text-[#ECE7E1] focus:border-[#D9A85B] focus:outline-none"
              >
                <option value={0}>Manual</option>
                <option value={30}>30 detik</option>
                <option value={60}>60 detik</option>
              </select>
            </label>

            <button
              type="button"
              onClick={onToggleSoundAlert}
              title="Bunyikan nada halus saat muncul sinyal LONG/SHORT baru pada scan"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                soundAlertEnabled
                  ? 'border-[#D9A85B]/50 bg-[#D9A85B]/10 text-[#D9A85B]'
                  : 'border-[#2A2622] bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
              }`}
            >
              {soundAlertEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
              <span>Suara</span>
            </button>

            <label className="flex items-center gap-1.5 text-[11px] text-[#A19990] whitespace-nowrap">
              <span>Max Spread</span>
              <select
                value={maxSpread}
                onChange={(e) => setMaxSpread(Number(e.target.value))}
                className="rounded-md border border-[#2A2622] bg-[#11100F] px-2 py-1 text-[11px] tabular-nums text-[#ECE7E1] focus:border-[#D9A85B] focus:outline-none"
              >
                <option value={0.05}>≤ 0.05%</option>
                <option value={0.1}>≤ 0.10%</option>
                <option value={0.18}>≤ 0.18%</option>
                <option value={0.25}>≤ 0.25%</option>
                <option value={1}>Semua</option>
              </select>
            </label>
          </div>
        </div>

        {/* New Signal Alert Strip */}
        {newAlerts.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2622] bg-[#141210] px-5 py-2 text-[11.5px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[#D9A85B] whitespace-nowrap">
                Sinyal Baru Terdeteksi:
              </span>
              {newAlerts.slice(0, 8).map((a) => (
                <button
                  key={`${a.symbol}-${a.action}`}
                  type="button"
                  onClick={() => onSelectPair(a.symbol)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2622] bg-[#181614] px-2.5 py-0.5 text-[11px] font-medium transition-colors hover:border-[#D9A85B] whitespace-nowrap"
                >
                  {a.inWatchlist && <Star className="h-2.5 w-2.5 fill-[#D9A85B] text-[#D9A85B]" />}
                  <span className="text-[#ECE7E1]">{a.symbol}</span>
                  <span className={a.action === 'LONG' ? 'text-[#47A87B]' : 'text-[#D16266]'}>
                    {a.action}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onDismissAlerts}
              title="Tutup notifikasi"
              className="text-[#6E675F] hover:text-[#ECE7E1] transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Direct jump bar for Binance symbols outside the current 40-pair scan */}
        {outsideSearchMatches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#2A2622] bg-[#141210] px-5 py-2.5 text-[11px]">
            <span className="text-[#A19990] whitespace-nowrap">
              Buka langsung di Terminal (di luar top 40 scan):
            </span>
            {outsideSearchMatches.map((m) => (
              <button
                key={m.symbol}
                type="button"
                onClick={() => onSelectPair(m.symbol)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2622] bg-[#181614] px-2.5 py-1 text-[11px] tabular-nums text-[#ECE7E1] transition-colors hover:border-[#D9A85B] hover:text-[#D9A85B] whitespace-nowrap"
              >
                <span className="font-semibold">{m.symbol}</span>
                <span className={m.priceChange24hPct >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'}>
                  {formatPct(m.priceChange24hPct)}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Watchlist symbols that aren't currently in the active 40-pair scan */}
        {outsideWatchlistSymbols.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#2A2622] bg-[#141210] px-5 py-2.5 text-[11px]">
            <span className="text-[#A19990] whitespace-nowrap">
              Watchlist di luar scan saat ini:
            </span>
            {outsideWatchlistSymbols.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => onSelectPair(sym)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2622] bg-[#181614] px-2.5 py-1 text-[11px] text-[#D9A85B] transition-colors hover:border-[#D9A85B] whitespace-nowrap"
              >
                <Star className="h-3 w-3 fill-[#D9A85B]" />
                <span>{sym}</span>
              </button>
            ))}
          </div>
        )}

        {/* Markets table */}
        {error && (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-14 text-center">
            <AlertCircle className="h-5 w-5 text-[#D16266]" />
            <p className="text-sm text-[#ECE7E1]">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md bg-[#D9A85B] px-4 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#E4B76E] transition-colors"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!error && loading && pairs.length === 0 && (
          <div className="divide-y divide-[#2A2622]/60">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="grid grid-cols-12 items-center gap-3 px-5 py-3.5">
                <div className="col-span-2 h-3.5 animate-pulse rounded bg-[#26231F]" />
                <div className="col-span-10 h-3.5 animate-pulse rounded bg-[#1F1C19]" />
              </div>
            ))}
          </div>
        )}

        {!error && !loading && filteredPairs.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-16 text-center">
            <p className="text-sm text-[#ECE7E1]">Tidak ada kontrak yang cocok.</p>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md border border-[#2A2622] bg-[#1F1C19] px-4 py-1.5 text-xs font-medium text-[#ECE7E1] hover:border-[#D9A85B] transition-colors"
            >
              Reset Filter
            </button>
          </div>
        )}

        {!error && filteredPairs.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#2A2622] text-[11px] font-medium text-[#A19990]">
                  <th className="py-3 pl-5 pr-3">Kontrak</th>
                  <th className="px-3 py-3 text-right">Harga</th>
                  <SortableTh label="24j %" k="priceChange24hPct" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <SortableTh label="RS BTC" k="rsVsBtcPct" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <SortableTh label="RVOL" k="rvol" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <SortableTh label="ATR%" k="atrPct" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <SortableTh label="OI Δ%" k="oiChangePct" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <SortableTh label="Funding" k="fundingRatePct" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <SortableTh label="Spread" k="spreadPct" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <SortableTh label="Depth ±1%" k="depth1PctUsd" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <SortableTh label="B/A Imb" k="imbalancePct" current={sortKey} desc={sortDesc} onClick={handleSort} />
                  <th className="px-3 py-3">Regime / Metode</th>
                  <th className="px-3 py-3">Skema Eksekusi</th>
                  <SortableTh label="Skor" k="setupQuality" current={sortKey} desc={sortDesc} onClick={handleSort} className="pr-5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A2622]/55 text-[12.5px]">
                {filteredPairs.map((row) => (
                  <tr
                    key={row.symbol}
                    onClick={() => onSelectPair(row.symbol)}
                    className="h-12 cursor-pointer transition-colors hover:bg-[#1F1C19]/85"
                  >
                    <td className="py-2 pl-5 pr-3">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(row.symbol);
                          }}
                          title={watchSet.has(row.symbol) ? 'Hapus dari Watchlist' : 'Pin ke Watchlist'}
                          className="text-[#6E675F] hover:text-[#D9A85B] transition-colors shrink-0"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              watchSet.has(row.symbol) ? 'fill-[#D9A85B] text-[#D9A85B]' : ''
                            }`}
                          />
                        </button>
                        <span className="font-semibold text-[#ECE7E1]">{row.symbol}</span>
                        <span className="text-[10.5px] text-[#6E675F]">Perp</span>
                      </div>
                      <div className="pl-[22px] text-[11px] tabular-nums text-[#A19990] whitespace-nowrap">
                        Vol {formatUsdCompact(row.quoteVolume24hUsd)}
                        {row.marketCapUsd !== null && ` · MCap ${formatUsdCompact(row.marketCapUsd)}`}
                      </div>
                    </td>

                    <td className="px-3 py-2 text-right tabular-nums text-[#ECE7E1] whitespace-nowrap">
                      {formatPrice(row.price)}
                    </td>

                    <td
                      className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${
                        row.priceChange24hPct >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'
                      }`}
                    >
                      {formatPct(row.priceChange24hPct)}
                    </td>

                    <td
                      title={`Performa relatif vs BTC pada TF ${timeframe}`}
                      className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${
                        row.rsVsBtcPct >= 1.0
                          ? 'text-[#47A87B]'
                          : row.rsVsBtcPct <= -1.0
                            ? 'text-[#D16266]'
                            : 'text-[#A19990]'
                      }`}
                    >
                      {formatPct(row.rsVsBtcPct)}
                    </td>

                    <td
                      className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${
                        row.metrics.rvol >= 1.8 ? 'font-medium text-[#D9A85B]' : 'text-[#ECE7E1]'
                      }`}
                    >
                      {row.metrics.rvol.toFixed(2)}x
                    </td>

                    <td className="px-3 py-2 text-right tabular-nums text-[#A19990] whitespace-nowrap">
                      {row.metrics.atrPct.toFixed(2)}%
                    </td>

                    <td
                      className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${
                        row.metrics.oiChangePct === null
                          ? 'text-[#6E675F]'
                          : row.metrics.oiChangePct >= 2.5
                            ? 'text-[#47A87B]'
                            : row.metrics.oiChangePct <= -2.5
                              ? 'text-[#D16266]'
                              : 'text-[#ECE7E1]'
                      }`}
                    >
                      {row.metrics.oiChangePct === null ? '—' : formatPct(row.metrics.oiChangePct)}
                    </td>

                    <td
                      title={row.execution.fundingWarning ?? undefined}
                      className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${
                        row.execution.fundingWarning || Math.abs(row.fundingRatePct) >= 0.045
                          ? 'text-[#D9A85B]'
                          : 'text-[#A19990]'
                      }`}
                    >
                      {formatFunding(row.fundingRatePct)}
                    </td>

                    <td
                      className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${
                        row.spreadPct > 0.12 ? 'text-[#D16266]' : 'text-[#A19990]'
                      }`}
                    >
                      {row.spreadPct.toFixed(3)}%
                    </td>

                    <td className="px-3 py-2 text-right tabular-nums text-[#ECE7E1] whitespace-nowrap">
                      {formatUsdCompact(row.depth1PctUsd)}
                    </td>

                    <td
                      className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${
                        row.imbalancePct >= 18
                          ? 'text-[#47A87B]'
                          : row.imbalancePct <= -18
                            ? 'text-[#D16266]'
                            : 'text-[#A19990]'
                      }`}
                    >
                      {formatPct(row.imbalancePct, 0)}
                    </td>

                    <td className="px-3 py-2">
                      <div className={`text-xs font-medium whitespace-nowrap ${getRegimeColorClass(row.analysis.regime)}`}>
                        {row.analysis.regimeLabel}
                      </div>
                      <div className="text-[11px] text-[#A19990] whitespace-nowrap">
                        {row.analysis.strategyName}
                      </div>
                    </td>

                    <td className="px-3 py-2 whitespace-nowrap">
                      <div
                        className={`text-[11.5px] font-semibold ${
                          row.execution.action === 'LONG'
                            ? 'text-[#47A87B]'
                            : row.execution.action === 'SHORT'
                              ? 'text-[#D16266]'
                              : 'text-[#A19990]'
                        }`}
                      >
                        {row.execution.action}{' '}
                        <span className="font-normal text-[10.5px] tabular-nums text-[#6E675F]">
                          {row.execution.confluenceCount}/{row.execution.totalFactors}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#A19990]" title={row.execution.htfDetail}>
                        {row.execution.orderTypeLabel} · HTF {row.execution.htfInterval}{' '}
                        <span
                          className={
                            row.execution.htfBias === 'LONG'
                              ? 'text-[#47A87B]'
                              : row.execution.htfBias === 'SHORT'
                                ? 'text-[#D16266]'
                                : 'text-[#6E675F]'
                          }
                        >
                          {row.execution.htfBias === 'LONG' ? '↑' : row.execution.htfBias === 'SHORT' ? '↓' : '·'}
                        </span>
                      </div>
                    </td>

                    <td className="py-2 pl-3 pr-5 text-right text-xs font-semibold tabular-nums text-[#ECE7E1] whitespace-nowrap">
                      {row.analysis.setupQuality}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Minimal footnote */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2A2622] px-5 py-2.5 text-[11px] text-[#6E675F]">
          <span>Binance USDT-M Futures Perpetual</span>
          <span>
            {marketCapSynced ? 'Market Cap: CoinGecko' : 'Market Cap sementara tidak tersedia'}
          </span>
        </div>
      </div>
    </div>
  );
}

function SortableTh({
  label,
  k,
  current,
  desc,
  onClick,
  className = '',
}: {
  label: string;
  k: SortKey;
  current: SortKey;
  desc: boolean;
  onClick: (k: SortKey) => void;
  className?: string;
}) {
  const active = current === k;
  return (
    <th className={`px-3 py-3 text-right ${className}`}>
      <button
        type="button"
        onClick={() => onClick(k)}
        className={`inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-[#ECE7E1] ${
          active ? 'text-[#D9A85B]' : 'text-[#A19990]'
        }`}
      >
        <span>{label}</span>
        {active &&
          (desc ? (
            <ArrowDown className="h-3 w-3 text-[#D9A85B]" />
          ) : (
            <ArrowUp className="h-3 w-3 text-[#D9A85B]" />
          ))}
      </button>
    </th>
  );
}
