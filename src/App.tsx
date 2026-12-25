import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Header, type AppView } from './components/Header.tsx';
import { BtcCompassBar } from './components/BtcCompassBar.tsx';
import { ScreenerView, type SignalAlertItem } from './components/ScreenerView.tsx';
import { VelaChartPanel } from './components/VelaChartPanel.tsx';
import { OrderbookPanel } from './components/OrderbookPanel.tsx';
import { AnalysisDetailCard } from './components/AnalysisDetailCard.tsx';
import { NarrativePanel } from './components/NarrativePanel.tsx';
import { BacktestPanel } from './components/BacktestPanel.tsx';
import { JournalView } from './components/JournalView.tsx';
import { GuideView } from './components/GuideView.tsx';
import { SymbolPicker } from './components/SymbolPicker.tsx';
import {
  type AutoScanIntervalSec,
  loadAutoScanSec,
  loadConfirmedOnly,
  loadSoundAlertEnabled,
  playSignalChime,
  saveAutoScanSec,
  saveConfirmedOnly,
  saveSoundAlertEnabled,
} from './lib/alerts.ts';
import {
  signInWithGoogleAccount,
  signOutAccount,
  subscribeAuthState,
} from './lib/firebase.ts';
import {
  addJournalEntriesToCloud,
  clearJournalInCloud,
  deleteJournalEntryFromCloud,
  ensureUserAccountAndMigrateLocal,
  evaluateJournalResultsInCloud,
  subscribeUserJournal,
  subscribeUserPreferences,
  syncPrefsToCloud,
  syncWatchlistToCloud,
} from './lib/firebaseSync.ts';
import { formatFunding, formatPct, formatPrice, formatUsdCompact } from './lib/format.ts';
import {
  collectAutoLogEntries,
  loadAutoLogEnabled,
  loadJournal,
  saveAutoLogEnabled,
  saveJournal,
} from './lib/journal.ts';
import { loadWatchlist, saveWatchlist, toggleWatchlistSymbol } from './lib/watchlist.ts';
import type {
  BacktestExitMode,
  BacktestResponse,
  DepthResponse,
  Interval,
  JournalEvaluateResult,
  KlinesResponse,
  NarrativeResponse,
  ScannerResponse,
  SignalJournalEntry,
  SymbolDirectoryItem,
  UniverseMode,
} from './types/market.ts';

