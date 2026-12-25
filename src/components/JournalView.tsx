import { useMemo, useState } from 'react';
import { Download, RefreshCw, Trash2 } from 'lucide-react';
import type { JournalStatus, SignalJournalEntry } from '../types/market.ts';
import { exportJournalCsv } from '../lib/journal.ts';
import { formatFunding, formatPct, formatPrice, formatTimeShort } from '../lib/format.ts';

interface JournalViewProps {
  entries: SignalJournalEntry[];
  evaluating: boolean;
  evalError: string | null;
  autoLogEnabled: boolean;
  syncedEmail?: string | null;
  onToggleAutoLog: () => void;
  onEvaluateOpen: () => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onSelectPair: (symbol: string) => void;
}

type StatusFilter = 'ALL' | JournalStatus;

export function JournalView({
  entries,
  evaluating,
  evalError,
  autoLogEnabled,
  syncedEmail,
  onToggleAutoLog,
  onEvaluateOpen,
  onDeleteEntry,
  onClearAll,
  onSelectPair,
}: JournalViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [confirmClear, setConfirmClear] = useState(false);

  const stats = useMemo(() => {
    const open = entries.filter((e) => e.status === 'OPEN').length;
    const closed = entries.filter((e) => e.status !== 'OPEN' && e.status !== 'EXPIRED');
    const tp2 = closed.filter((e) => e.status === 'TP2').length;
    const tp1Be = closed.filter((e) => e.status === 'TP1_BE').length;
    const sl = closed.filter((e) => e.status === 'SL').length;
    const wins = tp2 + tp1Be;
    const wr = closed.length > 0 ? (wins / closed.length) * 100 : 0;
    const netR = closed.reduce((acc, e) => acc + (e.netR ?? 0), 0);
    const avgNetR = closed.length > 0 ? netR / closed.length : 0;

    // Live-only factor comparison (only computed over closed trades)
    const oiAligned = closed.filter((e) => e.oiChangePct !== null && e.oiChangePct >= 1.2);
    const obAligned = closed.filter((e) =>
      e.action === 'LONG' ? e.imbalancePct >= 10 : e.imbalancePct <= -10,
    );
    const btcClean = closed.filter((e) => e.btcEnvironment === 'CONDUSIVE');
    const calcBucket = (arr: SignalJournalEntry[]) => {
      if (arr.length === 0) return { n: 0, wr: 0, netR: 0 };
      const w = arr.filter((e) => e.status === 'TP2' || e.status === 'TP1_BE').length;
      return {
        n: arr.length,
        wr: (w / arr.length) * 100,
        netR: arr.reduce((a, b) => a + (b.netR ?? 0), 0),
      };
    };

    return {
      total: entries.length,
      open,
      closedCount: closed.length,
      tp2,
      tp1Be,
      sl,
      wr,
      netR,
      avgNetR,
      oiAligned: calcBucket(oiAligned),
      obAligned: calcBucket(obAligned),
      btcClean: calcBucket(btcClean),
    };
  }, [entries]);

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return entries;
    return entries.filter((e) => e.status === statusFilter);
  }, [entries, statusFilter]);

  return (
    <div className="bg-[#11100F] px-3 py-4 sm:px-5">
      <div className="mx-auto max-w-[1440px] space-y-3.5">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <KpiCell label="Total Sinyal" value={String(stats.total)} />
          <KpiCell label="Open" value={String(stats.open)} valueClass="text-[#D9A85B]" />
          <KpiCell
            label="Selesai (TP2 / TP1+BE / SL)"
            value={`${stats.tp2} / ${stats.tp1Be} / ${stats.sl}`}
          />
          <KpiCell
            label="Winrate Real"
            value={stats.closedCount > 0 ? `${stats.wr.toFixed(1)}%` : '—'}
            valueClass={
              stats.closedCount === 0
                ? 'text-[#A19990]'
                : stats.wr >= 45
                  ? 'text-[#47A87B]'
                  : 'text-[#D16266]'
            }
          />
          <KpiCell
            label="Total Net R"
            value={
              stats.closedCount > 0
                ? `${stats.netR >= 0 ? '+' : ''}${stats.netR.toFixed(2)}R`
                : '—'
            }
            valueClass={
              stats.closedCount === 0
                ? 'text-[#A19990]'
                : stats.netR >= 0
                  ? 'text-[#47A87B]'
                  : 'text-[#D16266]'
            }
          />
          <KpiCell
            label="Rata-rata / Trade"
            value={
              stats.closedCount > 0
                ? `${stats.avgNetR >= 0 ? '+' : ''}${stats.avgNetR.toFixed(3)}R`
                : '—'
            }
            valueClass={
              stats.closedCount === 0
                ? 'text-[#A19990]'
                : stats.avgNetR >= 0
                  ? 'text-[#47A87B]'
                  : 'text-[#D16266]'
            }
          />
        </div>

        {/* Live-only factor tracker strip */}
        <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#2A2622] bg-[#181614] p-3 text-[11.5px] sm:grid-cols-3">
          <FactorBucket label="OI Δ ≥ +1.2% saat entry" bucket={stats.oiAligned} />
          <FactorBucket label="Orderbook ±1% searah" bucket={stats.obAligned} />
          <FactorBucket label="BTC Kondusif saat entry" bucket={stats.btcClean} />
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#2A2622] bg-[#181614] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {(['ALL', 'OPEN', 'TP2', 'TP1_BE', 'SL'] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-[#26231F] text-[#D9A85B]'
                    : 'text-[#A19990] hover:text-[#ECE7E1]'
                }`}
              >
                {st === 'ALL' ? 'Semua' : st === 'TP1_BE' ? 'TP1+BE' : st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleAutoLog}
              title="Otomatis mencatat sinyal LONG/SHORT baru dari hasil scan Markets tanpa duplikat (skip jika masih OPEN atau belum lewat jeda cooldown TF)."
              className={`rounded-md border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                autoLogEnabled
                  ? 'border-[#47A87B]/50 bg-[#47A87B]/10 text-[#47A87B]'
                  : 'border-[#2A2622] bg-[#11100F] text-[#A19990] hover:text-[#ECE7E1]'
              }`}
            >
              Auto-Log: {autoLogEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={onEvaluateOpen}
              disabled={evaluating || stats.open === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#D9A85B] px-3 py-1.5 text-[11.5px] font-semibold text-[#141210] transition-colors hover:bg-[#E4B76E] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3 w-3 ${evaluating ? 'animate-spin' : ''}`} />
              <span>Evaluasi dari Binance ({stats.open})</span>
            </button>

            <button
              type="button"
              onClick={() => exportJournalCsv(entries)}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1 rounded-md border border-[#2A2622] bg-[#11100F] px-2.5 py-1.5 text-[11.5px] text-[#ECE7E1] transition-colors hover:border-[#D9A85B] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="h-3 w-3" />
              <span>CSV</span>
            </button>

            {entries.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="rounded-md border border-[#2A2622] bg-[#11100F] px-2.5 py-1.5 text-[11.5px] text-[#A19990] transition-colors hover:text-[#D16266] whitespace-nowrap shrink-0"
              >
                Hapus Semua
              </button>
            )}
            {confirmClear && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="rounded-md bg-[#D16266] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#141210] whitespace-nowrap shrink-0"
                >
                  Konfirmasi Hapus
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-md bg-[#26231F] px-2.5 py-1.5 text-[11.5px] text-[#ECE7E1] whitespace-nowrap shrink-0"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        </div>

        {evalError && (
          <div className="rounded-lg border border-[#D16266]/40 bg-[#D16266]/10 px-3.5 py-2.5 text-xs text-[#D16266]">
            {evalError}
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto rounded-lg border border-[#2A2622] bg-[#181614]">
          {filtered.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-[#A19990]">
              Belum ada sinyal tercatat. Buka tab <span className="text-[#ECE7E1] font-medium">Terminal → Analisis</span> lalu klik{' '}
              <span className="text-[#D9A85B] font-medium">Catat Sinyal ke Jurnal</span> pada setup LONG atau SHORT.
            </div>
          ) : (
            <table className="w-full min-w-[920px] border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#2A2622] text-[11px] font-medium text-[#A19990]">
                  <th className="px-3.5 py-3">Waktu</th>
                  <th className="px-3.5 py-3">Pair / TF</th>
                  <th className="px-3.5 py-3">Arah &amp; Mode</th>
                  <th className="px-3.5 py-3 text-right">Entry</th>
                  <th className="px-3.5 py-3 text-right">SL</th>
                  <th className="px-3.5 py-3 text-right">TP1 / TP2</th>
                  <th className="px-3.5 py-3 text-right">Funding / OI</th>
                  <th className="px-3.5 py-3 text-right">OB ±1% / BTC</th>
                  <th className="px-3.5 py-3 text-center">Status</th>
                  <th className="px-3.5 py-3 text-right">Net R</th>
                  <th className="px-2.5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A2622]/60">
                {filtered.map((e) => {
                  const statusColor =
                    e.status === 'TP2'
                      ? 'text-[#47A87B]'
                      : e.status === 'TP1_BE'
                        ? 'text-[#D9A85B]'
                        : e.status === 'SL'
                          ? 'text-[#D16266]'
                          : 'text-[#A19990]';
                  const statusLabel = e.status === 'TP1_BE' ? 'TP1+BE' : e.status;
                  return (
                    <tr key={e.id} className="hover:bg-[#1F1C19]/80 transition-colors">
                      <td className="px-3.5 py-2.5 text-[11px] tabular-nums text-[#A19990] whitespace-nowrap">
                        {formatTimeShort(e.recordedAt)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectPair(e.symbol)}
                          className="font-semibold text-[#ECE7E1] hover:text-[#D9A85B] transition-colors"
                        >
                          {e.symbol}
                        </button>
                        <span className="ml-1.5 text-[10.5px] tabular-nums text-[#6E675F]">
                          {e.interval}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            e.action === 'LONG' ? 'text-[#47A87B]' : 'text-[#D16266]'
                          }`}
                        >
                          {e.action}
                        </span>
                        <span className="ml-1.5 text-[11px] text-[#A19990]">
                          {e.strategyMode} · {e.feeMode === 'maker' ? 'M' : 'T'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-[#ECE7E1]">
                        {formatPrice(e.entryPrice)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-[#D16266]">
                        {formatPrice(e.stopLoss)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-[#47A87B] whitespace-nowrap">
                        {formatPrice(e.tp1)} / {formatPrice(e.tp2)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right text-[11px] tabular-nums text-[#A19990] whitespace-nowrap">
                        {formatFunding(e.fundingRatePct)} / {e.oiChangePct === null ? '—' : formatPct(e.oiChangePct)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right text-[11px] tabular-nums text-[#A19990] whitespace-nowrap">
                        {e.imbalancePct >= 0 ? '+' : ''}
                        {e.imbalancePct.toFixed(0)}% / {e.btcEnvironment === 'CONDUSIVE' ? 'OK' : e.btcEnvironment === 'CAUTION' ? 'VOL' : 'OFF'}
                      </td>
                      <td className={`px-3.5 py-2.5 text-center font-medium whitespace-nowrap ${statusColor}`}>
                        {statusLabel}
                      </td>
                      <td
                        className={`px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                          e.netR === null
                            ? 'text-[#6E675F]'
                            : e.netR >= 0
                              ? 'text-[#47A87B]'
                              : 'text-[#D16266]'
                        }`}
                      >
                        {e.netR === null ? '—' : `${e.netR >= 0 ? '+' : ''}${e.netR.toFixed(2)}R`}
                      </td>
                      <td className="px-2.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(e.id)}
                          title="Hapus sinyal"
                          className="text-[#6E675F] hover:text-[#D16266] transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-[#6E675F]">
          {syncedEmail ? (
            <>
              Jurnal, watchlist, dan preferensi tersinkron real-time ke cloud untuk akun{' '}
              <span className="text-[#ECE7E1]">{syncedEmail}</span> antar laptop dan HP.{' '}
            </>
          ) : (
            <>
              Jurnal tersimpan lokal di browser ini. Klik{' '}
              <span className="text-[#D9A85B]">Masuk Google</span> di kanan atas untuk sinkronisasi
              otomatis antar laptop dan HP.{' '}
            </>
          )}
          Saat <span className="text-[#ECE7E1]">Auto-Log: ON</span>, sinyal{' '}
          <span className="text-[#47A87B]">LONG</span>/<span className="text-[#D16266]">SHORT</span>{' '}
          baru dari hasil scan <span className="text-[#ECE7E1]">Markets</span> otomatis dicatat tanpa
          duplikat (lewati jika masih ada sinyal OPEN pada pair+TF yang sama atau belum lewat
          cooldown: 30m untuk 5m, 1j untuk 15m, 3j untuk 1h). Gunakan{' '}
          <span className="text-[#ECE7E1]">CSV</span> untuk cadangan.
        </p>
      </div>
    </div>
  );
}

function KpiCell({
  label,
  value,
  valueClass = 'text-[#ECE7E1]',
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-lg border border-[#2A2622] bg-[#181614] px-3.5 py-3">
      <div className="text-[11px] text-[#A19990]">{label}</div>
      <div className={`mt-1 text-[15px] font-semibold tabular-nums ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}

function FactorBucket({
  label,
  bucket,
}: {
  label: string;
  bucket: { n: number; wr: number; netR: number };
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-2 py-1">
      <span className="text-[#A19990]">{label}</span>
      <span className="tabular-nums text-[#ECE7E1]">
        {bucket.n === 0
          ? '0 trade'
          : `${bucket.n}t · ${bucket.wr.toFixed(0)}% · ${bucket.netR >= 0 ? '+' : ''}${bucket.netR.toFixed(2)}R`}
      </span>
    </div>
  );
}
