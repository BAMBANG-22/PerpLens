import type { Interval, ScannerRow, SignalJournalEntry } from '../types/market.ts';

const STORAGE_KEY = 'perplens_signal_journal_v1';
const AUTO_LOG_KEY = 'perplens_auto_log_v1';

export function loadAutoLogEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(AUTO_LOG_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveAutoLogEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_LOG_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
}

export function getAutoLogCooldownMs(interval: Interval): number {
  switch (interval) {
    case '1m':
    case '3m':
    case '5m':
      return 30 * 60_000;
    case '15m':
      return 60 * 60_000;
    case '30m':
      return 90 * 60_000;
    case '1h':
      return 3 * 60 * 60_000;
    case '4h':
      return 8 * 60 * 60_000;
    case '1d':
      return 24 * 60 * 60_000;
    default:
      return 60 * 60_000;
  }
}

export function collectAutoLogEntries(params: {
  existing: SignalJournalEntry[];
  pairs: ScannerRow[];
  interval: Interval;
  btcEnvironment: 'CONDUSIVE' | 'CAUTION' | 'RISK_OFF';
  now?: number;
}): SignalJournalEntry[] {
  const { existing, pairs, interval, btcEnvironment } = params;
  const now = params.now ?? Date.now();
  const cooldownMs = getAutoLogCooldownMs(interval);
  const added: SignalJournalEntry[] = [];

  for (const row of pairs) {
    const ex = row.execution;
    if (ex.action !== 'LONG' && ex.action !== 'SHORT') continue;

    // Anti-duplicate: skip if same symbol+interval already has an OPEN trade or logged within cooldown
    const hasConflict = [...added, ...existing].some((e) => {
      if (e.symbol !== row.symbol || e.interval !== interval) return false;
      if (e.status === 'OPEN') return true;
      return now - e.recordedAt < cooldownMs;
    });
    if (hasConflict) continue;

    added.push({
      id: `${row.symbol}-${interval}-${now}-${added.length}`,
      symbol: row.symbol,
      interval,
      action: ex.action,
      orderType: ex.orderType,
      strategyMode: ex.strategyMode,
      regime: row.analysis.regime,
      regimeLabel: row.analysis.regimeLabel,
      entryPrice: ex.entryPrice,
      stopLoss: ex.stopLoss,
      tp1: ex.tp1,
      tp2: ex.tp2,
      stopDistPct: ex.stopDistPct,
      rr1: ex.rr1,
      rr2: ex.rr2,
      feeMode: ex.marketOrderAllowed ? 'taker' : 'maker',
      confluenceCount: ex.confluenceCount,
      totalFactors: ex.totalFactors,
      fundingRatePct: row.fundingRatePct,
      oiChangePct: row.metrics.oiChangePct,
      imbalancePct: row.imbalancePct,
      spreadPct: row.spreadPct,
      btcEnvironment,
      recordedAt: now,
      status: 'OPEN',
      hitTp1: false,
      exitPrice: null,
      exitTime: null,
      netR: null,
      lastEvaluatedAt: null,
      note: 'Auto-Log',
    });
  }

  return added;
}

export function loadJournal(): SignalJournalEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is SignalJournalEntry =>
        Boolean(x) &&
        typeof x === 'object' &&
        typeof (x as SignalJournalEntry).id === 'string' &&
        typeof (x as SignalJournalEntry).symbol === 'string' &&
        ((x as SignalJournalEntry).action === 'LONG' || (x as SignalJournalEntry).action === 'SHORT') &&
        Number.isFinite((x as SignalJournalEntry).entryPrice) &&
        Number.isFinite((x as SignalJournalEntry).recordedAt),
    );
  } catch {
    return [];
  }
}

export function saveJournal(entries: SignalJournalEntry[]): void {
  try {
    // Cap at 500 entries to stay well within localStorage quota
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 500)));
  } catch {
    // ignore storage quota errors
  }
}

function csvCell(val: string | number | boolean | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportJournalCsv(entries: SignalJournalEntry[]): void {
  const headers = [
    'id',
    'recordedAtIso',
    'symbol',
    'interval',
    'action',
    'orderType',
    'strategyMode',
    'regime',
    'feeMode',
    'entryPrice',
    'stopLoss',
    'tp1',
    'tp2',
    'stopDistPct',
    'confluenceCount',
    'fundingRatePct',
    'oiChangePct',
    'imbalancePct',
    'spreadPct',
    'btcEnvironment',
    'status',
    'hitTp1',
    'exitPrice',
    'netR',
  ];

  const rows = entries.map((e) =>
    [
      e.id,
      new Date(e.recordedAt).toISOString(),
      e.symbol,
      e.interval,
      e.action,
      e.orderType,
      e.strategyMode,
      e.regime,
      e.feeMode,
      e.entryPrice,
      e.stopLoss,
      e.tp1,
      e.tp2,
      e.stopDistPct.toFixed(3),
      e.confluenceCount,
      e.fundingRatePct.toFixed(4),
      e.oiChangePct === null ? '' : e.oiChangePct.toFixed(2),
      e.imbalancePct.toFixed(1),
      e.spreadPct.toFixed(4),
      e.btcEnvironment,
      e.status,
      e.hitTp1,
      e.exitPrice ?? '',
      e.netR === null ? '' : e.netR.toFixed(2),
    ]
      .map(csvCell)
      .join(','),
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `perplens-jurnal-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
