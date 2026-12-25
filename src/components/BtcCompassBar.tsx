import type { BtcCompass } from '../types/market.ts';
import { formatFunding, formatPct, formatPrice, formatTimeShort } from '../lib/format.ts';

interface BtcCompassBarProps {
  compass: BtcCompass | null;
  totalActivePerps: number;
  updatedAt: number | null;
  onSelectBtc: () => void;
}

export function BtcCompassBar({
  compass,
  totalActivePerps,
  updatedAt,
  onSelectBtc,
}: BtcCompassBarProps) {
  if (!compass) {
    return (
      <div className="flex h-9 w-full items-center gap-6 bg-[#161412] px-5 border-b border-[#2A2622]">
        <div className="h-3 w-48 animate-pulse rounded bg-[#26231F]" />
        <div className="h-3 w-32 animate-pulse rounded bg-[#26231F]" />
      </div>
    );
  }

  const envColor =
    compass.altEnvironment === 'CONDUSIVE'
      ? 'text-[#47A87B]'
      : compass.altEnvironment === 'RISK_OFF'
        ? 'text-[#D16266]'
        : 'text-[#D9A85B]';

  const envShort =
    compass.altEnvironment === 'CONDUSIVE'
      ? 'Alt Aman'
      : compass.altEnvironment === 'RISK_OFF'
        ? 'Waspada Dump'
        : 'BTC Volatil';

  return (
    <div className="w-full bg-[#161412] border-b border-[#2A2622]">
      <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-1.5 text-[11.5px]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <button
            type="button"
            onClick={onSelectBtc}
            className="inline-flex items-center gap-2 font-semibold text-[#ECE7E1] hover:text-[#D9A85B] transition-colors whitespace-nowrap shrink-0"
          >
            <span>BTCUSDT</span>
            <span className="font-normal text-[#6E675F]">Perp</span>
            <span className="tabular-nums font-semibold text-[#ECE7E1]">
              {formatPrice(compass.price)}
            </span>
          </button>

          <span className="tabular-nums text-[#A19990] whitespace-nowrap">
            1j{' '}
            <span className={compass.change1hPct >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'}>
              {formatPct(compass.change1hPct)}
            </span>
          </span>

          <span className="tabular-nums text-[#A19990] whitespace-nowrap">
            24j{' '}
            <span className={compass.change24hPct >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'}>
              {formatPct(compass.change24hPct)}
            </span>
          </span>

          <span className="hidden md:inline tabular-nums text-[#A19990] whitespace-nowrap">
            ADX <span className="text-[#ECE7E1]">{compass.adx14.toFixed(1)}</span>
          </span>

          <span className="hidden lg:inline tabular-nums text-[#A19990] whitespace-nowrap">
            Funding{' '}
            <span className={Math.abs(compass.fundingRatePct) >= 0.04 ? 'text-[#D9A85B]' : 'text-[#ECE7E1]'}>
              {formatFunding(compass.fundingRatePct)}
            </span>
          </span>

          <span className="hidden xl:inline text-[#A19990] whitespace-nowrap">
            {compass.regimeLabel}
          </span>
        </div>

        <div className="flex items-center gap-4 whitespace-nowrap">
          <span className={`font-medium ${envColor}`}>{envShort}</span>
          <span className="hidden sm:inline tabular-nums text-[#6E675F]">
            {totalActivePerps} kontrak
          </span>
          {updatedAt && (
            <span className="tabular-nums text-[#6E675F]">
              {formatTimeShort(updatedAt)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
