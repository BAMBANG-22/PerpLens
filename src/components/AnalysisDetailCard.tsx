import { useState } from 'react';
import { AlertTriangle, BookmarkPlus, Check, Copy } from 'lucide-react';
import type { ExecutionPlan, RegimeAnalysis, TechnicalMetrics } from '../types/market.ts';
import { formatFunding, formatPct, formatPrice, getRegimeColorClass } from '../lib/format.ts';

interface AnalysisDetailCardProps {
  symbol: string;
  markPrice: number;
  fundingRatePct: number;
  spreadPct: number | null;
  depth1PctUsd: number | null;
  metrics: TechnicalMetrics;
  analysis: RegimeAnalysis;
  execution: ExecutionPlan;
  onSaveToJournal?: () => void;
}

export function AnalysisDetailCard({
  symbol,
  markPrice,
  fundingRatePct,
  metrics,
  analysis,
  execution,
  onSaveToJournal,
}: AnalysisDetailCardProps) {
  const [accountUsd, setAccountUsd] = useState<string>('500');
  const [riskPct, setRiskPct] = useState<string>('1');
  const [copied, setCopied] = useState(false);
  const [savedJournal, setSavedJournal] = useState(false);

  const parsedEquity = Math.max(0, Number(accountUsd) || 0);
  const parsedRiskPct = Math.max(0.1, Math.min(10, Number(riskPct) || 1));
  const riskUsd = parsedEquity * (parsedRiskPct / 100);
  const stopDistPct = Math.max(0.15, execution.stopDistPct);
  const suggestedNotional = stopDistPct > 0 ? riskUsd / (stopDistPct / 100) : 0;
  const suggestedQty = execution.entryPrice > 0 ? suggestedNotional / execution.entryPrice : markPrice > 0 ? suggestedNotional / markPrice : 0;

  const isLong = execution.action === 'LONG';
  const isShort = execution.action === 'SHORT';

  const actionHeaderTone = isLong
    ? 'border-b border-[#47A87B]/25 bg-[#47A87B]/10 text-[#47A87B]'
    : isShort
      ? 'border-b border-[#D16266]/25 bg-[#D16266]/10 text-[#D16266]'
      : 'border-b border-[#2A2622] bg-[#1F1C19] text-[#ECE7E1]';

  const handleCopyPlan = async () => {
    const text =
      execution.action === 'WAIT'
        ? `${symbol} | WAIT (${execution.invalidationNote})`
        : [
            `${symbol} Perpetual — ${execution.action} (${execution.orderTypeLabel})`,
            `Entry: ${formatPrice(execution.entryPrice)}`,
            `SL: ${formatPrice(execution.stopLoss)} (-${execution.stopDistPct.toFixed(2)}%)`,
            `TP1 (1.5R): ${formatPrice(execution.tp1)} (+${execution.tp1Pct.toFixed(2)}%)`,
            `TP2 (2.5R): ${formatPrice(execution.tp2)} (+${execution.tp2Pct.toFixed(2)}%)`,
            `Konfluensi: ${execution.confluenceCount}/${execution.totalFactors} | Qty Est: ${suggestedQty >= 10 ? suggestedQty.toFixed(1) : suggestedQty.toFixed(4)}`,
          ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="space-y-4 p-3.5">
      {/* Execution Plan Callout */}
      <div className="overflow-hidden rounded-lg border border-[#2A2622] bg-[#141210]">
        <div className={`flex items-center justify-between px-3.5 py-2.5 ${actionHeaderTone}`}>
          <div className="flex items-baseline gap-2">
            <span className="text-[13px] font-semibold tracking-tight">
              {execution.action === 'LONG'
                ? 'LONG (BUY)'
                : execution.action === 'SHORT'
                  ? 'SHORT (SELL)'
                  : 'WAIT / SKIP'}
            </span>
            <span className="text-[11px] font-medium opacity-80">
              {execution.orderTypeLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopyPlan}
            title="Salin skema eksekusi"
            className="inline-flex items-center gap-1 rounded-md border border-[#2A2622] bg-[#181614] px-2 py-1 text-[10.5px] font-medium text-[#ECE7E1] transition-colors hover:border-[#D9A85B] hover:text-[#D9A85B]"
          >
            {copied ? <Check className="h-3 w-3 text-[#47A87B]" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Disalin' : 'Salin'}</span>
          </button>
        </div>

        <div className="space-y-3 p-3.5">
          {/* Strategy mode + Confluence score bar */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="text-[#A19990]">Mode Sinyal</span>
              <span className="font-medium text-[#D9A85B]">{execution.strategyModeLabel}</span>
            </div>
            <div className="flex items-center justify-between text-[10.5px] tabular-nums">
              <span className="text-[#47A87B]">Long {execution.longScore}/{execution.totalFactors}</span>
              <span className="text-[#D16266]">Short {execution.shortScore}/{execution.totalFactors}</span>
            </div>
            <div className="mt-1.5 flex h-[3px] w-full gap-[2px] overflow-hidden rounded-full bg-[#1F1C19]">
              <div
                className="h-full bg-[#47A87B]"
                style={{ width: `${(execution.longScore / execution.totalFactors) * 100}%` }}
              />
              <div
                className="h-full bg-[#D16266] ml-auto"
                style={{ width: `${(execution.shortScore / execution.totalFactors) * 100}%` }}
              />
            </div>
          </div>

          {/* Concrete levels when actionable */}
          {execution.action !== 'WAIT' ? (
            <div className="space-y-1.5 border-t border-[#2A2622] pt-2.5 text-[11.5px]">
              <MetricRow
                label={execution.orderType === 'MARKET' ? 'Entry (Market)' : 'Entry (Limit)'}
                value={formatPrice(execution.entryPrice)}
              />
              <MetricRow
                label={`Stop Loss (${execution.stopBasis})`}
                value={`${formatPrice(execution.stopLoss)} (-${execution.stopDistPct.toFixed(2)}%)`}
                valueClass="text-[#D16266]"
              />
              <MetricRow
                label="TP1 (1.5R)"
                value={`${formatPrice(execution.tp1)} (+${execution.tp1Pct.toFixed(2)}%)`}
                valueClass="text-[#47A87B]"
              />
              <MetricRow
                label="TP2 (2.5R)"
                value={`${formatPrice(execution.tp2)} (+${execution.tp2Pct.toFixed(2)}%)`}
                valueClass="text-[#47A87B]"
              />
              <MetricRow
                label="Fee Drag (RT)"
                value={`Taker ${execution.feeDragTakerR.toFixed(2)}R · Maker ${execution.feeDragMakerR.toFixed(2)}R`}
                valueClass={
                  execution.feeDragTakerR >= 0.14
                    ? 'text-[#D9A85B]'
                    : 'text-[#A19990]'
                }
              />
              <div className="pt-1 text-[11px] leading-snug text-[#ECE7E1]/85">
                {execution.exitPlanSummary}
              </div>
            </div>
          ) : (
            <p className="border-t border-[#2A2622] pt-2.5 text-[11.5px] leading-relaxed text-[#A19990]">
              {execution.invalidationNote}
            </p>
          )}

          {execution.marketOrderWarning && (
            <div className="flex items-start gap-2 rounded-md bg-[#D9A85B]/10 p-2.5 text-[11px] leading-snug text-[#D9A85B]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{execution.marketOrderWarning}</span>
            </div>
          )}

          {execution.action !== 'WAIT' && onSaveToJournal && (
            <button
              type="button"
              onClick={() => {
                onSaveToJournal();
                setSavedJournal(true);
                window.setTimeout(() => setSavedJournal(false), 2000);
              }}
              className={`flex w-full items-center justify-center gap-1.5 rounded-md border py-2 text-[11.5px] font-medium transition-colors ${
                savedJournal
                  ? 'border-[#47A87B] bg-[#47A87B]/10 text-[#47A87B]'
                  : 'border-[#2A2622] bg-[#181614] text-[#ECE7E1] hover:border-[#D9A85B] hover:text-[#D9A85B]'
              }`}
            >
              {savedJournal ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
              <span>{savedJournal ? 'Tercatat di Jurnal' : 'Catat Sinyal ke Jurnal'}</span>
            </button>
          )}

          {execution.action !== 'WAIT' && (
            <p className="text-[10.5px] leading-snug text-[#6E675F]">
              {execution.invalidationNote} Alat bantu objektif, bukan jaminan profit.
            </p>
          )}
        </div>
      </div>

      {/* Confluence Vote Matrix */}
      <div className="border-b border-[#2A2622] pb-3.5">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11.5px]">
          <span className="font-medium text-[#ECE7E1]">
            Vote {execution.totalFactors} Faktor ({execution.confluenceCount}/{execution.totalFactors})
          </span>
          <span
            className={`text-[10.5px] font-medium ${
              execution.htfBias === 'LONG'
                ? 'text-[#47A87B]'
                : execution.htfBias === 'SHORT'
                  ? 'text-[#D16266]'
                  : 'text-[#6E675F]'
            }`}
          >
            HTF {execution.htfInterval}: {execution.htfBias === 'NEUTRAL' ? 'Netral' : execution.htfBias}
          </span>
        </div>
        <div className="space-y-1.5">
          {execution.factors.map((f) => (
            <div
              key={f.label}
              title={f.detail}
              className="flex items-center justify-between gap-2 text-[11.5px]"
            >
              <span className="text-[#A19990] truncate">{f.label}</span>
              <span
                className={`text-[10.5px] font-medium shrink-0 ${
                  f.vote === 'LONG'
                    ? 'text-[#47A87B]'
                    : f.vote === 'SHORT'
                      ? 'text-[#D16266]'
                      : 'text-[#6E675F]'
                }`}
              >
                {f.vote === 'LONG' ? 'LONG' : f.vote === 'SHORT' ? 'SHORT' : 'NETRAL'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Regime & Recommended Method */}
      <div className="border-b border-[#2A2622] pb-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className={`text-xs font-semibold ${getRegimeColorClass(analysis.regime)}`}>
            {analysis.regimeLabel}
          </span>
          <span className="text-[11px] tabular-nums text-[#A19990]">
            Skor {analysis.setupQuality}
          </span>
        </div>
        <div className="mt-0.5 text-xs font-medium text-[#ECE7E1]">
          {analysis.strategyName}
        </div>
        <div className="mt-2.5 space-y-1.5 text-[11.5px]">
          <MetricRow
            label="ADX(14)"
            value={`${metrics.adx14.toFixed(1)} (+${metrics.plusDi.toFixed(0)}/-${metrics.minusDi.toFixed(0)})`}
          />
          <MetricRow label="ATR% / BBW" value={`${metrics.atrPct.toFixed(2)}% / ${metrics.bbwPct.toFixed(2)}%`} />
          <MetricRow
            label="Funding"
            value={formatFunding(fundingRatePct)}
            valueClass={Math.abs(fundingRatePct) >= 0.045 ? 'text-[#D9A85B]' : 'text-[#ECE7E1]'}
          />
          <MetricRow
            label="OI Δ%"
            value={metrics.oiChangePct === null ? '—' : formatPct(metrics.oiChangePct)}
            valueClass={
              metrics.oiChangePct === null
                ? 'text-[#6E675F]'
                : metrics.oiChangePct >= 2.5
                  ? 'text-[#47A87B]'
                  : metrics.oiChangePct <= -2.5
                    ? 'text-[#D16266]'
                    : 'text-[#ECE7E1]'
            }
          />
        </div>
      </div>

      {/* Risk Sizing Calculator */}
      <div>
        <div className="text-[11.5px] font-medium text-[#ECE7E1]">
          Ukuran Posisi ({stopDistPct.toFixed(2)}% SL)
        </div>

        <div className="mt-2 space-y-2">
          <div className="flex items-center rounded-md border border-[#2A2622] bg-[#11100F] px-3 py-1.5 focus-within:border-[#D9A85B]">
            <span className="text-[11px] text-[#A19990] shrink-0">Modal</span>
            <input
              type="number"
              min={1}
              step={50}
              value={accountUsd}
              onChange={(e) => setAccountUsd(e.target.value)}
              className="w-full bg-transparent px-2 text-right text-xs tabular-nums text-[#ECE7E1] focus:outline-none"
            />
            <span className="text-[11px] text-[#6E675F] shrink-0">USDT</span>
          </div>

          <div className="flex items-center rounded-md border border-[#2A2622] bg-[#11100F] px-3 py-1.5 focus-within:border-[#D9A85B]">
            <span className="text-[11px] text-[#A19990] shrink-0">Risiko</span>
            <input
              type="number"
              min={0.1}
              max={10}
              step={0.25}
              value={riskPct}
              onChange={(e) => setRiskPct(e.target.value)}
              className="w-full bg-transparent px-2 text-right text-xs tabular-nums text-[#ECE7E1] focus:outline-none"
            />
            <span className="text-[11px] text-[#6E675F] shrink-0">%</span>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {['0.5', '1', '1.5', '2'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setRiskPct(preset)}
              className={`rounded-md py-1.5 text-[11px] tabular-nums transition-colors ${
                riskPct === preset
                  ? 'bg-[#26231F] text-[#D9A85B] font-medium'
                  : 'bg-[#1F1C19] text-[#A19990] hover:text-[#ECE7E1]'
              }`}
            >
              {preset}%
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-1.5 text-[11.5px]">
          <MetricRow label="Maks. Rugi" value={`${riskUsd.toFixed(2)} USDT`} />
          <MetricRow
            label="Notional"
            value={`${suggestedNotional.toFixed(0)} USDT`}
            valueClass="text-[#47A87B]"
          />
          <MetricRow
            label={`Qty (${symbol.replace(/USDT$/, '')})`}
            value={suggestedQty >= 10 ? suggestedQty.toFixed(1) : suggestedQty.toFixed(4)}
          />
        </div>
      </div>
    </div>
  );
}

function MetricRow({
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
      <span className={`tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}
