import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { BacktestExitMode, BacktestResponse, Interval } from '../types/market.ts';
import { formatPrice, formatTimeShort } from '../lib/format.ts';

interface BacktestPanelProps {
  symbol: string;
  interval: Interval;
  result: BacktestResponse | null;
  loading: boolean;
  error: string | null;
  feeMode: 'taker' | 'maker';
  exitMode: BacktestExitMode;
  htfFilter: boolean;
  rrTarget: number;
  onChangeFeeMode: (mode: 'taker' | 'maker') => void;
  onChangeExitMode: (mode: BacktestExitMode) => void;
  onChangeHtfFilter: (enabled: boolean) => void;
  onChangeRrTarget: (rr: number) => void;
  onRun: () => void;
}

const RR_OPTIONS = [1.5, 2.0, 2.5];

export function BacktestPanel({
  symbol,
  interval,
  result,
  loading,
  error,
  feeMode,
  exitMode,
  htfFilter,
  rrTarget,
  onChangeFeeMode,
  onChangeExitMode,
  onChangeHtfFilter,
  onChangeRrTarget,
  onRun,
}: BacktestPanelProps) {
  const effectiveInterval =
    interval === '1m' || interval === '3m' || interval === '1d' ? '15m' : interval;
  const intervalAdjusted = effectiveInterval !== interval;

  const netColor =
    result && result.totalNetR > 0
      ? 'text-[#47A87B]'
      : result && result.totalNetR < 0
        ? 'text-[#D16266]'
        : 'text-[#ECE7E1]';

  const beatsBreakEven =
    result ? result.winrateDecidedPct >= result.breakEvenWrPct : false;

  return (
    <div className="space-y-3.5 p-3.5">
      {/* Controls */}
      <div className="space-y-2 border-b border-[#2A2622] pb-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11.5px] font-semibold text-[#ECE7E1]">
            Backtest {symbol} · {effectiveInterval}
          </div>
          <button
            type="button"
            onClick={onRun}
            disabled={loading}
            title="Jalankan ulang backtest"
            className="inline-flex items-center gap-1 rounded-md border border-[#2A2622] bg-[#11100F] px-2.5 py-1 text-[10.5px] font-medium text-[#ECE7E1] transition-colors hover:border-[#D9A85B] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin text-[#D9A85B]' : ''}`} />
            <span>Uji Ulang</span>
          </button>
        </div>

        {/* Fee Mode Toggle */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChangeFeeMode('taker')}
            className={`rounded-md py-1.5 text-[10.5px] font-medium tabular-nums transition-colors whitespace-nowrap ${
              feeMode === 'taker'
                ? 'bg-[#26231F] text-[#D9A85B]'
                : 'bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
            }`}
          >
            Taker 0.10% RT
          </button>
          <button
            type="button"
            onClick={() => onChangeFeeMode('maker')}
            className={`rounded-md py-1.5 text-[10.5px] font-medium tabular-nums transition-colors whitespace-nowrap ${
              feeMode === 'maker'
                ? 'bg-[#26231F] text-[#D9A85B]'
                : 'bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
            }`}
          >
            Maker 0.04% RT
          </button>
        </div>

        {/* Exit Mode Toggle */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onChangeExitMode('partial_be')}
            className={`rounded-md py-1.5 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
              exitMode === 'partial_be'
                ? 'bg-[#26231F] text-[#D9A85B]'
                : 'bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
            }`}
          >
            TP1+BE
          </button>
          <button
            type="button"
            onClick={() => onChangeExitMode('trailing_ema')}
            title="35% tutup di TP1 1.5R, 65% sisanya trailing EMA20"
            className={`rounded-md py-1.5 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
              exitMode === 'trailing_ema'
                ? 'bg-[#26231F] text-[#D9A85B]'
                : 'bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
            }`}
          >
            Trail EMA20
          </button>
          <button
            type="button"
            onClick={() => onChangeExitMode('fixed')}
            className={`rounded-md py-1.5 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
              exitMode === 'fixed'
                ? 'bg-[#26231F] text-[#D9A85B]'
                : 'bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
            }`}
          >
            Fixed TP
          </button>
        </div>

        {/* HTF Filter Toggle + RR Target */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onChangeHtfFilter(!htfFilter)}
            title="Filter keselarasan tren Timeframe Lebih Tinggi (HTF) untuk memangkas sinyal berlawanan arus"
            className={`rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
              htfFilter
                ? 'border-[#47A87B]/40 bg-[#47A87B]/10 text-[#47A87B]'
                : 'border-[#2A2622] bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
            }`}
          >
            HTF: {htfFilter ? 'ON' : 'OFF'}
          </button>
          <div className="grid w-40 grid-cols-3 gap-1.5">
            {RR_OPTIONS.map((rr) => (
              <button
                key={rr}
                type="button"
                onClick={() => onChangeRrTarget(rr)}
                className={`rounded-md py-1 text-[10.5px] tabular-nums transition-colors ${
                  rrTarget === rr
                    ? 'bg-[#26231F] font-medium text-[#D9A85B]'
                    : 'bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
                }`}
              >
                {rr.toFixed(1)}R
              </button>
            ))}
          </div>
        </div>

        {intervalAdjusted && (
          <p className="text-[10.5px] leading-snug text-[#D9A85B]">
            TF {interval} otomatis memakai 15m agar sampel backtest lebih bersih dari noise fee.
          </p>
        )}
      </div>

      {/* States */}
      {loading && !result && (
        <div className="py-6 text-center text-xs text-[#A19990]">
          Menguji 1000 candle historis {symbol}…
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-md bg-[#D16266]/10 p-2.5 text-[11px] leading-snug text-[#D16266]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <>
          {/* Headline Net R */}
          <div className="rounded-lg border border-[#2A2622] bg-[#141210] p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-[#A19990]">
                Hasil Net ({result.feeMode === 'maker' ? 'Maker' : 'Taker'} {result.feeRtPct.toFixed(2)}%)
              </span>
              <span className="text-[10.5px] tabular-nums text-[#6E675F]">
                {result.periodDays}h · {result.barsTested} bar
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className={`text-lg font-semibold tabular-nums ${netColor}`}>
                {result.totalNetR >= 0 ? '+' : ''}
                {result.totalNetR.toFixed(2)}R
              </span>
              <span className="text-[11px] tabular-nums text-[#A19990]">
                Gross {result.totalGrossR >= 0 ? '+' : ''}
                {result.totalGrossR.toFixed(2)}R
              </span>
            </div>

            {/* Equity Curve SVG */}
            <div className="mt-2.5">
              <EquityCurve points={result.equityCurve} />
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#6E675F]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-[2px] w-3 border-t border-dashed border-[#A19990]" />
                  Gross
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`inline-block h-[2px] w-3 ${
                      result.totalNetR >= 0 ? 'bg-[#47A87B]' : 'bg-[#D16266]'
                    }`}
                  />
                  Net (setelah fee)
                </span>
              </div>
            </div>
          </div>

          {/* Core Stats */}
          <div className="space-y-1.5 border-b border-[#2A2622] pb-3.5 text-[11.5px]">
            <StatRow
              label="Total Trade"
              value={`${result.totalTrades} (${result.wins}W / ${result.losses}L / ${result.timeouts}TO)`}
            />
            {(result.limitFills > 0 || result.limitMissed > 0) && (
              <StatRow
                label="Fill Limit Pullback"
                value={`${result.limitFills} masuk · ${result.limitMissed} batal`}
                valueClass="text-[#A19990]"
              />
            )}
            {(result.exitMode === 'partial_be' || result.exitMode === 'trailing_ema') && (
              <StatRow
                label={`TP1 (${result.tp1Rr.toFixed(1)}R) Kena`}
                value={`${result.tp1Hits}x`}
                valueClass="text-[#47A87B]"
              />
            )}
            <StatRow
              label="Winrate vs Break-Even"
              value={`${result.winrateDecidedPct.toFixed(1)}% / ${result.breakEvenWrPct.toFixed(1)}%`}
              valueClass={beatsBreakEven ? 'text-[#47A87B]' : 'text-[#D16266]'}
            />
            <StatRow
              label="Rata-rata per Trade"
              value={`${result.avgNetR >= 0 ? '+' : ''}${result.avgNetR.toFixed(3)}R`}
              valueClass={result.avgNetR >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'}
            />
            <StatRow
              label="Profit Factor (Net)"
              value={result.profitFactorNet.toFixed(2)}
              valueClass={result.profitFactorNet >= 1 ? 'text-[#47A87B]' : 'text-[#D16266]'}
            />
            <StatRow
              label="Max Drawdown"
              value={`-${result.maxDrawdownR.toFixed(2)}R`}
              valueClass="text-[#D16266]"
            />
            <StatRow
              label="Long"
              value={`${result.longStats.trades}t · ${result.longStats.winratePct.toFixed(0)}% · ${result.longStats.netR >= 0 ? '+' : ''}${result.longStats.netR.toFixed(2)}R`}
              valueClass={result.longStats.netR >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'}
            />
            <StatRow
              label="Short"
              value={`${result.shortStats.trades}t · ${result.shortStats.winratePct.toFixed(0)}% · ${result.shortStats.netR >= 0 ? '+' : ''}${result.shortStats.netR.toFixed(2)}R`}
              valueClass={result.shortStats.netR >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'}
            />
          </div>

          {/* Recent Trades */}
          <div className="space-y-2">
            <div className="text-[11.5px] font-medium text-[#ECE7E1]">
              Log Trade Terakhir ({result.recentTrades.length})
            </div>
            {result.recentTrades.length === 0 ? (
              <p className="text-[11px] text-[#6E675F]">
                Tidak ada sinyal lolos filter pada rentang candle ini.
              </p>
            ) : (
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                {result.recentTrades.map((t) => {
                  const isLong = t.action === 'LONG';
                  const outcomeColor =
                    t.outcome === 'TP'
                      ? 'text-[#47A87B]'
                      : t.outcome === 'TP1_BE'
                        ? 'text-[#D9A85B]'
                        : t.outcome === 'SL'
                          ? 'text-[#D16266]'
                          : 'text-[#A19990]';
                  const outcomeLabel = t.outcome === 'TP1_BE' ? 'TP1+BE' : t.outcome;
                  return (
                    <div
                      key={`${t.entryTime}-${t.action}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-[#141210] px-2.5 py-2 text-[10.5px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-semibold ${
                              isLong ? 'text-[#47A87B]' : 'text-[#D16266]'
                            }`}
                          >
                            {t.action}
                          </span>
                          <span className={`font-medium ${outcomeColor}`}>
                            {outcomeLabel}
                          </span>
                          <span className="tabular-nums text-[#6E675F]">
                            SL {t.stopDistPct.toFixed(2)}%
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] tabular-nums text-[#6E675F]">
                          {formatTimeShort(t.entryTime)} · {formatPrice(t.entryPrice)} → {formatPrice(t.exitPrice)}
                        </div>
                      </div>
                      <span
                        className={`font-semibold tabular-nums shrink-0 ${
                          t.netR >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'
                        }`}
                      >
                        {t.netR >= 0 ? '+' : ''}
                        {t.netR.toFixed(2)}R
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Honest Caveat */}
          <p className="border-t border-[#2A2622] pt-2.5 text-[10.5px] leading-relaxed text-[#6E675F]">
            Simulasi tanpa lookahead (HTF resampled kausal, limit pullback diuji hingga 3 candle, aturan terburuk SL lebih dulu).
            Histori gratis Binance belum mencakup wall Bid/Ask, Funding, OI, maupun slippage real-time.
          </p>
        </>
      )}
    </div>
  );
}

function EquityCurve({
  points,
}: {
  points: BacktestResponse['equityCurve'];
}) {
  const width = 260;
  const height = 84;
  const padX = 4;
  const padY = 8;

  if (points.length < 2) {
    return (
      <div className="flex h-[84px] items-center justify-center rounded bg-[#181614] text-[10.5px] text-[#6E675F]">
        Data trade belum cukup untuk kurva ekuitas.
      </div>
    );
  }

  const values = [0];
  for (const p of points) {
    values.push(p.cumGrossR, p.cumNetR);
  }
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = Math.max(0.5, maxVal - minVal);

  const toX = (idx: number) =>
    padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
  const toY = (val: number) =>
    padY + ((maxVal - val) / range) * (height - padY * 2);

  const grossPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.cumGrossR).toFixed(1)}`)
    .join(' ');
  const netPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.cumNetR).toFixed(1)}`)
    .join(' ');

  const zeroY = toY(0);
  const finalNet = points[points.length - 1].cumNetR;
  const netStroke = finalNet >= 0 ? '#47A87B' : '#D16266';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[84px] w-full rounded bg-[#181614]"
      role="img"
      aria-label="Kurva ekuitas backtest Gross vs Net"
    >
      <line
        x1={padX}
        x2={width - padX}
        y1={zeroY}
        y2={zeroY}
        stroke="#2A2622"
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <path
        d={grossPath}
        fill="none"
        stroke="#A19990"
        strokeWidth="1.25"
        strokeDasharray="3 2"
      />
      <path d={netPath} fill="none" stroke={netStroke} strokeWidth="1.75" />
    </svg>
  );
}

function StatRow({
  label,
  value,
  valueClass = 'text-[#ECE7E1]',
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[#A19990]">{label}</span>
      <span className={`tabular-nums text-right ${valueClass}`}>{value}</span>
    </div>
  );
}