type RightTab = 'analysis' | 'narrative' | 'backtest';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('screener');
  const [rightTab, setRightTab] = useState<RightTab>('analysis');
  const [universe, setUniverse] = useState<UniverseMode>('small_mid');
  const [scannerTimeframe, setScannerTimeframe] = useState<Interval>('15m');

  const [scanner, setScanner] = useState<ScannerResponse | null>(null);
  const [scannerLoading, setScannerLoading] = useState<boolean>(true);
  const [scannerError, setScannerError] = useState<string | null>(null);

  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSDT');
  const [chartInterval, setChartInterval] = useState<Interval>('15m');

  const [klines, setKlines] = useState<KlinesResponse | null>(null);
  const [klinesLoading, setKlinesLoading] = useState<boolean>(false);
  const [klinesError, setKlinesError] = useState<string | null>(null);

  const [depth, setDepth] = useState<DepthResponse | null>(null);
  const [depthLoading, setDepthLoading] = useState<boolean>(false);
  const [depthError, setDepthError] = useState<string | null>(null);

  const [narrativesBySymbol, setNarrativesBySymbol] = useState<Record<string, NarrativeResponse>>({});
  const [narrativeLoading, setNarrativeLoading] = useState<boolean>(false);
  const [narrativeError, setNarrativeError] = useState<string | null>(null);

  const [backtestCacheByKey, setBacktestCacheByKey] = useState<Record<string, BacktestResponse>>({});
  const [backtestLoading, setBacktestLoading] = useState<boolean>(false);
  const [backtestError, setBacktestError] = useState<string | null>(null);
  const [backtestFeeMode, setBacktestFeeMode] = useState<'taker' | 'maker'>('maker');
  const [backtestExitMode, setBacktestExitMode] = useState<BacktestExitMode>('partial_be');
  const [backtestHtfFilter, setBacktestHtfFilter] = useState<boolean>(true);
  const [backtestRrTarget, setBacktestRrTarget] = useState<number>(2.5);

  const [journalEntries, setJournalEntries] = useState<SignalJournalEntry[]>(() => loadJournal());
  const [journalEvaluating, setJournalEvaluating] = useState<boolean>(false);
  const [journalEvalError, setJournalEvalError] = useState<string | null>(null);
  const [autoLogEnabled, setAutoLogEnabled] = useState<boolean>(() => loadAutoLogEnabled());

  const [symbolDirectory, setSymbolDirectory] = useState<SymbolDirectoryItem[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>(() => loadWatchlist());

  const [confirmedOnly, setConfirmedOnly] = useState<boolean>(() => loadConfirmedOnly());
  const [autoScanSec, setAutoScanSec] = useState<AutoScanIntervalSec>(() => loadAutoScanSec());
  const [soundAlertEnabled, setSoundAlertEnabled] = useState<boolean>(() => loadSoundAlertEnabled());
  const [newAlerts, setNewAlerts] = useState<SignalAlertItem[]>([]);
  const prevActionsRef = useRef<Map<string, 'LONG' | 'SHORT' | 'WAIT'>>(new Map());
  const scanScopeKeyRef = useRef<string>('');

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudSyncedReady, setCloudSyncedReady] = useState<boolean>(false);

  const authUserRef = useRef<User | null>(null);
  const journalEntriesRef = useRef<SignalJournalEntry[]>(journalEntries);
  const watchlistRef = useRef<string[]>(watchlist);
  const autoLogRef = useRef<boolean>(autoLogEnabled);
  const confirmedOnlyRef = useRef<boolean>(confirmedOnly);
  const soundAlertRef = useRef<boolean>(soundAlertEnabled);

  useEffect(() => {
    journalEntriesRef.current = journalEntries;
  }, [journalEntries]);
  useEffect(() => {
    watchlistRef.current = watchlist;
  }, [watchlist]);
  useEffect(() => {
    autoLogRef.current = autoLogEnabled;
  }, [autoLogEnabled]);
  useEffect(() => {
    confirmedOnlyRef.current = confirmedOnly;
  }, [confirmedOnly]);
  useEffect(() => {
    soundAlertRef.current = soundAlertEnabled;
  }, [soundAlertEnabled]);

  const activeUid = authUser && authUser.emailVerified ? authUser.uid : null;

  useEffect(() => {
    return subscribeAuthState((user) => {
      authUserRef.current = user;
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudSyncedReady(false);
        setJournalEntries(loadJournal());
        setWatchlist(loadWatchlist());
        setAutoLogEnabled(loadAutoLogEnabled());
        setConfirmedOnly(loadConfirmedOnly());
        setAutoScanSec(loadAutoScanSec());
        setSoundAlertEnabled(loadSoundAlertEnabled());
      }
    });
  }, []);

  useEffect(() => {
    if (!authReady || !activeUid) return;
    const currentUser = authUserRef.current;
    if (!currentUser) return;

    let cancelled = false;
    let unsubPrefs: (() => void) | null = null;
    let unsubJournal: (() => void) | null = null;

    const bootCloudSync = async () => {
      try {
        const initialPrefs = await ensureUserAccountAndMigrateLocal({
          user: currentUser,
          localPrefs: {
            watchlist: loadWatchlist(),
            autoLogEnabled: loadAutoLogEnabled(),
            confirmedOnly: loadConfirmedOnly(),
            autoScanSec: loadAutoScanSec(),
            soundAlertEnabled: loadSoundAlertEnabled(),
          },
          localJournal: loadJournal(),
        });
        if (cancelled) return;

        setWatchlist(initialPrefs.watchlist);
        setAutoLogEnabled(initialPrefs.autoLogEnabled);
        setConfirmedOnly(initialPrefs.confirmedOnly);
        setAutoScanSec(initialPrefs.autoScanSec);
        setSoundAlertEnabled(initialPrefs.soundAlertEnabled);

        unsubPrefs = subscribeUserPreferences(activeUid, (prefs) => {
          setWatchlist(prefs.watchlist);
          setAutoLogEnabled(prefs.autoLogEnabled);
          setConfirmedOnly(prefs.confirmedOnly);
          setAutoScanSec(prefs.autoScanSec);
          setSoundAlertEnabled(prefs.soundAlertEnabled);
        });

        unsubJournal = subscribeUserJournal(activeUid, (entries) => {
          setJournalEntries(entries);
          setCloudSyncedReady(true);
        });
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            err instanceof Error ? err.message : 'Gagal menyinkronkan data akun ke cloud.',
          );
        }
      }
    };

    void bootCloudSync();

    return () => {
      cancelled = true;
      if (unsubPrefs) unsubPrefs();
      if (unsubJournal) unsubJournal();
    };
  }, [authReady, activeUid]);

  const loadScanner = useCallback(
    async (force = false) => {
      setScannerLoading(true);
      setScannerError(null);
      const scopeKey = `${scannerTimeframe}:${universe}:${confirmedOnly ? 'c' : 'l'}`;
      if (scanScopeKeyRef.current !== scopeKey) {
        scanScopeKeyRef.current = scopeKey;
        prevActionsRef.current = new Map();
        setNewAlerts([]);
      }
      try {
        const res = await fetch(
          `/api/scanner?timeframe=${encodeURIComponent(scannerTimeframe)}&universe=${encodeURIComponent(universe)}&confirmed=${confirmedOnly ? '1' : '0'}${force ? '&force=1' : ''}`,
        );
        const data = (await res.json()) as ScannerResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Gagal memuat data scanner.');
        }

        if (prevActionsRef.current.size > 0) {
          const watchSet = new Set(watchlist);
          const fresh: SignalAlertItem[] = [];
          for (const row of data.pairs) {
            const act = row.execution.action;
            if (act !== 'LONG' && act !== 'SHORT') continue;
            const prevAct = prevActionsRef.current.get(row.symbol);
            if (prevAct !== act) {
              fresh.push({ symbol: row.symbol, action: act, inWatchlist: watchSet.has(row.symbol) });
            }
          }
          if (fresh.length > 0) {
            setNewAlerts(fresh);
            if (soundAlertEnabled) {
              playSignalChime(
                fresh.some((f) => f.action === 'LONG'),
                fresh.some((f) => f.action === 'SHORT'),
              );
            }
          }
        }
        const nextMap = new Map<string, 'LONG' | 'SHORT' | 'WAIT'>();
        for (const row of data.pairs) nextMap.set(row.symbol, row.execution.action);
        prevActionsRef.current = nextMap;

        setScanner(data);
        setSelectedSymbol((prev) =>
          prev === 'BTCUSDT' && data.pairs.length > 0 ? data.pairs[0].symbol : prev,
        );
      } catch (err) {
        setScannerError(
          err instanceof Error ? err.message : 'Gagal terhubung ke server market data.',
        );
      } finally {
        setScannerLoading(false);
      }
    },
    [scannerTimeframe, universe, confirmedOnly, watchlist, soundAlertEnabled],
  );

  const loadTerminalData = useCallback(
    async (symbol: string, interval: Interval, force = false) => {
      setKlinesLoading(true);
      setDepthLoading(true);
      setKlinesError(null);
      setDepthError(null);

      const [kRes, dRes] = await Promise.allSettled([
        fetch(
          `/api/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=240&confirmed=${confirmedOnly ? '1' : '0'}${force ? '&force=1' : ''}`,
        ).then(async (r) => {
          const json = (await r.json()) as KlinesResponse & { error?: string };
          if (!r.ok) throw new Error(json.error || 'Gagal memuat chart.');
          return json;
        }),
        fetch(`/api/depth?symbol=${encodeURIComponent(symbol)}${force ? '&force=1' : ''}`).then(
          async (r) => {
            const json = (await r.json()) as DepthResponse & { error?: string };
            if (!r.ok) throw new Error(json.error || 'Gagal memuat orderbook.');
            return json;
          },
        ),
      ]);

      if (kRes.status === 'fulfilled') setKlines(kRes.value);
      else setKlinesError(kRes.reason instanceof Error ? kRes.reason.message : 'Gagal memuat chart.');

      if (dRes.status === 'fulfilled') setDepth(dRes.value);
      else setDepthError(dRes.reason instanceof Error ? dRes.reason.message : 'Gagal memuat orderbook.');

      setKlinesLoading(false);
      setDepthLoading(false);
    },
    [confirmedOnly],
  );

  useEffect(() => {
    void loadScanner(false);
  }, [loadScanner]);

  useEffect(() => {
    if (autoScanSec <= 0) return;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        void loadScanner(true);
      }
    }, autoScanSec * 1000);
    return () => window.clearInterval(id);
  }, [autoScanSec, loadScanner]);

  useEffect(() => {
    let active = true;
    fetch('/api/symbols')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { symbols?: SymbolDirectoryItem[] } | null) => {
        if (active && json?.symbols) {
          setSymbolDirectory(json.symbols);
        }
      })
      .catch(() => {
        // non-critical background directory fetch
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!autoLogEnabled || !scanner || scanner.pairs.length === 0) return;
    if (activeUid && !cloudSyncedReady) return;

    const added = collectAutoLogEntries({
      existing: journalEntriesRef.current,
      pairs: scanner.pairs,
      interval: scanner.timeframe,
      btcEnvironment: scanner.btcCompass.altEnvironment,
    });
    if (added.length === 0) return;

    const next = [...added, ...journalEntriesRef.current].slice(0, 500);
    setJournalEntries(next);
    if (activeUid) {
      void addJournalEntriesToCloud(activeUid, added);
    } else {
      saveJournal(next);
    }
  }, [scanner, autoLogEnabled, activeUid, cloudSyncedReady]);

  useEffect(() => {
    if (activeView !== 'terminal') return;
    void loadTerminalData(selectedSymbol, chartInterval, false);
    setNarrativeError(null);
  }, [activeView, selectedSymbol, chartInterval, loadTerminalData]);

  useEffect(() => {
    if (activeView !== 'terminal') return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/depth?symbol=${encodeURIComponent(selectedSymbol)}`);
        if (!res.ok) return;
        const json = (await res.json()) as DepthResponse;
        setDepth(json);
      } catch {
        // silent retry
      }
    }, 6_000);
    return () => window.clearInterval(id);
  }, [activeView, selectedSymbol]);

  const handleSelectPair = (symbol: string) => {
    setSelectedSymbol(symbol);
    setChartInterval(scannerTimeframe);
    setActiveView('terminal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGlobalRefresh = () => {
    if (activeView === 'terminal') {
      void loadTerminalData(selectedSymbol, chartInterval, true);
      void loadScanner(true);
    } else {
      void loadScanner(true);
    }
  };

  const handleRunNarrative = async (force = false) => {
    setNarrativeLoading(true);
    setNarrativeError(null);
    try {
      const res = await fetch('/api/narrative', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: selectedSymbol,
          timeframe: chartInterval,
          regimeLabel: klines?.analysis.regimeLabel,
          strategyName: klines?.analysis.strategyName,
          fundingRatePct: klines?.fundingRatePct,
          adx14: klines?.metrics.adx14,
          rvol: klines?.metrics.rvol,
          atrPct: klines?.metrics.atrPct,
          force,
        }),
      });
      const json = (await res.json()) as NarrativeResponse & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Gagal menjalankan analisis narasi.');
      }
      setNarrativesBySymbol((prev) => ({ ...prev, [selectedSymbol]: json }));
    } catch (err) {
      setNarrativeError(
        err instanceof Error ? err.message : 'Terjadi kendala saat mengambil narasi.',
      );
    } finally {
      setNarrativeLoading(false);
    }
  };

  const loadBacktest = useCallback(
    async (
      symbol: string,
      interval: Interval,
      feeMode: 'taker' | 'maker',
      exitMode: BacktestExitMode,
      htfFilter: boolean,
      rrTarget: number,
      force = false,
    ) => {
      const effectiveInterval =
        interval === '1m' || interval === '3m' || interval === '1d' ? '15m' : interval;
      const cacheKey = `${symbol}:${effectiveInterval}:${feeMode}:${exitMode}:${htfFilter ? 'h1' : 'h0'}:${rrTarget}`;
      if (!force && backtestCacheByKey[cacheKey]) {
        setBacktestError(null);
        return;
      }
      setBacktestLoading(true);
      setBacktestError(null);
      try {
        const res = await fetch(
          `/api/backtest?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(effectiveInterval)}&feeMode=${encodeURIComponent(feeMode)}&exitMode=${encodeURIComponent(exitMode)}&htf=${htfFilter ? '1' : '0'}&rr=${encodeURIComponent(String(rrTarget))}${force ? '&force=1' : ''}`,
        );
        const json = (await res.json()) as BacktestResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Gagal menjalankan backtest.');
        }
        setBacktestCacheByKey((prev) => ({ ...prev, [cacheKey]: json }));
      } catch (err) {
        setBacktestError(
          err instanceof Error ? err.message : 'Gagal terhubung ke server backtest.',
        );
      } finally {
        setBacktestLoading(false);
      }
    },
    [backtestCacheByKey],
  );

  useEffect(() => {
    if (activeView !== 'terminal' || rightTab !== 'backtest') return;
    void loadBacktest(
      selectedSymbol,
      chartInterval,
      backtestFeeMode,
      backtestExitMode,
      backtestHtfFilter,
      backtestRrTarget,
      false,
    );
  }, [
    activeView,
    rightTab,
    selectedSymbol,
    chartInterval,
    backtestFeeMode,
    backtestExitMode,
    backtestHtfFilter,
    backtestRrTarget,
    loadBacktest,
  ]);

  const handleSaveToJournal = useCallback(() => {
    if (!klines) return;
    const ex = klines.execution;
    const action = ex.action;
    if (action === 'WAIT') return;
    const entry: SignalJournalEntry = {
      id: `${selectedSymbol}-${Date.now()}`,
      symbol: selectedSymbol,
      interval: chartInterval,
      action,
      orderType: ex.orderType,
      strategyMode: ex.strategyMode,
      regime: klines.analysis.regime,
      regimeLabel: klines.analysis.regimeLabel,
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
      fundingRatePct: klines.fundingRatePct,
      oiChangePct: klines.metrics.oiChangePct,
      imbalancePct: depth?.metrics.imbalancePct ?? 0,
      spreadPct: depth?.metrics.spreadPct ?? 0,
      btcEnvironment: scanner?.btcCompass.altEnvironment ?? 'CONDUSIVE',
      recordedAt: Date.now(),
      status: 'OPEN',
      hitTp1: false,
      exitPrice: null,
      exitTime: null,
      netR: null,
      lastEvaluatedAt: null,
    };
    const next = [entry, ...journalEntriesRef.current].slice(0, 500);
    setJournalEntries(next);
    if (activeUid) {
      void addJournalEntriesToCloud(activeUid, [entry]);
    } else {
      saveJournal(next);
    }
  }, [klines, depth, scanner, selectedSymbol, chartInterval, activeUid]);

  const handleDeleteJournalEntry = useCallback(
    (id: string) => {
      const next = journalEntriesRef.current.filter((e) => e.id !== id);
      setJournalEntries(next);
      if (activeUid) {
        void deleteJournalEntryFromCloud(activeUid, id);
      } else {
        saveJournal(next);
      }
    },
    [activeUid],
  );

  const handleClearJournal = useCallback(() => {
    const ids = journalEntriesRef.current.map((e) => e.id);
    setJournalEntries([]);
    if (activeUid) {
      void clearJournalInCloud(activeUid, ids);
    } else {
      saveJournal([]);
    }
  }, [activeUid]);

  const handleToggleAutoLog = useCallback(() => {
    const next = !autoLogRef.current;
    setAutoLogEnabled(next);
    if (activeUid) {
      void syncPrefsToCloud(activeUid, { autoLogEnabled: next });
    } else {
      saveAutoLogEnabled(next);
    }
  }, [activeUid]);

  const handleToggleWatchlist = useCallback(
    (symbol: string) => {
      const next = toggleWatchlistSymbol(watchlistRef.current, symbol);
      setWatchlist(next);
      if (activeUid) {
        void syncWatchlistToCloud(activeUid, next);
      } else {
        saveWatchlist(next);
      }
    },
    [activeUid],
  );

  const handleEvaluateJournal = useCallback(async () => {
    const openItems = journalEntries.filter((e) => e.status === 'OPEN').slice(0, 25);
    if (openItems.length === 0) return;
    setJournalEvaluating(true);
    setJournalEvalError(null);
    try {
      const res = await fetch('/api/journal/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: openItems.map((e) => ({
            id: e.id,
            symbol: e.symbol,
            interval: e.interval,
            action: e.action,
            entryPrice: e.entryPrice,
            stopLoss: e.stopLoss,
            tp1: e.tp1,
            tp2: e.tp2,
            stopDistPct: e.stopDistPct,
            feeMode: e.feeMode,
            recordedAt: e.recordedAt,
          })),
        }),
      });
      const json = (await res.json()) as { results?: JournalEvaluateResult[]; error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Gagal mengevaluasi jurnal.');
      }
      const results = json.results ?? [];
      const resultMap = new Map(results.map((r) => [r.id, r]));
      const next = journalEntriesRef.current.map((e) => {
        const r = resultMap.get(e.id);
        if (!r) return e;
        return {
          ...e,
          status: r.status,
          hitTp1: r.hitTp1,
          exitPrice: r.exitPrice,
          exitTime: r.exitTime,
          netR: r.netR,
          lastEvaluatedAt: r.evaluatedAt,
        };
      });
      setJournalEntries(next);

      if (activeUid) {
        const openById = new Map(openItems.map((item) => [item.id, item]));
        const changedResults = results.filter((r) => {
          const prev = openById.get(r.id);
          return prev && (r.status !== 'OPEN' || r.hitTp1 !== prev.hitTp1);
        });
        if (changedResults.length > 0) {
          await evaluateJournalResultsInCloud(activeUid, changedResults);
        }
      } else {
        saveJournal(next);
      }
    } catch (err) {
      setJournalEvalError(
        err instanceof Error ? err.message : 'Gagal menghubungi server evaluasi.',
      );
    } finally {
      setJournalEvaluating(false);
    }
  }, [journalEntries, activeUid]);

  const handleToggleConfirmedOnly = useCallback(() => {
    const next = !confirmedOnlyRef.current;
    setConfirmedOnly(next);
    if (activeUid) {
      void syncPrefsToCloud(activeUid, { confirmedOnly: next });
    } else {
      saveConfirmedOnly(next);
    }
  }, [activeUid]);

  const handleChangeAutoScanSec = useCallback(
    (sec: AutoScanIntervalSec) => {
      setAutoScanSec(sec);
      if (activeUid) {
        void syncPrefsToCloud(activeUid, { autoScanSec: sec });
      } else {
        saveAutoScanSec(sec);
      }
    },
    [activeUid],
  );

  const handleToggleSoundAlert = useCallback(() => {
    const next = !soundAlertRef.current;
    setSoundAlertEnabled(next);
    if (next) playSignalChime(true, false);
    if (activeUid) {
      void syncPrefsToCloud(activeUid, { soundAlertEnabled: next });
    } else {
      saveSoundAlertEnabled(next);
    }
  }, [activeUid]);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const user = await signInWithGoogleAccount();
      if (!user.emailVerified) {
        setAuthError('Email akun Google belum terverifikasi untuk sinkronisasi cloud.');
      }
    } catch (err) {
      console.error('Google Sign-In error:', err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        return;
      }
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
        setAuthError(
          `Domain "${host}" belum didaftarkan di Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthError('Pop-up login diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.');
      } else if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
        setAuthError('Metode Google Sign-In belum aktif di Firebase Authentication.');
      } else {
        setAuthError(`Login Google gagal (${code || msg}).`);
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutAccount();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal keluar dari akun.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const currentNarrative = narrativesBySymbol[selectedSymbol] ?? null;
  const effectiveBacktestInterval =
    chartInterval === '1m' || chartInterval === '3m' || chartInterval === '1d'
      ? '15m'
      : chartInterval;
  const currentBacktestKey = `${selectedSymbol}:${effectiveBacktestInterval}:${backtestFeeMode}:${backtestExitMode}:${backtestHtfFilter ? 'h1' : 'h0'}:${backtestRrTarget}`;
  const currentBacktest = backtestCacheByKey[currentBacktestKey] ?? null;
  const activeTickerMeta = scanner?.pairs.find((p) => p.symbol === selectedSymbol);
  const lastPrice = klines?.bars[klines.bars.length - 1]?.close ?? activeTickerMeta?.price ?? 0;

  return (
    <div className="min-h-screen bg-[#11100F] text-[#ECE7E1]">
      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        onRefresh={handleGlobalRefresh}
        isRefreshing={scannerLoading || klinesLoading}
        authReady={authReady}
        authUser={
          authUser
            ? { email: authUser.email, displayName: authUser.displayName }
            : null
        }
        authBusy={authBusy}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {authError && (
        <div className="flex items-center justify-between gap-3 border-b border-[#D16266]/40 bg-[#D16266]/10 px-5 py-2 text-xs text-[#D16266]">
          <span>{authError}</span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="text-[11px] font-medium underline hover:text-[#ECE7E1]"
          >
            Tutup
          </button>
        </div>
      )}

      {activeView !== 'terminal' && (
        <BtcCompassBar
          compass={scanner?.btcCompass ?? null}
          totalActivePerps={scanner?.totalActivePerps ?? 0}
          updatedAt={scanner?.updatedAt ?? null}
          onSelectBtc={() => handleSelectPair('BTCUSDT')}
        />
      )}

      <main>
        {activeView === 'screener' && (
          <ScreenerView
            pairs={scanner?.pairs ?? []}
            symbolDirectory={symbolDirectory}
            watchlist={watchlist}
            timeframe={scannerTimeframe}
            universe={universe}
            confirmedOnly={confirmedOnly}
            autoScanSec={autoScanSec}
            soundAlertEnabled={soundAlertEnabled}
            newAlerts={newAlerts}
            loading={scannerLoading}
            error={scannerError}
            marketCapSynced={scanner?.marketCapSynced ?? false}
            onChangeTimeframe={setScannerTimeframe}
            onChangeUniverse={setUniverse}
            onToggleConfirmedOnly={handleToggleConfirmedOnly}
            onChangeAutoScanSec={handleChangeAutoScanSec}
            onToggleSoundAlert={handleToggleSoundAlert}
            onDismissAlerts={() => setNewAlerts([])}
            onSelectPair={handleSelectPair}
            onToggleWatchlist={handleToggleWatchlist}
            onRetry={() => void loadScanner(true)}
          />
        )}

        {activeView === 'terminal' && (
          <div className="bg-[#11100F] px-2.5 py-2.5 sm:px-3 sm:py-3">
            {/* Top contract ticker header strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#2A2622] bg-[#181614] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <SymbolPicker
                  selectedSymbol={selectedSymbol}
                  directory={symbolDirectory}
                  watchlist={watchlist}
                  onSelectSymbol={(sym) => setSelectedSymbol(sym)}
                  onToggleWatchlist={handleToggleWatchlist}
                />

                {/* Big Last Price */}
                <div
                  className={`text-[19px] font-semibold tabular-nums ${
                    (activeTickerMeta?.priceChange24hPct ?? 0) >= 0
                      ? 'text-[#47A87B]'
                      : 'text-[#D16266]'
                  }`}
                >
                  {formatPrice(lastPrice)}
                </div>

                {/* Ticker Metrics */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11.5px]">
                  <TickerStat
                    label="Mark"
                    value={klines ? formatPrice(klines.markPrice) : '—'}
                  />
                  {activeTickerMeta && (
                    <TickerStat
                      label="24j Perubahan"
                      value={formatPct(activeTickerMeta.priceChange24hPct)}
                      valueClass={
                        activeTickerMeta.priceChange24hPct >= 0
                          ? 'text-[#47A87B]'
                          : 'text-[#D16266]'
                      }
                    />
                  )}
                  <TickerStat
                    label="Funding"
                    value={klines ? formatFunding(klines.fundingRatePct) : '—'}
                    valueClass={
                      klines && Math.abs(klines.fundingRatePct) >= 0.045
                        ? 'text-[#D9A85B]'
                        : 'text-[#ECE7E1]'
                    }
                  />
                  {activeTickerMeta && (
                    <TickerStat
                      label="24j Vol (USDT)"
                      value={formatUsdCompact(activeTickerMeta.quoteVolume24hUsd)}
                    />
                  )}
                  {depth && (
                    <TickerStat
                      label="Depth ±1%"
                      value={formatUsdCompact(depth.metrics.depth1PctUsd)}
                    />
                  )}
                  {klines && klines.rsVsBtcPct !== null && selectedSymbol !== 'BTCUSDT' && (
                    <TickerStat
                      label={`RS BTC (${chartInterval})`}
                      value={formatPct(klines.rsVsBtcPct)}
                      valueClass={
                        klines.rsVsBtcPct >= 1.0
                          ? 'text-[#47A87B]'
                          : klines.rsVsBtcPct <= -1.0
                            ? 'text-[#D16266]'
                            : 'text-[#ECE7E1]'
                      }
                    />
                  )}
                </div>
              </div>

              {/* Compact BTC Status inside terminal */}
              {scanner?.btcCompass && (
                <button
                  type="button"
                  onClick={() => handleSelectPair('BTCUSDT')}
                  className="hidden xl:flex items-center gap-2 text-[11.5px] text-[#A19990] hover:text-[#ECE7E1] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>BTC</span>
                  <span className="tabular-nums text-[#ECE7E1]">
                    {formatPrice(scanner.btcCompass.price)}
                  </span>
                  <span
                    className={`tabular-nums ${
                      scanner.btcCompass.change1hPct >= 0 ? 'text-[#47A87B]' : 'text-[#D16266]'
                    }`}
                  >
                    {formatPct(scanner.btcCompass.change1hPct)}
                  </span>
                </button>
              )}
            </div>

            {/* 3-Column Tiled Grid */}
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_274px] xl:grid-cols-[minmax(0,1fr)_274px_312px] items-stretch">
              {/* Column 1: Vela Chart + Taker Delta & OI */}
              <div className="min-w-0">
                <VelaChartPanel
                  klines={klines}
                  depth={depth}
                  interval={chartInterval}
                  onChangeInterval={setChartInterval}
                  loading={klinesLoading}
                  error={klinesError}
                />
              </div>

              {/* Column 2: Order Book */}
              <div className="min-w-0">
                <OrderbookPanel
                  depth={depth}
                  loading={depthLoading}
                  error={depthError}
                />
              </div>

              {/* Column 3: Right Tabbed Panel (Analisis / Narasi / Backtest) */}
              <aside className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-[#2A2622] bg-[#181614] lg:col-span-2 xl:col-span-1">
                <div className="grid grid-cols-3 border-b border-[#2A2622]">
                  <button
                    type="button"
                    onClick={() => setRightTab('analysis')}
                    className={`relative py-3 text-xs font-medium transition-colors whitespace-nowrap ${
                      rightTab === 'analysis'
                        ? 'text-[#ECE7E1]'
                        : 'text-[#A19990] hover:text-[#ECE7E1]'
                    }`}
                  >
                    Analisis
                    {rightTab === 'analysis' && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#D9A85B]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('narrative')}
                    className={`relative py-3 text-xs font-medium transition-colors whitespace-nowrap ${
                      rightTab === 'narrative'
                        ? 'text-[#ECE7E1]'
                        : 'text-[#A19990] hover:text-[#ECE7E1]'
                    }`}
                  >
                    Narasi
                    {rightTab === 'narrative' && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#D9A85B]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('backtest')}
                    className={`relative py-3 text-xs font-medium transition-colors whitespace-nowrap ${
                      rightTab === 'backtest'
                        ? 'text-[#ECE7E1]'
                        : 'text-[#A19990] hover:text-[#ECE7E1]'
                    }`}
                  >
                    Backtest
                    {rightTab === 'backtest' && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#D9A85B]"
                      />
                    )}
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto">
                  {rightTab === 'analysis' && klines && (
                    <AnalysisDetailCard
                      symbol={selectedSymbol}
                      markPrice={klines.markPrice}
                      fundingRatePct={klines.fundingRatePct}
                      spreadPct={depth?.metrics.spreadPct ?? null}
                      depth1PctUsd={depth?.metrics.depth1PctUsd ?? null}
                      metrics={klines.metrics}
                      analysis={klines.analysis}
                      execution={klines.execution}
                      onSaveToJournal={handleSaveToJournal}
                    />
                  )}
                  {rightTab === 'analysis' && !klines && (
                    <div className="p-4 text-xs text-[#A19990]">
                      Memuat analisis teknikal…
                    </div>
                  )}
                  {rightTab === 'narrative' && (
                    <NarrativePanel
                      symbol={selectedSymbol}
                      narrative={currentNarrative}
                      loading={narrativeLoading}
                      error={narrativeError}
                      onRun={handleRunNarrative}
                    />
                  )}
                  {rightTab === 'backtest' && (
                    <BacktestPanel
                      symbol={selectedSymbol}
                      interval={chartInterval}
                      result={currentBacktest}
                      loading={backtestLoading}
                      error={backtestError}
                      feeMode={backtestFeeMode}
                      exitMode={backtestExitMode}
                      htfFilter={backtestHtfFilter}
                      rrTarget={backtestRrTarget}
                      onChangeFeeMode={setBacktestFeeMode}
                      onChangeExitMode={setBacktestExitMode}
                      onChangeHtfFilter={setBacktestHtfFilter}
                      onChangeRrTarget={setBacktestRrTarget}
                      onRun={() =>
                        void loadBacktest(
                          selectedSymbol,
                          chartInterval,
                          backtestFeeMode,
                          backtestExitMode,
                          backtestHtfFilter,
                          backtestRrTarget,
                          true,
                        )
                      }
                    />
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}

        {activeView === 'journal' && (
          <JournalView
            entries={journalEntries}
            evaluating={journalEvaluating}
            evalError={journalEvalError}
            autoLogEnabled={autoLogEnabled}
            syncedEmail={activeUid ? (authUser?.email ?? 'Google') : null}
            onToggleAutoLog={handleToggleAutoLog}
            onEvaluateOpen={() => void handleEvaluateJournal()}
            onDeleteEntry={handleDeleteJournalEntry}
            onClearAll={handleClearJournal}
            onSelectPair={handleSelectPair}
          />
        )}

        {activeView === 'guide' && <GuideView />}
      </main>
    </div>
  );
}

function TickerStat({
  label,
  value,
  valueClass = 'text-[#ECE7E1]',
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[10.5px] text-[#A19990] whitespace-nowrap">{label}</span>
      <span className={`mt-0.5 text-[11.5px] tabular-nums whitespace-nowrap ${valueClass}`}>
        {value}
      </span>
    </div>
  );
}
