const CONFIRMED_KEY = 'perplens_confirmed_only_v1';
const AUTOSCAN_KEY = 'perplens_autoscan_sec_v1';
const SOUND_KEY = 'perplens_sound_alert_v1';

export type AutoScanIntervalSec = 0 | 30 | 60;

export function loadConfirmedOnly(): boolean {
  try {
    const raw = window.localStorage.getItem(CONFIRMED_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveConfirmedOnly(val: boolean): void {
  try {
    window.localStorage.setItem(CONFIRMED_KEY, val ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function loadAutoScanSec(): AutoScanIntervalSec {
  try {
    const raw = window.localStorage.getItem(AUTOSCAN_KEY);
    if (raw === '30') return 30;
    if (raw === '60') return 60;
    return 0;
  } catch {
    return 0;
  }
}

export function saveAutoScanSec(sec: AutoScanIntervalSec): void {
  try {
    window.localStorage.setItem(AUTOSCAN_KEY, String(sec));
  } catch {
    // ignore storage errors
  }
}

export function loadSoundAlertEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveSoundAlertEnabled(val: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, val ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function playSignalChime(hasLong: boolean, hasShort: boolean): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = hasLong && !hasShort ? [587.33, 880] : hasShort && !hasLong ? [523.25, 392] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.24);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // ignore browser audio autoplay restrictions
  }
}
