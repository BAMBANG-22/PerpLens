import { useEffect, useRef, useState } from 'react';
import { Vela, createTheme } from '@luxalgo/vela';
import { AlertCircle, Trash2 } from 'lucide-react';
import type { DepthResponse, Interval, KlinesResponse } from '../types/market.ts';
import { formatPct, formatPrice, formatUsdCompact } from '../lib/format.ts';

interface VelaChartPanelProps {
  klines: KlinesResponse | null;
  depth: DepthResponse | null;
  interval: Interval;
  onChangeInterval: (iv: Interval) => void;
  loading: boolean;
  error: string | null;
}

interface OverlayState {
  vwap: boolean;
  ema20: boolean;
  bb: boolean;
  walls: boolean;
  levels: boolean;
  plan: boolean;
}

interface IndicatorHandleLike {
  setVisible: (visible: boolean) => void;
}

const CHART_TIMEFRAMES: Interval[] = ['1m', '5m', '15m', '1h', '4h'];

// Warm obsidian chart palette matching terminal surfaces
const warmVelaTheme = createTheme({
  base: 'dark',
  colors: {
    background: '#151311',
    text: '#ECE7E1',
    grid: '#23201D',
    border: '#2A2622',
    up: '#47A87B',
    down: '#D16266',
    accent: '#D9A85B',
  },
});

