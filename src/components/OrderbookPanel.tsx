import { AlertCircle } from 'lucide-react';
import type { DepthResponse } from '../types/market.ts';
import { formatPrice, formatUsdCompact } from '../lib/format.ts';

interface OrderbookPanelProps {
  depth: DepthResponse | null;
  loading: boolean;
  error: string | null;
}

export function OrderbookPanel({ depth, loading, error }: OrderbookPanelProps) {
  if (error) {
    return (
      <section className="flex h-full flex-col rounded-lg border border-[#2A2622] bg-[#181614] p-3.5">
        <h2 className="text-xs font-semibold text-[#ECE7E1]">Order Book</h2>
        <div className="mt-4 flex items-center gap-2 text-xs text-[#D16266]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      </section>
    );
  }

  if (loading && !depth) {
    return (
      <section className="flex h-full flex-col rounded-lg border border-[#2A2622] bg-[#181614] p-3.5">
        <h2 className="text-xs font-semibold text-[#ECE7E1]">Order Book</h2>
        <div className="mt-3 space-y-1.5">
          {Array.from({ length: 20 }).map((_, i) => (
            <div key={i} className="h-3.5 animate-pulse rounded bg-[#1F1C19]" />
          ))}
        </div>
      </section>
    );
  }

  if (!depth) return null;

  const { bids, asks, metrics } = depth;
  const visibleAsks = [...asks.slice(0, 12)].reverse();
  const visibleBids = bids.slice(0, 12);

  const maxLevelUsd = Math.max(
    ...visibleAsks.map((a) => a.cumulativeUsd),
    ...visibleBids.map((b) => b.cumulativeUsd),
    1,
  );

  const wallPrices = new Set([
    ...metrics.bidWalls.map((w) => w.price),
    ...metrics.askWalls.map((w) => w.price),
  ]);

  const bidSharePct = Math.max(0, Math.min(100, (metrics.imbalancePct + 100) / 2));

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-lg border border-[#2A2622] bg-[#181614]">
      <div className="flex items-center justify-between border-b border-[#2A2622] px-3.5 py-2.5">
        <h2 className="text-xs font-semibold text-[#ECE7E1]">Order Book</h2>
        <span className="text-[11px] tabular-nums text-[#A19990]">
          Spread{' '}
          <span
            className={
              metrics.spreadPct > 0.12 ? 'text-[#D16266]' : 'text-[#ECE7E1]'
            }
          >
            {metrics.spreadPct.toFixed(3)}%
          </span>
        </span>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-3 px-3.5 pb-1 pt-2.5 text-[10.5px] text-[#6E675F]">
        <span>Harga (USDT)</span>
        <span className="text-right">Ukuran ($)</span>
        <span className="text-right">Total ($)</span>
      </div>

      {/* Asks */}
      <div className="flex-1 space-y-[1.5px] px-1.5">
        {visibleAsks.map((level) => {
          const widthPct = Math.min(100, (level.cumulativeUsd / maxLevelUsd) * 100);
          const isWall = wallPrices.has(level.price);
          return (
            <div
              key={`a-${level.price}`}
              className="relative grid grid-cols-3 items-center rounded-[3px] px-2 py-[3px] text-[11.5px] tabular-nums leading-tight"
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 right-0 rounded-[2px] ${
                  isWall ? 'bg-[#D16266]/22' : 'bg-[#D16266]/10'
                }`}
                style={{ width: `${widthPct}%` }}
              />
              <span className={`relative ${isWall ? 'font-semibold text-[#D16266]' : 'text-[#D16266]'}`}>
                {formatPrice(level.price)}
                {isWall ? ' *' : ''}
              </span>
              <span className="relative text-right text-[#ECE7E1]">
                {formatUsdCompact(level.notionalUsd).replace('$', '')}
              </span>
              <span className="relative text-right text-[#A19990]">
                {formatUsdCompact(level.cumulativeUsd).replace('$', '')}
              </span>
            </div>
          );
        })}
      </div>

      {/* Mid price band */}
      <div className="my-1.5 flex items-baseline justify-between px-3.5 py-1">
        <span className="text-[17px] font-semibold tabular-nums text-[#ECE7E1]">
          {formatPrice(metrics.midPrice)}
        </span>
        <span className="text-[10.5px] tabular-nums text-[#A19990]">
          ±1% {formatUsdCompact(metrics.depth1PctUsd)}
        </span>
      </div>

      {/* Bids */}
      <div className="flex-1 space-y-[1.5px] px-1.5">
        {visibleBids.map((level) => {
          const widthPct = Math.min(100, (level.cumulativeUsd / maxLevelUsd) * 100);
          const isWall = wallPrices.has(level.price);
          return (
            <div
              key={`b-${level.price}`}
              className="relative grid grid-cols-3 items-center rounded-[3px] px-2 py-[3px] text-[11.5px] tabular-nums leading-tight"
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 right-0 rounded-[2px] ${
                  isWall ? 'bg-[#47A87B]/22' : 'bg-[#47A87B]/10'
                }`}
                style={{ width: `${widthPct}%` }}
              />
              <span className={`relative ${isWall ? 'font-semibold text-[#47A87B]' : 'text-[#47A87B]'}`}>
                {formatPrice(level.price)}
                {isWall ? ' *' : ''}
              </span>
              <span className="relative text-right text-[#ECE7E1]">
                {formatUsdCompact(level.notionalUsd).replace('$', '')}
              </span>
              <span className="relative text-right text-[#A19990]">
                {formatUsdCompact(level.cumulativeUsd).replace('$', '')}
              </span>
            </div>
          );
        })}
      </div>

      {/* Bid/Ask Ratio Footer */}
      <div className="mt-2 border-t border-[#2A2622] px-3.5 py-2.5">
        <div className="flex items-center justify-between text-[10.5px] tabular-nums">
          <span className="text-[#47A87B]">B {bidSharePct.toFixed(1)}%</span>
          <span className="text-[#D16266]">{(100 - bidSharePct).toFixed(1)}% S</span>
        </div>
        <div className="mt-1.5 flex h-[3px] w-full gap-[2px] overflow-hidden rounded-full">
          <div className="h-full bg-[#47A87B]" style={{ width: `${bidSharePct}%` }} />
          <div className="h-full bg-[#D16266]" style={{ width: `${100 - bidSharePct}%` }} />
        </div>
        <p className="mt-2 text-[10.5px] leading-snug text-[#6E675F]">
          * Tembok order besar. Cek Taker Delta untuk antisipasi spoofing.
        </p>
      </div>
    </section>
  );
}
