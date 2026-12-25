import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { AutoScanIntervalSec } from './alerts.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type { JournalEvaluateResult, SignalJournalEntry } from '../types/market.ts';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const SYMBOL_REGEX = /^[A-Z0-9]{2,20}USDT$/;
const MAX_ID_LEN = 128;
const MAX_EMAIL_LEN = 160;
const MAX_DISPLAY_NAME_LEN = 120;
const MAX_WATCHLIST_LEN = 100;
const MAX_REGIME_LABEL_LEN = 80;
const MAX_NOTE_LEN = 120;
const MAX_JOURNAL_QUERY_LIMIT = 500;

export interface CloudUserPreferences {
  watchlist: string[];
  autoLogEnabled: boolean;
  confirmedOnly: boolean;
  autoScanSec: AutoScanIntervalSec;
  soundAlertEnabled: boolean;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, MAX_ID_LEN);
  return ID_REGEX.test(cleaned) ? cleaned : `entry-${Date.now()}`;
}

export function sanitizeWatchlistForCloud(list: string[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const clean = String(item).trim().toUpperCase();
    if (!SYMBOL_REGEX.test(clean) || clean.length > 24 || seen.has(clean)) continue;
    seen.add(clean);
    unique.push(clean);
    if (unique.length >= MAX_WATCHLIST_LEN) break;
  }
  return unique;
}

function normalizeAutoScan(val: unknown): AutoScanIntervalSec {
  return val === 30 || val === 60 ? val : 0;
}

function toCloudJournalPayload(uid: string, entry: SignalJournalEntry) {
  const cleanId = sanitizeId(entry.id);
  const cleanSymbol = entry.symbol.trim().toUpperCase().slice(0, 24);
  const payload: Record<string, unknown> = {
    id: cleanId,
    ownerUid: uid,
    symbol: SYMBOL_REGEX.test(cleanSymbol) ? cleanSymbol : 'BTCUSDT',
    interval: entry.interval,
    action: entry.action,
    orderType: entry.orderType,
    strategyMode: entry.strategyMode,
    regime: entry.regime,
    regimeLabel: String(entry.regimeLabel || '').slice(0, MAX_REGIME_LABEL_LEN),
    entryPrice: Number(entry.entryPrice) > 0 ? Number(entry.entryPrice) : 1,
    stopLoss: Number(entry.stopLoss) > 0 ? Number(entry.stopLoss) : 1,
    tp1: Number(entry.tp1) > 0 ? Number(entry.tp1) : 1,
    tp2: Number(entry.tp2) > 0 ? Number(entry.tp2) : 1,
    stopDistPct: Math.max(0, Number(entry.stopDistPct) || 0),
    rr1: Number(entry.rr1) || 0,
    rr2: Number(entry.rr2) || 0,
    feeMode: entry.feeMode === 'taker' ? 'taker' : 'maker',
    confluenceCount: Number(entry.confluenceCount) || 0,
    totalFactors: Number(entry.totalFactors) || 9,
    fundingRatePct: Number(entry.fundingRatePct) || 0,
    oiChangePct:
      entry.oiChangePct === null || !Number.isFinite(entry.oiChangePct)
        ? null
        : Number(entry.oiChangePct),
    imbalancePct: Number(entry.imbalancePct) || 0,
    spreadPct: Number(entry.spreadPct) || 0,
    btcEnvironment: entry.btcEnvironment,
    recordedAt: Number(entry.recordedAt) > 0 ? Number(entry.recordedAt) : Date.now(),
    status: entry.status,
    hitTp1: Boolean(entry.hitTp1),
    exitPrice:
      entry.exitPrice === null || !Number.isFinite(entry.exitPrice)
        ? null
        : Number(entry.exitPrice),
    exitTime:
      entry.exitTime === null || !Number.isFinite(entry.exitTime) ? null : Number(entry.exitTime),
    netR: entry.netR === null || !Number.isFinite(entry.netR) ? null : Number(entry.netR),
    lastEvaluatedAt:
      entry.lastEvaluatedAt === null || !Number.isFinite(entry.lastEvaluatedAt)
        ? null
        : Number(entry.lastEvaluatedAt),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof entry.note === 'string' && entry.note.trim().length > 0) {
    payload.note = entry.note.trim().slice(0, MAX_NOTE_LEN);
  }
  return payload;
}