export function VelaChartPanel({
  klines,
  depth,
  interval,
  onChangeInterval,
  loading,
  error,
}: VelaChartPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<Vela | null>(null);
  const mountedKeyRef = useRef<string>('');
  const indicatorRefs = useRef<{
    vwap: IndicatorHandleLike | null;
    ema20: IndicatorHandleLike | null;
    bb: IndicatorHandleLike | null;
  }>({ vwap: null, ema20: null, bb: null });
  const autoDrawingIdsRef = useRef<string[]>([]);

  const [autoRegime, setAutoRegime] = useState(true);
  const [overlays, setOverlays] = useState<OverlayState>({
    vwap: true,
    ema20: true,
    bb: false,
    walls: true,
    levels: false,
    plan: true,
  });
  const [chartError, setChartError] = useState<string | null>(null);

  useEffect(() => {
    if (!autoRegime || !klines) return;
    const reg = klines.analysis.regime;
    if (reg === 'STRONG_TREND_UP' || reg === 'STRONG_TREND_DOWN') {
      setOverlays({ vwap: true, ema20: true, bb: false, walls: true, levels: false, plan: true });
    } else if (reg === 'VOLATILITY_SQUEEZE') {
      setOverlays({ vwap: false, ema20: false, bb: true, walls: true, levels: true, plan: true });
    } else {
      setOverlays({ vwap: true, ema20: false, bb: false, walls: true, levels: true, plan: true });
    }
  }, [autoRegime, klines?.symbol, klines?.interval, klines?.analysis.regime]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !klines || klines.bars.length === 0) return;

    const key = `${klines.symbol}:${klines.interval}`;
    if (chartRef.current && mountedKeyRef.current === key) {
      return;
    }

    if (chartRef.current) {
      try {
        chartRef.current.destroy();
      } catch {
        // ignore teardown errors
      }
      chartRef.current = null;
      indicatorRefs.current = { vwap: null, ema20: null, bb: null };
      autoDrawingIdsRef.current = [];
    }

    el.innerHTML = '';
    setChartError(null);

    try {
      const ohlcv = klines.bars.map((b) => ({
        time: b.time,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
        volume: b.volume,
      }));

      const chart = new Vela(el, {
        data: ohlcv,
        timeframe: klines.interval,
        theme: warmVelaTheme,
        upColor: '#47A87B',
        downColor: '#D16266',
        currentPriceLine: true,
        volume: true,
        nativeBackend: 'auto',
        drawings: {
          tools: [
            'trendline',
            'ray',
            'hline',
            'extendedline',
            'box',
            'fibretracement',
            'position',
            'fairvaluegap',
            'orderblock',
            'liquidity',
            'datepricerange',
            'text',
          ],
        },
      });

      chartRef.current = chart;
      mountedKeyRef.current = key;

      void chart
        .ready()
        .then(async () => {
          if (chartRef.current !== chart) return;
          try {
            const avail = await chart.availableNativeIndicators();
            const availSet = new Set(avail.map((item) => item.type));

            if (availSet.has('vwap')) {
              indicatorRefs.current.vwap = chart.addNativeIndicator('vwap');
              indicatorRefs.current.vwap?.setVisible(overlays.vwap);
            }
            if (availSet.has('moving-average')) {
              indicatorRefs.current.ema20 = chart.addNativeIndicator('moving-average', {
                inputs: { maType: 'EMA', length: 20 },
              });
              indicatorRefs.current.ema20?.setVisible(overlays.ema20);
            }
            if (availSet.has('bollinger-bands')) {
              indicatorRefs.current.bb = chart.addNativeIndicator('bollinger-bands');
              indicatorRefs.current.bb?.setVisible(overlays.bb);
            }
          } catch {
            // fail-soft
          }
        })
        .catch(() => {
          setChartError('Chart Vela gagal dimuat pada browser ini.');
        });
    } catch {
      setChartError('Renderer chart Vela tidak dapat diinisialisasi.');
    }

    const handleResize = () => {
      try {
        chartRef.current?.resize();
      } catch {
        // ignore
      }
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klines?.symbol, klines?.interval]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        try {
          chartRef.current.destroy();
        } catch {
          // ignore
        }
        chartRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    indicatorRefs.current.vwap?.setVisible(overlays.vwap);
    indicatorRefs.current.ema20?.setVisible(overlays.ema20);
    indicatorRefs.current.bb?.setVisible(overlays.bb);
  }, [overlays.vwap, overlays.ema20, overlays.bb]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !klines || klines.bars.length === 0) return;

    const timer = window.setTimeout(() => {
      try {
        const d = chart.drawings;
        for (const id of autoDrawingIdsRef.current) {
          try {
            d.remove(id);
          } catch {
            // ignore
          }
        }
        autoDrawingIdsRef.current = [];

        if (!d.supported) return;

        const lastBar = klines.bars[klines.bars.length - 1];
        const anchorTime = lastBar.time;
        const added: string[] = [];

        if (overlays.levels) {
          if (klines.metrics.rangeHigh > 0) {
            const hi = d.add('hline', {
              anchors: [{ time: anchorTime, price: klines.metrics.rangeHigh }],
              style: { lineColor: '#D9A85B', lineWidth: 1, lineStyle: 'dashed' },
              text: {
                value: `High ${formatPrice(klines.metrics.rangeHigh)}`,
                size: 'small',
                hAlign: 'right',
                vAlign: 'top',
              },
            });
            if (hi) added.push(hi.id);
          }

          if (klines.metrics.rangeLow > 0) {
            const lo = d.add('hline', {
              anchors: [{ time: anchorTime, price: klines.metrics.rangeLow }],
              style: { lineColor: '#A19990', lineWidth: 1, lineStyle: 'dashed' },
              text: {
                value: `Low ${formatPrice(klines.metrics.rangeLow)}`,
                size: 'small',
                hAlign: 'right',
                vAlign: 'bottom',
              },
            });
            if (lo) added.push(lo.id);
          }
        }

        if (overlays.walls && depth) {
          for (const w of depth.metrics.askWalls.slice(0, 2)) {
            const dw = d.add('hline', {
              anchors: [{ time: anchorTime, price: w.price }],
              style: { lineColor: '#D16266', lineWidth: 1, lineStyle: 'dotted' },
              text: {
                value: `Ask ${formatUsdCompact(w.notionalUsd)}`,
                size: 'small',
                hAlign: 'left',
                vAlign: 'top',
              },
            });
            if (dw) added.push(dw.id);
          }

          for (const w of depth.metrics.bidWalls.slice(0, 2)) {
            const dw = d.add('hline', {
              anchors: [{ time: anchorTime, price: w.price }],
              style: { lineColor: '#47A87B', lineWidth: 1, lineStyle: 'dotted' },
              text: {
                value: `Bid ${formatUsdCompact(w.notionalUsd)}`,
                size: 'small',
                hAlign: 'left',
                vAlign: 'bottom',
              },
            });
            if (dw) added.push(dw.id);
          }
        }

        if (overlays.plan && klines.execution && klines.execution.action !== 'WAIT') {
          const ex = klines.execution;
          const entryLine = d.add('hline', {
            anchors: [{ time: anchorTime, price: ex.entryPrice }],
            style: { lineColor: '#D9A85B', lineWidth: 1, lineStyle: 'solid' },
            text: {
              value: `${ex.action} ${formatPrice(ex.entryPrice)}`,
              size: 'small',
              hAlign: 'right',
              vAlign: 'top',
            },
          });
          if (entryLine) added.push(entryLine.id);

          const slLine = d.add('hline', {
            anchors: [{ time: anchorTime, price: ex.stopLoss }],
            style: { lineColor: '#D16266', lineWidth: 1, lineStyle: 'dashed' },
            text: {
              value: `SL ${formatPrice(ex.stopLoss)}`,
              size: 'small',
              hAlign: 'right',
              vAlign: 'bottom',
            },
          });
          if (slLine) added.push(slLine.id);

          const tp1Line = d.add('hline', {
            anchors: [{ time: anchorTime, price: ex.tp1 }],
            style: { lineColor: '#47A87B', lineWidth: 1, lineStyle: 'dashed' },
            text: {
              value: `TP1 ${formatPrice(ex.tp1)}`,
              size: 'small',
              hAlign: 'right',
              vAlign: 'top',
            },
          });
          if (tp1Line) added.push(tp1Line.id);

          const tp2Line = d.add('hline', {
            anchors: [{ time: anchorTime, price: ex.tp2 }],
            style: { lineColor: '#47A87B', lineWidth: 1, lineStyle: 'dotted' },
            text: {
              value: `TP2 ${formatPrice(ex.tp2)}`,
              size: 'small',
              hAlign: 'right',
              vAlign: 'top',
            },
          });
          if (tp2Line) added.push(tp2Line.id);
        }

        autoDrawingIdsRef.current = added;
      } catch {
        // ignore
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [klines, depth, overlays.levels, overlays.walls, overlays.plan]);

  const handleClearManualDrawings = () => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      const autoSet = new Set(autoDrawingIdsRef.current);
      const doc = chart.drawings.toJSON();
      for (const item of doc.drawings) {
        if (item.id && !autoSet.has(item.id)) {
          chart.drawings.remove(item.id);
        }
      }
    } catch {
      // ignore
    }
  };

  const toggleOverlay = (key: keyof OverlayState) => {
    setAutoRegime(false);
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const recentBars = klines?.bars.slice(-48) ?? [];
  const maxAbsDelta = Math.max(...recentBars.map((b) => Math.abs(b.takerDelta)), 1);

  const oiPoints = klines?.oiHistory ?? [];
  const oiValues = oiPoints.map((p) => (p.oiUsd > 0 ? p.oiUsd : p.oi));
  const minOi = oiValues.length > 0 ? Math.min(...oiValues) : 0;
  const maxOi = oiValues.length > 0 ? Math.max(...oiValues) : 1;
  const oiSpan = Math.max(maxOi - minOi, 1);

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-lg border border-[#2A2622] bg-[#181614]">
      {/* Chart toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2622] px-4 py-2">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            {CHART_TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onChangeInterval(tf)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                  interval === tf
                    ? 'bg-[#26231F] text-[#D9A85B]'
                    : 'text-[#A19990] hover:text-[#ECE7E1]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <div className="h-3.5 w-px bg-[#2A2622]" aria-hidden="true" />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setAutoRegime((v) => !v)}
              className={`text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                autoRegime ? 'text-[#D9A85B]' : 'text-[#A19990] hover:text-[#ECE7E1]'
              }`}
            >
              Auto
            </button>

            {(
              [
                { key: 'plan', label: 'Plan' },
                { key: 'vwap', label: 'VWAP' },
                { key: 'ema20', label: 'EMA20' },
                { key: 'bb', label: 'BOLL' },
                { key: 'walls', label: 'Walls' },
                { key: 'levels', label: 'H/L' },
              ] as Array<{ key: keyof OverlayState; label: string }>
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleOverlay(item.key)}
                className={`text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                  overlays[item.key]
                    ? 'font-medium text-[#ECE7E1]'
                    : 'text-[#6E675F] hover:text-[#A19990]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleClearManualDrawings}
          title="Hapus gambar manual"
          className="inline-flex items-center gap-1 text-[11px] text-[#6E675F] hover:text-[#ECE7E1] transition-colors whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-3 w-3" />
          <span className="hidden sm:inline">Bersihkan</span>
        </button>
      </div>

      {/* Main Vela Chart Canvas */}
      <div className="relative h-[460px] w-full flex-1 bg-[#151311] lg:min-h-[500px]">
        {(error || chartError) && (
          <div className="flex h-full items-center justify-center gap-2 p-6 text-xs text-[#D16266]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error || chartError}</span>
          </div>
        )}

        {!error && !chartError && loading && !klines && (
          <div className="flex h-full items-center justify-center text-xs text-[#A19990]">
            Memuat chart…
          </div>
        )}

        <div
          ref={containerRef}
          className={`h-full w-full ${error || chartError ? 'hidden' : 'block'}`}
        />
      </div>

      {/* Attached Taker Delta & OI strip */}
      <div className="grid grid-cols-1 gap-4 border-t border-[#2A2622] bg-[#181614] px-4 py-3 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#A19990]">Taker Delta</span>
            {klines && (
              <span
                className={`tabular-nums ${
                  klines.metrics.takerBuyRatioPct >= 52
                    ? 'text-[#47A87B]'
                    : klines.metrics.takerBuyRatioPct <= 48
                      ? 'text-[#D16266]'
                      : 'text-[#A19990]'
                }`}
              >
                Buy {klines.metrics.takerBuyRatioPct.toFixed(1)}%
              </span>
            )}
          </div>
          <div className="mt-1.5 flex h-10 items-center gap-[1.5px]">
            {recentBars.map((b) => {
              const heightPct = Math.max(8, (Math.abs(b.takerDelta) / maxAbsDelta) * 100);
              const positive = b.takerDelta >= 0;
              return (
                <div
                  key={b.time}
                  title={`Delta ${formatUsdCompact(b.takerDelta)}`}
                  className="relative h-full flex-1"
                >
                  <div
                    className={`absolute inset-x-0 rounded-[1px] ${
                      positive ? 'bg-[#47A87B]/85' : 'bg-[#D16266]/85'
                    }`}
                    style={
                      positive
                        ? { bottom: '50%', height: `${heightPct / 2}%` }
                        : { top: '50%', height: `${heightPct / 2}%` }
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#A19990]">Open Interest</span>
            {klines && (
              <span
                className={`tabular-nums ${
                  klines.metrics.oiChangePct === null
                    ? 'text-[#6E675F]'
                    : klines.metrics.oiChangePct >= 0
                      ? 'text-[#47A87B]'
                      : 'text-[#D16266]'
                }`}
              >
                {klines.metrics.oiChangePct === null
                  ? '—'
                  : formatPct(klines.metrics.oiChangePct)}
              </span>
            )}
          </div>
          {oiPoints.length >= 2 ? (
            <div className="mt-1.5 h-10 w-full">
              <svg viewBox="0 0 240 40" preserveAspectRatio="none" className="h-full w-full">
                <polyline
                  fill="none"
                  stroke="#D9A85B"
                  strokeWidth="1.5"
                  points={oiValues
                    .map((val, idx) => {
                      const x = (idx / (oiValues.length - 1)) * 240;
                      const y = 36 - ((val - minOi) / oiSpan) * 32;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
              </svg>
            </div>
          ) : (
            <div className="mt-1.5 flex h-10 items-center text-[11px] text-[#6E675F]">
              OI tidak tersedia di {interval}
            </div>
          )}
        </div>
      </div>

      {/* Required Apache-2.0 Attribution */}
      <div className="flex items-center justify-end border-t border-[#2A2622]/70 px-4 py-1.5 text-[10px] text-[#6E675F]">
        <a
          href="https://github.com/LuxAlgo/Vela"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[#A19990] transition-colors"
        >
          Chart by Vela
        </a>
      </div>
    </section>
  );
}