export async function ensureUserAccountAndMigrateLocal(params: {
  user: User;
  localPrefs: CloudUserPreferences;
  localJournal: SignalJournalEntry[];
}): Promise<CloudUserPreferences> {
  const { user, localPrefs, localJournal } = params;
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const email = (user.email ?? '').slice(0, MAX_EMAIL_LEN);
  const displayName = (user.displayName ?? user.email?.split('@')[0] ?? 'Trader').slice(
    0,
    MAX_DISPLAY_NAME_LEN,
  );

  if (!snap.exists()) {
    const initialPrefs: CloudUserPreferences = {
      watchlist: sanitizeWatchlistForCloud(localPrefs.watchlist),
      autoLogEnabled: Boolean(localPrefs.autoLogEnabled),
      confirmedOnly: Boolean(localPrefs.confirmedOnly),
      autoScanSec: normalizeAutoScan(localPrefs.autoScanSec),
      soundAlertEnabled: Boolean(localPrefs.soundAlertEnabled),
    };

    try {
      await setDoc(userRef, {
        uid,
        email,
        displayName,
        watchlist: initialPrefs.watchlist,
        autoLogEnabled: initialPrefs.autoLogEnabled,
        confirmedOnly: initialPrefs.confirmedOnly,
        autoScanSec: initialPrefs.autoScanSec,
        soundAlertEnabled: initialPrefs.soundAlertEnabled,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }

    if (localJournal.length > 0) {
      await addJournalEntriesToCloud(uid, localJournal.slice(0, 200));
    }

    return initialPrefs;
  }

  const data = snap.data();
  if (data.email !== email || data.displayName !== displayName) {
    try {
      await updateDoc(userRef, {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  }

  return {
    watchlist: Array.isArray(data.watchlist) ? sanitizeWatchlistForCloud(data.watchlist) : [],
    autoLogEnabled: typeof data.autoLogEnabled === 'boolean' ? data.autoLogEnabled : true,
    confirmedOnly: typeof data.confirmedOnly === 'boolean' ? data.confirmedOnly : true,
    autoScanSec: normalizeAutoScan(data.autoScanSec),
    soundAlertEnabled: typeof data.soundAlertEnabled === 'boolean' ? data.soundAlertEnabled : false,
  };
}

export function subscribeUserPreferences(
  uid: string,
  onData: (prefs: CloudUserPreferences) => void,
): Unsubscribe {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  return onSnapshot(
    userRef,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      onData({
        watchlist: Array.isArray(data.watchlist) ? sanitizeWatchlistForCloud(data.watchlist) : [],
        autoLogEnabled: typeof data.autoLogEnabled === 'boolean' ? data.autoLogEnabled : true,
        confirmedOnly: typeof data.confirmedOnly === 'boolean' ? data.confirmedOnly : true,
        autoScanSec: normalizeAutoScan(data.autoScanSec),
        soundAlertEnabled:
          typeof data.soundAlertEnabled === 'boolean' ? data.soundAlertEnabled : false,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, userPath);
    },
  );
}

export function subscribeUserJournal(
  uid: string,
  onData: (entries: SignalJournalEntry[]) => void,
): Unsubscribe {
  const journalPath = `users/${uid}/journal`;
  const q = query(
    collection(db, 'users', uid, 'journal'),
    where('ownerUid', '==', uid),
    limit(MAX_JOURNAL_QUERY_LIMIT),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SignalJournalEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (typeof d.symbol !== 'string' || (d.action !== 'LONG' && d.action !== 'SHORT')) {
          return;
        }
        items.push({
          id: typeof d.id === 'string' ? d.id : docSnap.id,
          symbol: d.symbol,
          interval: d.interval,
          action: d.action,
          orderType: d.orderType,
          strategyMode: d.strategyMode,
          regime: d.regime,
          regimeLabel: String(d.regimeLabel ?? ''),
          entryPrice: Number(d.entryPrice),
          stopLoss: Number(d.stopLoss),
          tp1: Number(d.tp1),
          tp2: Number(d.tp2),
          stopDistPct: Number(d.stopDistPct),
          rr1: Number(d.rr1),
          rr2: Number(d.rr2),
          feeMode: d.feeMode === 'taker' ? 'taker' : 'maker',
          confluenceCount: Number(d.confluenceCount),
          totalFactors: Number(d.totalFactors),
          fundingRatePct: Number(d.fundingRatePct),
          oiChangePct: typeof d.oiChangePct === 'number' ? d.oiChangePct : null,
          imbalancePct: Number(d.imbalancePct),
          spreadPct: Number(d.spreadPct),
          btcEnvironment: d.btcEnvironment,
          recordedAt: Number(d.recordedAt),
          status: d.status,
          hitTp1: Boolean(d.hitTp1),
          exitPrice: typeof d.exitPrice === 'number' ? d.exitPrice : null,
          exitTime: typeof d.exitTime === 'number' ? d.exitTime : null,
          netR: typeof d.netR === 'number' ? d.netR : null,
          lastEvaluatedAt: typeof d.lastEvaluatedAt === 'number' ? d.lastEvaluatedAt : null,
          note: typeof d.note === 'string' ? d.note : undefined,
        });
      });
      items.sort((a, b) => b.recordedAt - a.recordedAt);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, journalPath);
    },
  );
}

export async function syncWatchlistToCloud(uid: string, watchlist: string[]): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      watchlist: sanitizeWatchlistForCloud(watchlist),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function syncPrefsToCloud(
  uid: string,
  prefs: Partial<Omit<CloudUserPreferences, 'watchlist'>>,
): Promise<void> {
  const userPath = `users/${uid}`;
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof prefs.autoLogEnabled === 'boolean') patch.autoLogEnabled = prefs.autoLogEnabled;
  if (typeof prefs.confirmedOnly === 'boolean') patch.confirmedOnly = prefs.confirmedOnly;
  if (prefs.autoScanSec !== undefined) patch.autoScanSec = normalizeAutoScan(prefs.autoScanSec);
  if (typeof prefs.soundAlertEnabled === 'boolean') {
    patch.soundAlertEnabled = prefs.soundAlertEnabled;
  }
  if (Object.keys(patch).length === 1) return;

  try {
    await updateDoc(doc(db, 'users', uid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function addJournalEntriesToCloud(
  uid: string,
  entries: SignalJournalEntry[],
): Promise<void> {
  if (entries.length === 0) return;
  const journalPath = `users/${uid}/journal`;
  const chunkSize = 400;

  for (let i = 0; i < entries.length; i += chunkSize) {
    const chunk = entries.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const entry of chunk) {
      const payload = toCloudJournalPayload(uid, entry);
      const entryId = String(payload.id);
      batch.set(doc(db, 'users', uid, 'journal', entryId), payload);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, journalPath);
    }
  }
}

export async function evaluateJournalResultsInCloud(
  uid: string,
  results: JournalEvaluateResult[],
): Promise<void> {
  if (results.length === 0) return;
  const journalPath = `users/${uid}/journal`;
  const chunkSize = 400;

  for (let i = 0; i < results.length; i += chunkSize) {
    const chunk = results.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const r of chunk) {
      const cleanId = sanitizeId(r.id);
      batch.update(doc(db, 'users', uid, 'journal', cleanId), {
        status: r.status,
        hitTp1: Boolean(r.hitTp1),
        exitPrice:
          r.exitPrice === null || !Number.isFinite(r.exitPrice) ? null : Number(r.exitPrice),
        exitTime: r.exitTime === null || !Number.isFinite(r.exitTime) ? null : Number(r.exitTime),
        netR: r.netR === null || !Number.isFinite(r.netR) ? null : Number(r.netR),
        lastEvaluatedAt: Number(r.evaluatedAt) || Date.now(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, journalPath);
    }
  }
}

export async function deleteJournalEntryFromCloud(uid: string, id: string): Promise<void> {
  const cleanId = sanitizeId(id);
  const path = `users/${uid}/journal/${cleanId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'journal', cleanId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearJournalInCloud(uid: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const journalPath = `users/${uid}/journal`;
  const chunkSize = 400;

  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const rawId of chunk) {
      batch.delete(doc(db, 'users', uid, 'journal', sanitizeId(rawId)));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, journalPath);
    }
  }
}
