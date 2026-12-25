export function calcEMA(values, period) {
    if (values.length === 0)
        return [];
    const k = 2 / (period + 1);
    const out = new Array(values.length).fill(values[0]);
    let ema = values[0];
    out[0] = ema;
    for (let i = 1; i < values.length; i += 1) {
        ema = values[i] * k + ema * (1 - k);
        out[i] = ema;
    }
    return out;
}
export function calcSMA(values, period) {
    if (values.length === 0)
        return 0;
    const start = Math.max(0, values.length - period);
    let sum = 0;
    const count = values.length - start;
    for (let i = start; i < values.length; i += 1) {
        sum += values[i];
    }
    return count > 0 ? sum / count : 0;
}
function calcTrueRange(bars) {
    if (bars.length === 0)
        return [];
    const tr = [bars[0].high - bars[0].low];
    for (let i = 1; i < bars.length; i += 1) {
        const cur = bars[i];
        const prevClose = bars[i - 1].close;
        tr.push(Math.max(cur.high - cur.low, Math.abs(cur.high - prevClose), Math.abs(cur.low - prevClose)));
    }
    return tr;
}
export function calcATR(bars, period = 14) {
    if (bars.length < 2)
        return 0;
    const tr = calcTrueRange(bars);
    const p = Math.min(period, tr.length);
    let atr = 0;
    for (let i = 0; i < p; i += 1) {
        atr += tr[i];
    }
    atr /= p;
    for (let i = p; i < tr.length; i += 1) {
        atr = (atr * (p - 1) + tr[i]) / p;
    }
    return atr;
}
export function calcADX(bars, period = 14) {
    if (bars.length < period * 2) {
        return { adx: 0, plusDi: 0, minusDi: 0 };
    }
    const trList = calcTrueRange(bars);
    const plusDm = [0];
    const minusDm = [0];
    for (let i = 1; i < bars.length; i += 1) {
        const upMove = bars[i].high - bars[i - 1].high;
        const downMove = bars[i - 1].low - bars[i].low;
        plusDm.push(upMove > downMove && upMove > 0 ? upMove : 0);
        minusDm.push(downMove > upMove && downMove > 0 ? downMove : 0);
    }
    let smoothTr = 0;
    let smoothPlus = 0;
    let smoothMinus = 0;
    for (let i = 1; i <= period; i += 1) {
        smoothTr += trList[i];
        smoothPlus += plusDm[i];
        smoothMinus += minusDm[i];
    }
    const dxValues = [];
    let lastPlusDi = 0;
    let lastMinusDi = 0;
    for (let i = period; i < bars.length; i += 1) {
        if (i > period) {
            smoothTr = smoothTr - smoothTr / period + trList[i];
            smoothPlus = smoothPlus - smoothPlus / period + plusDm[i];
            smoothMinus = smoothMinus - smoothMinus / period + minusDm[i];
        }
        lastPlusDi = smoothTr > 0 ? (smoothPlus / smoothTr) * 100 : 0;
        lastMinusDi = smoothTr > 0 ? (smoothMinus / smoothTr) * 100 : 0;
        const diSum = lastPlusDi + lastMinusDi;
        const dx = diSum > 0 ? (Math.abs(lastPlusDi - lastMinusDi) / diSum) * 100 : 0;
        dxValues.push(dx);
    }
    if (dxValues.length < period) {
        const avgDx = dxValues.length
            ? dxValues.reduce((a, b) => a + b, 0) / dxValues.length
            : 0;
        return { adx: avgDx, plusDi: lastPlusDi, minusDi: lastMinusDi };
    }
    let adx = 0;
    for (let i = 0; i < period; i += 1) {
        adx += dxValues[i];
    }
    adx /= period;
    for (let i = period; i < dxValues.length; i += 1) {
        adx = (adx * (period - 1) + dxValues[i]) / period;
    }
    return { adx, plusDi: lastPlusDi, minusDi: lastMinusDi };
}
export function calcRSI(bars, period = 14) {
    if (bars.length < period + 1)
        return 50;
    let gains = 0;
    let losses = 0;
    for (let i = 1; i <= period; i += 1) {
        const diff = bars[i].close - bars[i - 1].close;
        if (diff >= 0)
            gains += diff;
        else
            losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    for (let i = period + 1; i < bars.length; i += 1) {
        const diff = bars[i].close - bars[i - 1].close;
        avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
        avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
    }
    if (avgLoss === 0)
        return avgGain === 0 ? 50 : 100;
    const rs = avgGain / avgLoss;
    return 100 - 100 / (1 + rs);
}
export function calcBollinger(bars, period = 20, mult = 2) {
    if (bars.length < period) {
        const last = bars[bars.length - 1]?.close ?? 0;
        return {
            upper: last,
            middle: last,
            lower: last,
            bbwPct: 0,
            bbwPercentile: 50,
            isSqueeze: false,
        };
    }
    const closes = bars.map((b) => b.close);
    const bbwSeries = [];
    let upper = 0;
    let middle = 0;
    let lower = 0;
    const startIdx = Math.max(period - 1, closes.length - 80);
    for (let idx = startIdx; idx < closes.length; idx += 1) {
        let sum = 0;
        for (let j = idx - period + 1; j <= idx; j += 1) {
            sum += closes[j];
        }
        const mean = sum / period;
        let sq = 0;
        for (let j = idx - period + 1; j <= idx; j += 1) {
            const d = closes[j] - mean;
            sq += d * d;
        }
        const std = Math.sqrt(sq / period);
        const up = mean + mult * std;
        const lo = mean - mult * std;
        const bbw = mean > 0 ? ((up - lo) / mean) * 100 : 0;
        bbwSeries.push(bbw);
        if (idx === closes.length - 1) {
            upper = up;
            middle = mean;
            lower = lo;
        }
    }
    const currentBbw = bbwSeries[bbwSeries.length - 1] ?? 0;
    let belowCount = 0;
    for (const w of bbwSeries) {
        if (w <= currentBbw)
            belowCount += 1;
    }
    const bbwPercentile = bbwSeries.length > 0 ? (belowCount / bbwSeries.length) * 100 : 50;
    return {
        upper,
        middle,
        lower,
        bbwPct: currentBbw,
        bbwPercentile,
        isSqueeze: bbwSeries.length >= 25 && bbwPercentile <= 25,
    };
}
export function calcSessionVWAP(bars) {
    if (bars.length === 0)
        return 0;
    const lastTs = bars[bars.length - 1].time;
    const lastDate = new Date(lastTs);
    const utcDayStart = Date.UTC(lastDate.getUTCFullYear(), lastDate.getUTCMonth(), lastDate.getUTCDate());
    // Anchor to UTC day open if at least 6 bars exist today; otherwise use last 48 bars
    const sessionBars = bars.filter((b) => b.time >= utcDayStart);
    const target = sessionBars.length >= 6 ? sessionBars : bars.slice(-48);
    let pv = 0;
    let vol = 0;
    for (const b of target) {
        const tp = (b.high + b.low + b.close) / 3;
        const v = b.volume > 0 ? b.volume : 0;
        pv += tp * v;
        vol += v;
    }
    return vol > 0 ? pv / vol : bars[bars.length - 1].close;
}
export function calcRollingVWAPSeries(bars) {
    if (bars.length === 0)
        return [];
    const out = [];
    let pv = 0;
    let vol = 0;
    let currentDay = -1;
    for (const b of bars) {
        const d = new Date(b.time);
        const dayKey = d.getUTCFullYear() * 1000 + d.getUTCMonth() * 40 + d.getUTCDate();
        if (dayKey !== currentDay) {
            currentDay = dayKey;
            pv = 0;
            vol = 0;
        }
        const tp = (b.high + b.low + b.close) / 3;
        const v = Math.max(b.volume, 0);
        pv += tp * v;
        vol += v;
        out.push({ time: b.time, value: vol > 0 ? pv / vol : b.close });
    }
    return out;
}
export function detectLocalLevels(bars, lookback = 36) {
    if (bars.length < 10) {
        const last = bars[bars.length - 1];
        return {
            rangeHigh: last?.high ?? 0,
            rangeLow: last?.low ?? 0,
            sweep: 'NONE',
        };
    }
    // Prior range excludes the latest 2 candles so we can check if latest swept it
    const priorStart = Math.max(0, bars.length - lookback - 2);
    const priorEnd = bars.length - 2;
    const prior = bars.slice(priorStart, priorEnd);
    let rangeHigh = -Infinity;
    let rangeLow = Infinity;
    for (const b of prior) {
        if (b.high > rangeHigh)
            rangeHigh = b.high;
        if (b.low < rangeLow)
            rangeLow = b.low;
    }
    const last = bars[bars.length - 1];
    const prev = bars[bars.length - 2];
    const sweptLow = (prev.low < rangeLow && prev.close > rangeLow) ||
        (last.low < rangeLow && last.close > rangeLow);
    const sweptHigh = (prev.high > rangeHigh && prev.close < rangeHigh) ||
        (last.high > rangeHigh && last.close < rangeHigh);
    let sweep = 'NONE';
    if (sweptLow && !sweptHigh)
        sweep = 'BULL_SWEEP';
    else if (sweptHigh && !sweptLow)
        sweep = 'BEAR_SWEEP';
    return { rangeHigh, rangeLow, sweep };
}
export function computeTechnicalMetrics(bars, oiHistory = []) {
    const safeBars = bars.length > 0 ? bars : [];
    const lastBar = safeBars[safeBars.length - 1];
    const lastClose = lastBar?.close ?? 0;
    const closes = safeBars.map((b) => b.close);
    const ema20Arr = calcEMA(closes, 20);
    const ema50Arr = calcEMA(closes, 50);
    const ema20 = ema20Arr[ema20Arr.length - 1] ?? lastClose;
    const ema50 = ema50Arr[ema50Arr.length - 1] ?? lastClose;
    const { adx, plusDi, minusDi } = calcADX(safeBars, 14);
    const atr14 = calcATR(safeBars, 14);
    const atrPct = lastClose > 0 ? (atr14 / lastClose) * 100 : 0;
    const vwap = calcSessionVWAP(safeBars);
    const vwapDistPct = vwap > 0 ? ((lastClose - vwap) / vwap) * 100 : 0;
    const bb = calcBollinger(safeBars, 20, 2);
    const rsi14 = calcRSI(safeBars, 14);
    // Use last completed candle + recent window for RVOL so forming candle doesn't distort too low
    const recentVolWindow = safeBars.slice(-24, -1).map((b) => b.quoteVolume);
    const avgVol = recentVolWindow.length > 0
        ? recentVolWindow.reduce((a, b) => a + b, 0) / recentVolWindow.length
        : 0;
    const prevClosedVol = safeBars.length >= 2 ? safeBars[safeBars.length - 2].quoteVolume : 0;
    const latestVol = Math.max(lastBar?.quoteVolume ?? 0, prevClosedVol);
    const rvol = avgVol > 0 ? latestVol / avgVol : 1;
    // Taker aggressive buy ratio over last 10 bars
    const flowSlice = safeBars.slice(-10);
    let sumBuy = 0;
    let sumQuote = 0;
    for (const b of flowSlice) {
        sumBuy += b.takerBuyQuoteVolume;
        sumQuote += b.quoteVolume;
    }
    const takerBuyRatioPct = sumQuote > 0 ? (sumBuy / sumQuote) * 100 : 50;
    const { rangeHigh, rangeLow, sweep } = detectLocalLevels(safeBars, 36);
    // Recent momentum over last 4 bars
    const refIdx = Math.max(0, safeBars.length - 5);
    const refClose = safeBars[refIdx]?.close ?? lastClose;
    const changeRecentPct = refClose > 0 ? ((lastClose - refClose) / refClose) * 100 : 0;
    // OI delta % across fetched OI history window
    let oiChangePct = null;
    if (oiHistory.length >= 2) {
        const first = oiHistory[0].oiUsd > 0 ? oiHistory[0].oiUsd : oiHistory[0].oi;
        const latest = oiHistory[oiHistory.length - 1].oiUsd > 0
            ? oiHistory[oiHistory.length - 1].oiUsd
            : oiHistory[oiHistory.length - 1].oi;
        if (first > 0) {
            oiChangePct = ((latest - first) / first) * 100;
        }
    }
    return {
        adx14: adx,
        plusDi,
        minusDi,
        atr14,
        atrPct,
        ema20,
        ema50,
        vwap,
        vwapDistPct,
        bbUpper: bb.upper,
        bbMiddle: bb.middle,
        bbLower: bb.lower,
        bbwPct: bb.bbwPct,
        bbwPercentile: bb.bbwPercentile,
        isSqueeze: bb.isSqueeze,
        rsi14,
        rvol,
        takerBuyRatioPct,
        recentSweep: sweep,
        rangeHigh,
        rangeLow,
        changeRecentPct,
        oiChangePct,
    };
}
export function classifyRegime(params) {
    const { metrics, fundingRatePct, spreadPct, depth1PctUsd, priceChange24hPct } = params;
    const atrStopRefPct = Math.max(0.25, Math.min(8.0, metrics.atrPct * 1.15));
    // Layer 1: Liquidity & execution safety gate
    if (spreadPct > 0.18 || (depth1PctUsd > 0 && depth1PctUsd < 35_000)) {
        return {
            regime: 'AVOID_ILLIQUID',
            regimeLabel: 'Likuiditas Tipis',
            strategyName: 'Hindari / Skip Pair',
            strategyBias: 'Hindari',
            summary: 'Spread terlalu lebar atau orderbook ±1% tipis. Risiko slippage dan wick stop-hunt tinggi untuk scalping.',
            reasons: [
                `Spread bid–ask saat ini ${spreadPct.toFixed(3)}% (batas ideal ≤ 0.10%).`,
                `Kedalaman orderbook ±1% sekitar $${Math.round(depth1PctUsd).toLocaleString('en-US')}.`,
            ],
            avoidList: [
                'Jangan pakai market order atau SL ketat ala Gold.',
                'Jangan masuk leverage tinggi di orderbook tipis.',
            ],
            entryChecklist: [
                'Tunggu spread menyempit di bawah 0.08%.',
                'Atau pilih pair lain dengan kedalaman ±1% di atas $100K.',
            ],
            atrStopRefPct,
            riskLevel: 'Ekstrem',
            setupQuality: 15,
        };
    }
    let regime = 'RANGING_CHOP';
    let regimeLabel = 'Ranging / Chop';
    let strategyName = 'Mean Reversion / Sweep Reversal';
    let strategyBias = 'Dua Arah';
    let summary = '';
    const reasons = [];
    const avoidList = [];
    const entryChecklist = [];
    let riskLevel = 'Sedang';
    let baseQuality = 55;
    const oiRising = metrics.oiChangePct !== null && metrics.oiChangePct >= 1.5;
    const oiFalling = metrics.oiChangePct !== null && metrics.oiChangePct <= -2.0;
    // Priority 1: Extreme funding crowding (perpetual squeeze / flush risk)
    if (fundingRatePct >= 0.045 && (metrics.oiChangePct === null || metrics.oiChangePct > -0.5)) {
        regime = 'OVERCROWDED_LONG';
        regimeLabel = 'Crowd Terlalu Long';
        strategyName = 'Waspada Long Flush / Fade';
        strategyBias = 'Short';
        riskLevel = 'Tinggi';
        baseQuality = 68;
        summary = 'Funding rate positif ekstrem menandakan posisi long sangat padat. Rawan dibanting (long liquidation flush) saat momentum melemah.';
        reasons.push(`Funding rate +${fundingRatePct.toFixed(4)}% per interval (jauh di atas netral +0.01%).`);
        if (metrics.oiChangePct !== null) {
            reasons.push(`Perubahan OI ${metrics.oiChangePct >= 0 ? '+' : ''}${metrics.oiChangePct.toFixed(2)}%.`);
        }
        if (metrics.takerBuyRatioPct < 52) {
            reasons.push(`Agresi market buy mulai melemah (${metrics.takerBuyRatioPct.toFixed(1)}%).`);
        }
        avoidList.push('Jangan FOMO mengejar Long di pucuk dengan leverage tinggi.');
        avoidList.push('Hindari masuk Short sebelum ada penolakan harga / gagal breakout.');
        entryChecklist.push('Tunggu sweep di atas high lokal lalu reclaim ke bawah.');
        entryChecklist.push('Konfirmasi Taker Sell dominan (< 48%) & OI mulai turun.');
    }
    else if (fundingRatePct <= -0.045) {
        regime = 'OVERCROWDED_SHORT';
        regimeLabel = 'Crowd Terlalu Short';
        strategyName = 'Potensi Short Squeeze Setup';
        strategyBias = 'Long';
        riskLevel = 'Tinggi';
        baseQuality = 70;
        summary = 'Funding rate negatif ekstrem menunjukkan banyak short terjebak. Rentan memicu lonjakan cepat (short squeeze) bila support bertahan.';
        reasons.push(`Funding rate ${fundingRatePct.toFixed(4)}% (short membayar long cukup besar).`);
        if (metrics.oiChangePct !== null) {
            reasons.push(`Perubahan OI ${metrics.oiChangePct >= 0 ? '+' : ''}${metrics.oiChangePct.toFixed(2)}%.`);
        }
        avoidList.push('Jangan mengejar Short di dekat support / setelah penurunan tajam.');
        entryChecklist.push('Tunggu reklamasi level VWAP atau sweep low lokal.');
        entryChecklist.push('Konfirmasi lonjakan volume & Taker Buy > 53%.');
    }
    else if (metrics.isSqueeze && metrics.adx14 < 26) {
        // Priority 2: Volatility compression preceding expansion
        regime = 'VOLATILITY_SQUEEZE';
        regimeLabel = 'Squeeze (Pra-Breakout)';
        strategyName = 'Bollinger Squeeze Breakout';
        strategyBias = 'Dua Arah';
        riskLevel = 'Sedang';
        baseQuality = metrics.rvol >= 1.2 ? 78 : 71;
        summary = 'Volatilitas menyempit ketat (Bollinger Band Width di persentil bawah). Sering mendahului pergerakan ekspansi cepat.';
        reasons.push(`BB Width di ${metrics.bbwPct.toFixed(2)}% (persentil ${Math.round(metrics.bbwPercentile)} dari histori).`);
        reasons.push(`ADX masih rendah (${metrics.adx14.toFixed(1)}), tanda energi belum dilepas.`);
        if (oiRising) {
            reasons.push(`OI sudah mulai menumpuk (+${metrics.oiChangePct?.toFixed(2)}%) saat harga sempit.`);
        }
        avoidList.push('Jangan pasang posisi terlalu dini sebelum candle close di luar band.');
        avoidList.push('Hindari masuk kalau volume breakout sepi (RVOL < 1.3x).');
        entryChecklist.push('Tunggu close candle tegas di luar Bollinger Band atau range lokal.');
        entryChecklist.push('Wajib konfirmasi RVOL ≥ 1.5x & Taker Flow searah breakout.');
        entryChecklist.push(`Gunakan jarak SL adaptif sekitar ${atrStopRefPct.toFixed(2)}% (1.15× ATR).`);
    }
    else if (metrics.adx14 >= 25 && metrics.plusDi > metrics.minusDi) {
        // Priority 3: Strong bullish trend
        const overextended = metrics.vwapDistPct > 2.5 || priceChange24hPct > 35;
        regime = 'STRONG_TREND_UP';
        regimeLabel = overextended ? 'Trend Naik (Extended)' : 'Strong Trend Naik';
        strategyName = 'VWAP & EMA Pullback (Long)';
        strategyBias = 'Long';
        riskLevel = overextended ? 'Tinggi' : 'Sedang';
        baseQuality = overextended ? 62 : oiRising ? 82 : 74;
        summary = overextended
            ? 'Trend naik kuat tapi harga sudah jauh di atas VWAP. Tunggu retracement sehat daripada mengejar pucuk.'
            : 'Struktur tren naik aktif dengan momentum terkonfirmasi. Fokus cari pullback terukur ke area VWAP atau EMA 20.';
        reasons.push(`ADX(14) ${metrics.adx14.toFixed(1)} (+DI ${metrics.plusDi.toFixed(1)} > -DI ${metrics.minusDi.toFixed(1)}).`);
        reasons.push(`Jarak dari VWAP: ${metrics.vwapDistPct >= 0 ? '+' : ''}${metrics.vwapDistPct.toFixed(2)}%.`);
        if (oiRising)
            reasons.push(`OI naik (+${metrics.oiChangePct?.toFixed(2)}%), indikasi uang baru masuk.`);
        else if (oiFalling)
            reasons.push(`OI turun (${metrics.oiChangePct?.toFixed(2)}%), sebagian dorongan berasal dari short covering.`);
        avoidList.push('Jangan melawan tren (counter-short) hanya karena RSI tinggi.');
        if (overextended)
            avoidList.push('Jangan market buy saat candle jauh terpisah dari EMA 20.');
        entryChecklist.push('Tunggu pullback mendekati VWAP atau EMA 20 dengan candle rejection.');
        entryChecklist.push('Konfirmasi Taker Buy kembali > 52% saat harga memantul.');
        entryChecklist.push(`Referensi SL di bawah swing lokal / ±${atrStopRefPct.toFixed(2)}%.`);
    }
    else if (metrics.adx14 >= 25 && metrics.minusDi > metrics.plusDi) {
        // Priority 3b: Strong bearish trend
        const overextended = metrics.vwapDistPct < -2.5 || priceChange24hPct < -30;
        regime = 'STRONG_TREND_DOWN';
        regimeLabel = overextended ? 'Trend Turun (Extended)' : 'Strong Trend Turun';
        strategyName = 'VWAP & EMA Pullback (Short)';
        strategyBias = 'Short';
        riskLevel = overextended ? 'Tinggi' : 'Sedang';
        baseQuality = overextended ? 60 : oiRising ? 80 : 72;
        summary = overextended
            ? 'Tekanan turun tajam dan sudah menjauh dari VWAP. Hati-hati pantulan cepat (dead cat bounce) bila entry terlalu bawah.'
            : 'Struktur tren turun aktif. Cari pantulan lemah (retest) ke area VWAP atau EMA 20 untuk ikuti arah dominan.';
        reasons.push(`ADX(14) ${metrics.adx14.toFixed(1)} (-DI ${metrics.minusDi.toFixed(1)} > +DI ${metrics.plusDi.toFixed(1)}).`);
        reasons.push(`Jarak dari VWAP: ${metrics.vwapDistPct.toFixed(2)}%.`);
        if (oiRising)
            reasons.push(`OI naik (+${metrics.oiChangePct?.toFixed(2)}%), posisi short baru aktif mendorong harga.`);
        avoidList.push('Jangan tangkap pisau jatuh (buy bottom) tanpa konfirmasi sweep & reclaim.');
        entryChecklist.push('Tunggu retest ke EMA 20 atau VWAP lalu muncul rejection wick.');
        entryChecklist.push('Konfirmasi Taker Sell dominan (< 48%).');
        entryChecklist.push(`Referensi SL di atas swing high lokal / ±${atrStopRefPct.toFixed(2)}%.`);
    }
    else {
        // Default: Ranging / choppy market
        regime = 'RANGING_CHOP';
        regimeLabel = metrics.recentSweep !== 'NONE' ? 'Range + Sweep Terdeteksi' : 'Ranging / Chop';
        strategyName = 'Liquidity Sweep Reversal';
        strategyBias =
            metrics.recentSweep === 'BULL_SWEEP'
                ? 'Long'
                : metrics.recentSweep === 'BEAR_SWEEP'
                    ? 'Short'
                    : 'Dua Arah';
        riskLevel = 'Sedang';
        baseQuality = metrics.recentSweep !== 'NONE' ? 77 : 52;
        summary =
            metrics.recentSweep === 'BULL_SWEEP'
                ? 'Harga baru menyapu low lokal lalu kembali masuk range. Setup reversal ke arah VWAP patut dipantau.'
                : metrics.recentSweep === 'BEAR_SWEEP'
                    ? 'Harga baru menyapu high lokal lalu kembali turun ke range. Waspada fakeout breakout.'
                    : 'Pasar bergerak menyamping (ADX rendah). Hindari kejar breakout; lebih aman pantau ujung range dan area likuiditas.';
        reasons.push(`ADX(14) ${metrics.adx14.toFixed(1)} (< 25, tren belum terbentuk kuat).`);
        if (metrics.recentSweep !== 'NONE') {
            reasons.push(metrics.recentSweep === 'BULL_SWEEP'
                ? 'Sinyal liquidity sweep di bawah range low lokal terdeteksi.'
                : 'Sinyal liquidity sweep di atas range high lokal terdeteksi.');
        }
        else {
            reasons.push(`Harga berada ${Math.abs(metrics.vwapDistPct).toFixed(2)}% dari VWAP.`);
        }
        avoidList.push('Jangan pakai strategi breakout / trend-following di tengah range.');
        avoidList.push('Hindari entry di area tengah dekat VWAP (RR buruk).');
        entryChecklist.push('Tunggu sapuan (wick) melewati High/Low lokal lalu close masuk lagi.');
        entryChecklist.push('Target pertama: VWAP / midpoint range.');
    }
    // Deterministic liquidity + flow bonus/penalty for sorting candidates
    let quality = baseQuality;
    if (spreadPct <= 0.03)
        quality += 8;
    else if (spreadPct <= 0.06)
        quality += 4;
    else if (spreadPct >= 0.12)
        quality -= 10;
    if (depth1PctUsd >= 500_000)
        quality += 6;
    else if (depth1PctUsd >= 150_000)
        quality += 3;
    else if (depth1PctUsd < 75_000)
        quality -= 8;
    if (metrics.rvol >= 1.8 && metrics.rvol <= 8)
        quality += 6;
    else if (metrics.rvol > 12)
        quality -= 4; // parabolic / whipsaw warning
    if (metrics.atrPct >= 0.45 && metrics.atrPct <= 2.8)
        quality += 4;
    else if (metrics.atrPct > 5.0)
        quality -= 8; // too erratic for disciplined scalp
    const setupQuality = Math.max(10, Math.min(98, Math.round(quality)));
    return {
        regime,
        regimeLabel,
        strategyName,
        strategyBias,
        summary,
        reasons,
        avoidList,
        entryChecklist,
        atrStopRefPct,
        riskLevel,
        setupQuality,
    };
}
export function analyzeOrderbook(rawBids, rawAsks, fallbackMidPrice = 0) {
    let bidCum = 0;
    const bids = rawBids
        .map(([pStr, qStr]) => {
        const price = Number(pStr);
        const qty = Number(qStr);
        const notionalUsd = price * qty;
        return { price, qty, notionalUsd, cumulativeUsd: 0 };
    })
        .filter((lvl) => Number.isFinite(lvl.price) && lvl.price > 0 && Number.isFinite(lvl.qty) && lvl.qty > 0)
        .sort((a, b) => b.price - a.price)
        .map((lvl) => {
        bidCum += lvl.notionalUsd;
        return { ...lvl, cumulativeUsd: bidCum };
    });
    let askCum = 0;
    const asks = rawAsks
        .map(([pStr, qStr]) => {
        const price = Number(pStr);
        const qty = Number(qStr);
        const notionalUsd = price * qty;
        return { price, qty, notionalUsd, cumulativeUsd: 0 };
    })
        .filter((lvl) => Number.isFinite(lvl.price) && lvl.price > 0 && Number.isFinite(lvl.qty) && lvl.qty > 0)
        .sort((a, b) => a.price - b.price)
        .map((lvl) => {
        askCum += lvl.notionalUsd;
        return { ...lvl, cumulativeUsd: askCum };
    });
    const bestBid = bids[0]?.price ?? fallbackMidPrice;
    const bestAsk = asks[0]?.price ?? fallbackMidPrice;
    const midPrice = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : fallbackMidPrice;
    const spreadPct = midPrice > 0 && bestAsk >= bestBid ? ((bestAsk - bestBid) / midPrice) * 100 : 0;
    let bidDepth05 = 0;
    let askDepth05 = 0;
    let bidDepth1 = 0;
    let askDepth1 = 0;
    let bidDepth2 = 0;
    let askDepth2 = 0;
    for (const b of bids) {
        const dist = midPrice > 0 ? ((midPrice - b.price) / midPrice) * 100 : 0;
        if (dist <= 0.5)
            bidDepth05 += b.notionalUsd;
        if (dist <= 1.0)
            bidDepth1 += b.notionalUsd;
        if (dist <= 2.0)
            bidDepth2 += b.notionalUsd;
    }
    for (const a of asks) {
        const dist = midPrice > 0 ? ((a.price - midPrice) / midPrice) * 100 : 0;
        if (dist <= 0.5)
            askDepth05 += a.notionalUsd;
        if (dist <= 1.0)
            askDepth1 += a.notionalUsd;
        if (dist <= 2.0)
            askDepth2 += a.notionalUsd;
    }
    const total1Pct = bidDepth1 + askDepth1;
    const imbalancePct = total1Pct > 0 ? ((bidDepth1 - askDepth1) / total1Pct) * 100 : 0;
    // Detect notable walls relative to median orderbook level notional
    const allNotionals = [...bids, ...asks].map((l) => l.notionalUsd).sort((a, b) => a - b);
    const medianNotional = allNotionals.length > 0 ? allNotionals[Math.floor(allNotionals.length / 2)] : 0;
    const wallThreshold = Math.max(medianNotional * 3.5, 10_000);
    const bidWalls = bids
        .filter((b) => b.notionalUsd >= wallThreshold)
        .sort((a, b) => b.notionalUsd - a.notionalUsd)
        .slice(0, 3)
        .map((b) => ({
        side: 'bid',
        price: b.price,
        notionalUsd: b.notionalUsd,
        distancePct: midPrice > 0 ? ((b.price - midPrice) / midPrice) * 100 : 0,
        strengthRatio: medianNotional > 0 ? b.notionalUsd / medianNotional : 1,
    }));
    const askWalls = asks
        .filter((a) => a.notionalUsd >= wallThreshold)
        .sort((a, b) => b.notionalUsd - a.notionalUsd)
        .slice(0, 3)
        .map((a) => ({
        side: 'ask',
        price: a.price,
        notionalUsd: a.notionalUsd,
        distancePct: midPrice > 0 ? ((a.price - midPrice) / midPrice) * 100 : 0,
        strengthRatio: medianNotional > 0 ? a.notionalUsd / medianNotional : 1,
    }));
    return {
        bids: bids.slice(0, 20),
        asks: asks.slice(0, 20),
        metrics: {
            bestBid,
            bestAsk,
            midPrice,
            spreadPct,
            depth05PctUsd: bidDepth05 + askDepth05,
            depth1PctUsd: bidDepth1 + askDepth1,
            depth2PctUsd: bidDepth2 + askDepth2,
            bidDepth1PctUsd: bidDepth1,
            askDepth1PctUsd: askDepth1,
            imbalancePct,
            bidWalls,
            askWalls,
        },
    };
}
export function getHtfInterval(interval) {
    switch (interval) {
        case '1m':
        case '3m':
            return '15m';
        case '5m':
            return '30m';
        case '15m':
            return '1h';
        case '30m':
        case '1h':
            return '4h';
        case '4h':
        case '1d':
            return '1d';
        default:
            return '1h';
    }
}
export function intervalToMs(interval) {
    switch (interval) {
        case '1m':
            return 60_000;
        case '3m':
            return 3 * 60_000;
        case '5m':
            return 5 * 60_000;
        case '15m':
            return 15 * 60_000;
        case '30m':
            return 30 * 60_000;
        case '1h':
            return 60 * 60_000;
        case '4h':
            return 4 * 60 * 60_000;
        case '1d':
            return 24 * 60 * 60_000;
        default:
            return 15 * 60_000;
    }
}
export function resampleBarsToHtf(bars, targetInterval) {
    if (bars.length === 0)
        return [];
    const bucketMs = intervalToMs(targetInterval);
    const out = [];
    let curBucket = -1;
    let acc = null;
    for (const b of bars) {
        const bucket = Math.floor(b.time / bucketMs) * bucketMs;
        if (bucket !== curBucket || !acc) {
            if (acc)
                out.push(acc);
            curBucket = bucket;
            acc = {
                time: bucket,
                open: b.open,
                high: b.high,
                low: b.low,
                close: b.close,
                volume: b.volume,
                quoteVolume: b.quoteVolume,
                takerBuyQuoteVolume: b.takerBuyQuoteVolume,
                takerSellQuoteVolume: b.takerSellQuoteVolume,
                takerDelta: b.takerDelta,
                trades: b.trades,
            };
        }
        else {
            acc.high = Math.max(acc.high, b.high);
            acc.low = Math.min(acc.low, b.low);
            acc.close = b.close;
            acc.volume += b.volume;
            acc.quoteVolume += b.quoteVolume;
            acc.takerBuyQuoteVolume += b.takerBuyQuoteVolume;
            acc.takerSellQuoteVolume += b.takerSellQuoteVolume;
            acc.takerDelta += b.takerDelta;
            acc.trades += b.trades;
        }
    }
    if (acc)
        out.push(acc);
    return out;
}
export function computeHtfContext(htfBars, interval) {
    if (htfBars.length < 22) {
        return {
            interval,
            bias: 'NEUTRAL',
            ema20: 0,
            ema50: 0,
            vwap: 0,
            adx14: 0,
            detail: `Data HTF ${interval} belum cukup`,
        };
    }
    const closes = htfBars.map((b) => b.close);
    const ema20Arr = calcEMA(closes, 20);
    const ema50Arr = calcEMA(closes, Math.min(50, closes.length));
    const ema20 = ema20Arr[ema20Arr.length - 1] ?? closes[closes.length - 1];
    const ema50 = ema50Arr[ema50Arr.length - 1] ?? ema20;
    const lastClose = closes[closes.length - 1] ?? 0;
    const vwap = calcSessionVWAP(htfBars);
    const { adx, plusDi, minusDi } = calcADX(htfBars, 14);
    let bias = 'NEUTRAL';
    const aboveEma50 = lastClose > ema50 * 1.001;
    const belowEma50 = lastClose < ema50 * 0.999;
    if (aboveEma50 && ema20 >= ema50 * 0.998 && (lastClose >= ema20 * 0.994 || plusDi > minusDi + 2)) {
        bias = 'LONG';
    }
    else if (belowEma50 && ema20 <= ema50 * 1.002 && (lastClose <= ema20 * 1.006 || minusDi > plusDi + 2)) {
        bias = 'SHORT';
    }
    const detail = bias === 'LONG'
        ? `${interval} Bullish (Harga > EMA50, ADX ${adx.toFixed(0)})`
        : bias === 'SHORT'
            ? `${interval} Bearish (Harga < EMA50, ADX ${adx.toFixed(0)})`
            : `${interval} Netral / Transisi`;
    return {
        interval,
        bias,
        ema20,
        ema50,
        vwap,
        adx14: adx,
        detail,
    };
}
export function buildExecutionPlan(params) {
    const { symbol, interval = '15m', price, bars, metrics, analysis, fundingRatePct, nextFundingTime, nowMs = Date.now(), spreadPct, depth1PctUsd, imbalancePct, btcEnvironment = 'CONDUSIVE', htfContext, enforceHtf = true, } = params;
    const htfInterval = htfContext?.interval ?? getHtfInterval(interval);
    const effectiveHtf = htfContext ?? {
        interval: htfInterval,
        bias: 'NEUTRAL',
        ema20: metrics.ema20,
        ema50: metrics.ema50,
        vwap: metrics.vwap,
        adx14: metrics.adx14,
        detail: `HTF ${htfInterval} netral`,
    };
    const isBtc = symbol === 'BTCUSDT';
    const factors = [];
    // 1. Directional Trend Strength (ADX + DI)
    if (metrics.adx14 >= 22 && metrics.plusDi > metrics.minusDi + 2) {
        factors.push({
            label: 'Trend ADX',
            vote: 'LONG',
            detail: `ADX ${metrics.adx14.toFixed(1)}, +DI > -DI`,
        });
    }
    else if (metrics.adx14 >= 22 && metrics.minusDi > metrics.plusDi + 2) {
        factors.push({
            label: 'Trend ADX',
            vote: 'SHORT',
            detail: `ADX ${metrics.adx14.toFixed(1)}, -DI > +DI`,
        });
    }
    else {
        factors.push({
            label: 'Trend ADX',
            vote: 'NEUTRAL',
            detail: `ADX ${metrics.adx14.toFixed(1)} (lemah/range)`,
        });
    }
    // 2. Price vs Session VWAP
    if (metrics.vwapDistPct >= 0.15) {
        factors.push({
            label: 'Posisi VWAP',
            vote: 'LONG',
            detail: `Di atas VWAP (+${metrics.vwapDistPct.toFixed(2)}%)`,
        });
    }
    else if (metrics.vwapDistPct <= -0.15) {
        factors.push({
            label: 'Posisi VWAP',
            vote: 'SHORT',
            detail: `Di bawah VWAP (${metrics.vwapDistPct.toFixed(2)}%)`,
        });
    }
    else {
        factors.push({
            label: 'Posisi VWAP',
            vote: 'NEUTRAL',
            detail: 'Tepat di sekitar VWAP',
        });
    }
    // 3. EMA 20 vs EMA 50 Structure
    if (metrics.ema20 > metrics.ema50 && price >= metrics.ema20 * 0.996) {
        factors.push({
            label: 'Struktur EMA',
            vote: 'LONG',
            detail: 'EMA20 > EMA50, harga bertahan di atas',
        });
    }
    else if (metrics.ema20 < metrics.ema50 && price <= metrics.ema20 * 1.004) {
        factors.push({
            label: 'Struktur EMA',
            vote: 'SHORT',
            detail: 'EMA20 < EMA50, harga tertahan di bawah',
        });
    }
    else {
        factors.push({
            label: 'Struktur EMA',
            vote: 'NEUTRAL',
            detail: 'EMA mendatar / transisi',
        });
    }
    // 4. Aggressive Orderflow (Taker Buy vs Sell)
    if (metrics.takerBuyRatioPct >= 53) {
        factors.push({
            label: 'Taker Flow',
            vote: 'LONG',
            detail: `Market buy dominan (${metrics.takerBuyRatioPct.toFixed(1)}%)`,
        });
    }
    else if (metrics.takerBuyRatioPct <= 47) {
        factors.push({
            label: 'Taker Flow',
            vote: 'SHORT',
            detail: `Market sell dominan (${(100 - metrics.takerBuyRatioPct).toFixed(1)}%)`,
        });
    }
    else {
        factors.push({
            label: 'Taker Flow',
            vote: 'NEUTRAL',
            detail: `Seimbang (${metrics.takerBuyRatioPct.toFixed(1)}% buy)`,
        });
    }
    // 5. Open Interest Confirmation
    if (metrics.oiChangePct !== null && metrics.oiChangePct >= 1.2) {
        if (metrics.changeRecentPct >= 0.2) {
            factors.push({
                label: 'Open Interest',
                vote: 'LONG',
                detail: `OI +${metrics.oiChangePct.toFixed(2)}% searah naik`,
            });
        }
        else if (metrics.changeRecentPct <= -0.2) {
            factors.push({
                label: 'Open Interest',
                vote: 'SHORT',
                detail: `OI +${metrics.oiChangePct.toFixed(2)}% searah turun`,
            });
        }
        else {
            factors.push({
                label: 'Open Interest',
                vote: 'NEUTRAL',
                detail: `OI +${metrics.oiChangePct.toFixed(2)}% (akumulasi)`,
            });
        }
    }
    else {
        factors.push({
            label: 'Open Interest',
            vote: 'NEUTRAL',
            detail: metrics.oiChangePct === null
                ? 'Data OI tidak tersedia'
                : `OI ${metrics.oiChangePct >= 0 ? '+' : ''}${metrics.oiChangePct.toFixed(2)}%`,
        });
    }
    // 6. Contrarian Funding Rate (Crowd Positioning)
    if (fundingRatePct <= -0.035) {
        factors.push({
            label: 'Funding Rate',
            vote: 'LONG',
            detail: `Short padat (${fundingRatePct.toFixed(4)}%)`,
        });
    }
    else if (fundingRatePct >= 0.04) {
        factors.push({
            label: 'Funding Rate',
            vote: 'SHORT',
            detail: `Long padat (+${fundingRatePct.toFixed(4)}%)`,
        });
    }
    else {
        factors.push({
            label: 'Funding Rate',
            vote: 'NEUTRAL',
            detail: `Netral (${fundingRatePct >= 0 ? '+' : ''}${fundingRatePct.toFixed(4)}%)`,
        });
    }
    // 7. Shallow Orderbook Imbalance (±1%)
    if (imbalancePct >= 14) {
        factors.push({
            label: 'Orderbook ±1%',
            vote: 'LONG',
            detail: `Antrean bid lebih tebal (+${imbalancePct.toFixed(0)}%)`,
        });
    }
    else if (imbalancePct <= -14) {
        factors.push({
            label: 'Orderbook ±1%',
            vote: 'SHORT',
            detail: `Antrean ask lebih tebal (${imbalancePct.toFixed(0)}%)`,
        });
    }
    else {
        factors.push({
            label: 'Orderbook ±1%',
            vote: 'NEUTRAL',
            detail: `Seimbang (${imbalancePct >= 0 ? '+' : ''}${imbalancePct.toFixed(0)}%)`,
        });
    }
    // 8. Local Liquidity Sweep Signal
    if (metrics.recentSweep === 'BULL_SWEEP') {
        factors.push({
            label: 'Liquidity Sweep',
            vote: 'LONG',
            detail: 'Sapuan low lokal + reclaim',
        });
    }
    else if (metrics.recentSweep === 'BEAR_SWEEP') {
        factors.push({
            label: 'Liquidity Sweep',
            vote: 'SHORT',
            detail: 'Sapuan high lokal + gagal tembus',
        });
    }
    else {
        factors.push({
            label: 'Liquidity Sweep',
            vote: 'NEUTRAL',
            detail: 'Belum ada sapuan range',
        });
    }
    // 9. Higher-Timeframe (HTF) Structural Bias
    factors.push({
        label: `Tren HTF (${effectiveHtf.interval})`,
        vote: effectiveHtf.bias,
        detail: effectiveHtf.detail,
    });
    const longScore = factors.filter((f) => f.vote === 'LONG').length;
    const shortScore = factors.filter((f) => f.vote === 'SHORT').length;
    const totalFactors = factors.length;
    let action = 'WAIT';
    let invalidationNote = 'Tunggu konfluensi sesuai regime pasar saat ini.';
    let marketOrderWarning = null;
    let strategyMode = 'TREND';
    let strategyModeLabel = 'Trend Pullback';
    let forceLimitPullback = false;
    const vAdx = factors[0].vote;
    const vVwap = factors[1].vote;
    const vEma = factors[2].vote;
    const vTaker = factors[3].vote;
    const vOi = factors[4].vote;
    const vBook = factors[6].vote;
    const vSweep = factors[7].vote;
    const trendCoreLong = [vAdx, vVwap, vEma, vTaker, vOi, vBook].filter((v) => v === 'LONG').length;
    const trendCoreShort = [vAdx, vVwap, vEma, vTaker, vOi, vBook].filter((v) => v === 'SHORT').length;
    const diff = Math.abs(longScore - shortScore);
    const lastBar = bars && bars.length > 0 ? bars[bars.length - 1] : null;
    const bodySize = lastBar ? Math.abs(lastBar.close - lastBar.open) : 0;
    const lowerWick = lastBar ? Math.min(lastBar.open, lastBar.close) - lastBar.low : 0;
    const upperWick = lastBar ? lastBar.high - Math.max(lastBar.open, lastBar.close) : 0;
    const bullishCandle = !lastBar || lastBar.close >= lastBar.open || lowerWick >= bodySize * 0.65;
    const bearishCandle = !lastBar || lastBar.close <= lastBar.open || upperWick >= bodySize * 0.65;
    const illiquid = analysis.regime === 'AVOID_ILLIQUID' ||
        spreadPct > 0.14 ||
        (depth1PctUsd > 0 && depth1PctUsd < 40_000);
    if (illiquid) {
        strategyMode = 'AVOID';
        strategyModeLabel = 'Hindari Likuiditas';
        action = 'WAIT';
        invalidationNote = `Spread ${spreadPct.toFixed(3)}% atau orderbook ±1% tipis. Market order sangat rawan slippage.`;
    }
    else if (analysis.regime === 'VOLATILITY_SQUEEZE') {
        strategyMode = 'SQUEEZE_WAIT';
        strategyModeLabel = 'Tunggu Breakout';
        if (metrics.rvol < 1.6) {
            action = 'WAIT';
            invalidationNote = `Fase squeeze belum breakout (RVOL ${metrics.rvol.toFixed(2)}x < 1.6x). Tunggu candle close keluar band sebelum entry.`;
        }
        else if (trendCoreLong >= 3 && vVwap === 'LONG' && vEma === 'LONG' && vTaker === 'LONG' && diff >= 2) {
            strategyMode = 'TREND';
            strategyModeLabel = 'Breakout Squeeze';
            if (!isBtc && btcEnvironment === 'RISK_OFF') {
                action = 'WAIT';
                invalidationNote = 'Breakout squeeze Long muncul, tapi BTC sedang dump.';
            }
            else if (enforceHtf && effectiveHtf.bias === 'SHORT') {
                action = 'WAIT';
                invalidationNote = `Breakout Long diblokir filter HTF (${effectiveHtf.interval} masih Bearish).`;
            }
            else {
                action = 'LONG';
                invalidationNote = 'Breakout atas squeeze dengan RVOL tinggi + HTF selaras. Batal jika harga close masuk kembali ke tengah band.';
            }
        }
        else if (trendCoreShort >= 3 && vVwap === 'SHORT' && vEma === 'SHORT' && vTaker === 'SHORT' && diff >= 2) {
            strategyMode = 'TREND';
            strategyModeLabel = 'Breakout Squeeze';
            if (enforceHtf && effectiveHtf.bias === 'LONG') {
                action = 'WAIT';
                invalidationNote = `Breakout Short diblokir filter HTF (${effectiveHtf.interval} masih Bullish).`;
            }
            else {
                action = 'SHORT';
                invalidationNote = 'Breakout bawah squeeze dengan RVOL tinggi + HTF selaras. Batal jika harga close masuk kembali ke tengah band.';
            }
        }
        else {
            action = 'WAIT';
            invalidationNote = 'RVOL squeeze naik tapi arah taker/struktur belum searah. Hindari whipsaw.';
        }
    }
    else if (analysis.regime === 'RANGING_CHOP') {
        strategyMode = 'RANGE';
        strategyModeLabel = 'Range Sweep';
        const bullConfirm = vSweep === 'LONG' && vTaker === 'LONG';
        const bearConfirm = vSweep === 'SHORT' && vTaker === 'SHORT';
        if (bullConfirm && !bearConfirm) {
            if (!isBtc && btcEnvironment === 'RISK_OFF') {
                action = 'WAIT';
                invalidationNote = 'Sweep Long muncul di range, tapi BTC sedang dump.';
            }
            else if (enforceHtf && effectiveHtf.bias === 'SHORT' && effectiveHtf.adx14 >= 26) {
                action = 'WAIT';
                invalidationNote = `Sweep Long ditunda karena HTF ${effectiveHtf.interval} downtrend kuat (ADX ${effectiveHtf.adx14.toFixed(0)}).`;
            }
            else {
                action = 'LONG';
                invalidationNote = 'Reclaim setelah sapuan low lokal + Taker Buy aktif. Batal jika candle close di bawah SL.';
            }
        }
        else if (bearConfirm && !bullConfirm) {
            if (enforceHtf && effectiveHtf.bias === 'LONG' && effectiveHtf.adx14 >= 26) {
                action = 'WAIT';
                invalidationNote = `Sweep Short ditunda karena HTF ${effectiveHtf.interval} uptrend kuat (ADX ${effectiveHtf.adx14.toFixed(0)}).`;
            }
            else {
                action = 'SHORT';
                invalidationNote = 'Reject setelah sapuan high lokal + Taker Sell aktif. Batal jika candle close di atas SL.';
            }
        }
        else {
            action = 'WAIT';
            invalidationNote = `Regime range (VWAP ${metrics.vwapDistPct >= 0 ? '+' : ''}${metrics.vwapDistPct.toFixed(2)}%). Tunggu liquidity sweep + taker reversal yang terkonfirmasi.`;
        }
    }
    else if (analysis.regime === 'OVERCROWDED_LONG' || analysis.regime === 'OVERCROWDED_SHORT') {
        strategyMode = 'CROWDED';
        strategyModeLabel = 'Crowded Reversal';
        if (analysis.regime === 'OVERCROWDED_LONG' && vSweep === 'SHORT' && vTaker === 'SHORT') {
            action = 'SHORT';
            invalidationNote = 'Long terlalu padat + sweep atas & taker sell. Batal jika harga breakout baru di atas SL.';
        }
        else if (analysis.regime === 'OVERCROWDED_SHORT' && vSweep === 'LONG' && vTaker === 'LONG') {
            action = !isBtc && btcEnvironment === 'RISK_OFF' ? 'WAIT' : 'LONG';
            invalidationNote =
                action === 'WAIT'
                    ? 'Short padat + pantulan Long, tapi BTC sedang dump.'
                    : 'Short terlalu padat + sweep bawah & taker buy. Batal jika harga close di bawah SL.';
        }
        else {
            action = 'WAIT';
            invalidationNote = 'Funding ekstrem, tapi belum ada konfirmasi sweep + taker berbalik arah. Jangan nebak pucuk/dasar.';
        }
    }
    else {
        // STRONG_TREND_UP / STRONG_TREND_DOWN — HTF alignment + real pullback/rejection check
        strategyMode = 'TREND';
        strategyModeLabel = 'Trend Pullback';
        if (analysis.regime === 'STRONG_TREND_UP') {
            if (trendCoreLong >= 4 && trendCoreLong > trendCoreShort && diff >= 2 && vTaker === 'LONG') {
                if (!isBtc && btcEnvironment === 'RISK_OFF') {
                    action = 'WAIT';
                    invalidationNote = 'Trend Long kuat, tapi BTC sedang dump. Tunda Long altcoin sampai BTC stabil.';
                }
                else if (enforceHtf && effectiveHtf.bias === 'SHORT') {
                    action = 'WAIT';
                    invalidationNote = `Setup Long ditolak filter HTF (${effectiveHtf.interval} masih Bearish di bawah EMA50).`;
                }
                else if (metrics.vwapDistPct > 2.6) {
                    action = 'WAIT';
                    invalidationNote = `Harga sudah +${metrics.vwapDistPct.toFixed(2)}% di atas VWAP. Terlalu jauh untuk dikejar; tunggu retest ke EMA20/VWAP.`;
                }
                else {
                    const nearValue = price <= metrics.ema20 * 1.008 ||
                        (lastBar ? lastBar.low <= metrics.ema20 * 1.004 : false) ||
                        metrics.vwapDistPct <= 0.75;
                    action = 'LONG';
                    if (!nearValue || !bullishCandle) {
                        forceLimitPullback = true;
                        invalidationNote = 'Trend naik + HTF selaras, pasang LIMIT pullback di area EMA20/VWAP daripada kejar harga.';
                    }
                    else {
                        invalidationNote = 'Pullback near value + konfirmasi candle beli & HTF selaras. Batal jika close di bawah SL.';
                    }
                }
            }
            else {
                action = 'WAIT';
                invalidationNote = 'Uptrend aktif, tapi konfluensi inti/taker belum selaras penuh. Tunggu pullback terkonfirmasi.';
            }
        }
        else {
            // STRONG_TREND_DOWN
            if (trendCoreShort >= 4 && trendCoreShort > trendCoreLong && diff >= 2 && vTaker === 'SHORT') {
                if (enforceHtf && effectiveHtf.bias === 'LONG') {
                    action = 'WAIT';
                    invalidationNote = `Setup Short ditolak filter HTF (${effectiveHtf.interval} masih Bullish di atas EMA50).`;
                }
                else if (metrics.vwapDistPct < -2.6) {
                    action = 'WAIT';
                    invalidationNote = `Harga sudah ${metrics.vwapDistPct.toFixed(2)}% di bawah VWAP. Terlalu jauh untuk short kejar; tunggu retest.`;
                }
                else {
                    const nearValue = price >= metrics.ema20 * 0.992 ||
                        (lastBar ? lastBar.high >= metrics.ema20 * 0.996 : false) ||
                        metrics.vwapDistPct >= -0.75;
                    action = 'SHORT';
                    if (!nearValue || !bearishCandle) {
                        forceLimitPullback = true;
                        invalidationNote = 'Trend turun + HTF selaras, pasang LIMIT retest di area EMA20/VWAP daripada short di dasar.';
                    }
                    else {
                        invalidationNote = 'Retest near value + konfirmasi candle jual & HTF selaras. Batal jika close di atas SL.';
                    }
                }
            }
            else {
                action = 'WAIT';
                invalidationNote = 'Downtrend aktif, tapi konfluensi inti/taker belum selaras penuh. Tunggu reject terkonfirmasi.';
            }
        }
    }
    // Funding settlement proximity warning (within 20m and elevated rate)
    let fundingWarning = null;
    if (nextFundingTime && nextFundingTime > nowMs && Math.abs(fundingRatePct) >= 0.03) {
        const minsLeft = (nextFundingTime - nowMs) / 60_000;
        if (minsLeft <= 20) {
            fundingWarning = `Settlement funding dalam ${Math.max(1, Math.round(minsLeft))} menit (${fundingRatePct >= 0 ? '+' : ''}${fundingRatePct.toFixed(4)}%). Waspada kocokan & biaya funding.`;
        }
    }
    // Determine Entry (Market vs Pullback Limit) first so structural SL measures from actual entry
    const safePrice = price > 0 ? price : 1;
    const atrBaseStopPct = Math.max(0.35, Math.min(6.0, Math.max(metrics.atrPct * 1.15, analysis.atrStopRefPct)));
    let orderType = 'HOLD';
    let orderTypeLabel = 'Tunggu Konfirmasi';
    let marketOrderAllowed = false;
    let entryPrice = safePrice;
    if (action === 'LONG' || action === 'SHORT') {
        const atrRetestLong = metrics.atr14 > 0 ? safePrice - metrics.atr14 * 0.6 : safePrice * 0.996;
        const atrRetestShort = metrics.atr14 > 0 ? safePrice + metrics.atr14 * 0.6 : safePrice * 1.004;
        const pullbackTarget = action === 'LONG'
            ? Math.min(safePrice * 0.9975, Math.max(metrics.ema20, metrics.vwap * 0.999, atrRetestLong))
            : Math.max(safePrice * 1.0025, Math.min(metrics.ema20, metrics.vwap * 1.001, atrRetestShort));
        const hasCleanPullbackTarget = action === 'LONG'
            ? pullbackTarget > safePrice * 0.975 && pullbackTarget < safePrice * 0.9985
            : pullbackTarget < safePrice * 1.025 && pullbackTarget > safePrice * 1.0015;
        const overextendedWrongWay = forceLimitPullback ||
            (action === 'LONG' && metrics.vwapDistPct > 1.5) ||
            (action === 'SHORT' && metrics.vwapDistPct < -1.5);
        if (overextendedWrongWay && hasCleanPullbackTarget) {
            entryPrice = pullbackTarget;
        }
        // Structural Stop Loss from recent 12-bar swing low/high + 0.25 ATR buffer
        let provisionalStopPct = atrBaseStopPct;
        let stopBasis = 'ATR';
        if (bars && bars.length >= 12 && metrics.atr14 > 0) {
            const look = bars.slice(-12);
            const minStopFloor = Math.max(0.35, metrics.atrPct * 0.85);
            const maxStopCeil = Math.min(6.0, Math.max(atrBaseStopPct * 1.65, metrics.atrPct * 2.15));
            if (action === 'LONG') {
                const swingLow = Math.min(...look.map((b) => b.low));
                const structStopPrice = swingLow - metrics.atr14 * 0.25;
                const structPct = entryPrice > structStopPrice ? ((entryPrice - structStopPrice) / entryPrice) * 100 : 0;
                if (structPct >= minStopFloor && structPct <= maxStopCeil) {
                    provisionalStopPct = structPct;
                    stopBasis = 'Struktural';
                }
                else if (structPct > 0) {
                    provisionalStopPct = Math.max(minStopFloor, Math.min(maxStopCeil, structPct));
                    stopBasis = structPct === provisionalStopPct ? 'Struktural' : 'ATR';
                }
            }
            else {
                const swingHigh = Math.max(...look.map((b) => b.high));
                const structStopPrice = swingHigh + metrics.atr14 * 0.25;
                const structPct = structStopPrice > entryPrice ? ((structStopPrice - entryPrice) / entryPrice) * 100 : 0;
                if (structPct >= minStopFloor && structPct <= maxStopCeil) {
                    provisionalStopPct = structPct;
                    stopBasis = 'Struktural';
                }
                else if (structPct > 0) {
                    provisionalStopPct = Math.max(minStopFloor, Math.min(maxStopCeil, structPct));
                    stopBasis = structPct === provisionalStopPct ? 'Struktural' : 'ATR';
                }
            }
        }
        const spreadTight = spreadPct <= 0.06;
        const depthHealthy = depth1PctUsd === 0 || depth1PctUsd >= 75_000;
        const feeTooHighForMarket = provisionalStopPct < 0.70;
        const takerFeeRtPct = 0.10;
        const feeDragCheckR = takerFeeRtPct / provisionalStopPct;
        if (overextendedWrongWay) {
            orderType = 'LIMIT';
            orderTypeLabel = 'Limit Pullback';
            marketOrderAllowed = false;
            marketOrderWarning = forceLimitPullback
                ? 'Harga belum di zona retest ideal (EMA20/VWAP). Pasang Limit Pullback agar RR & WR lebih sehat.'
                : `Harga sudah ${Math.abs(metrics.vwapDistPct).toFixed(2)}% menjauh dari VWAP. Gunakan Limit Pullback.`;
        }
        else if (feeTooHighForMarket) {
            orderType = 'LIMIT';
            orderTypeLabel = 'Limit / Maker';
            marketOrderAllowed = false;
            marketOrderWarning = `SL terlalu tipis (${provisionalStopPct.toFixed(2)}%). Fee Taker 0.10% memakan ${feeDragCheckR.toFixed(2)}R/trade — gunakan Limit (Maker 0.04%).`;
        }
        else if (!spreadTight || !depthHealthy) {
            orderType = 'LIMIT';
            orderTypeLabel = 'Limit Order';
            marketOrderAllowed = false;
            marketOrderWarning = 'Spread/orderbook belum ideal untuk market order. Gunakan limit agar bebas slippage.';
        }
        else {
            orderType = 'MARKET';
            orderTypeLabel = 'Market Order';
            marketOrderAllowed = true;
            if (!isBtc && btcEnvironment === 'CAUTION') {
                marketOrderWarning = 'BTC sedang volatil. Perkecil ukuran posisi 50% bila tetap eksekusi market.';
            }
        }
        if (fundingWarning) {
            marketOrderWarning = marketOrderWarning ? `${marketOrderWarning} ${fundingWarning}` : fundingWarning;
        }
        const takerFeeRt = 0.10;
        const makerFeeRt = 0.04;
        const direction = action === 'SHORT' ? -1 : 1;
        const stopDistPct = provisionalStopPct;
        const stopLoss = entryPrice * (1 - (direction * stopDistPct) / 100);
        const rr1 = 1.5;
        const rr2 = 2.5;
        const tp1Pct = stopDistPct * rr1;
        const tp2Pct = stopDistPct * rr2;
        const tp1 = entryPrice * (1 + (direction * tp1Pct) / 100);
        const tp2 = entryPrice * (1 + (direction * tp2Pct) / 100);
        return {
            action,
            orderType,
            orderTypeLabel,
            strategyMode,
            strategyModeLabel,
            entryPrice,
            stopLoss,
            stopDistPct,
            stopBasis,
            tp1,
            tp1Pct,
            tp2,
            tp2Pct,
            rr1,
            rr2,
            exitPlanSummary: `TP1 ${rr1.toFixed(1)}R (tutup 50%, SL→BE) → TP2 ${rr2.toFixed(1)}R (50%)`,
            longScore,
            shortScore,
            confluenceCount: action === 'LONG' ? longScore : shortScore,
            totalFactors,
            htfInterval: effectiveHtf.interval,
            htfBias: effectiveHtf.bias,
            htfDetail: effectiveHtf.detail,
            marketOrderAllowed,
            marketOrderWarning,
            fundingWarning,
            feeDragTakerR: takerFeeRt / stopDistPct,
            feeDragMakerR: makerFeeRt / stopDistPct,
            factors,
            invalidationNote,
        };
    }
    // WAIT fallback response
    const takerFeeRtPct = 0.10;
    const makerFeeRtPct = 0.04;
    const stopDistPct = atrBaseStopPct;
    const stopLoss = safePrice * (1 - stopDistPct / 100);
    const rr1 = 1.5;
    const rr2 = 2.5;
    const tp1Pct = stopDistPct * rr1;
    const tp2Pct = stopDistPct * rr2;
    return {
        action: 'WAIT',
        orderType: 'HOLD',
        orderTypeLabel: 'Tunggu Konfirmasi',
        strategyMode,
        strategyModeLabel,
        entryPrice: safePrice,
        stopLoss,
        stopDistPct,
        stopBasis: 'ATR',
        tp1: safePrice * (1 + tp1Pct / 100),
        tp1Pct,
        tp2: safePrice * (1 + tp2Pct / 100),
        tp2Pct,
        rr1,
        rr2,
        exitPlanSummary: `TP1 ${rr1.toFixed(1)}R (tutup 50%, SL→BE) → TP2 ${rr2.toFixed(1)}R (50%)`,
        longScore,
        shortScore,
        confluenceCount: Math.max(longScore, shortScore),
        totalFactors,
        htfInterval: effectiveHtf.interval,
        htfBias: effectiveHtf.bias,
        htfDetail: effectiveHtf.detail,
        marketOrderAllowed: false,
        marketOrderWarning: fundingWarning,
        fundingWarning,
        feeDragTakerR: takerFeeRtPct / stopDistPct,
        feeDragMakerR: makerFeeRtPct / stopDistPct,
        factors,
        invalidationNote,
    };
}
export function runHistoricalBacktest(params) {
    const { symbol, interval, bars, feeMode } = params;
    const exitMode = params.exitMode === 'fixed'
        ? 'fixed'
        : params.exitMode === 'trailing_ema'
            ? 'trailing_ema'
            : 'partial_be';
    const htfFilter = params.htfFilter !== false;
    const rrTarget = Math.max(1.0, Math.min(3.0, Number(params.rrTarget ?? 2.5)));
    const tp1Rr = rrTarget <= 1.5 ? Math.max(0.8, Number((rrTarget * 0.67).toFixed(1))) : 1.5;
    const feeRtPct = feeMode === 'maker' ? 0.04 : 0.10;
    const maxHoldBars = params.maxHoldBars ?? (interval === '5m' ? 36 : interval === '15m' ? 32 : 24);
    const warmup = 100;
    const closedEnd = Math.max(warmup + 2, bars.length - 1);
    const htfInterval = getHtfInterval(interval);
    const tfMs = intervalToMs(interval);
    const htfMs = intervalToMs(htfInterval);
    const allHtfBars = resampleBarsToHtf(bars.slice(0, closedEnd), htfInterval);
    // Precompute EMA20 & ATR14 per bar for causal EMA trailing stop in trailing_ema mode
    const allCloses = bars.slice(0, closedEnd).map((b) => b.close);
    const ema20All = calcEMA(allCloses, 20);
    const trades = [];
    const equityCurve = [
        { tradeIndex: 0, time: bars[Math.min(warmup, Math.max(0, closedEnd - 1))]?.time ?? Date.now(), cumGrossR: 0, cumNetR: 0 },
    ];
    let cumGrossR = 0;
    let cumNetR = 0;
    let tp1Hits = 0;
    let limitFills = 0;
    let limitMissed = 0;
    let i = warmup;
    while (i < closedEnd - 3) {
        const slice = bars.slice(i - warmup + 1, i + 1);
        const price = slice[slice.length - 1].close;
        const barCloseTime = bars[i].time + tfMs;
        const closedHtf = allHtfBars.filter((hb) => hb.time + htfMs <= barCloseTime);
        const htfContext = computeHtfContext(closedHtf, htfInterval);
        const metrics = computeTechnicalMetrics(slice, []);
        const analysis = classifyRegime({
            metrics,
            fundingRatePct: 0.01,
            spreadPct: 0.02,
            depth1PctUsd: 250_000,
            priceChange24hPct: 0,
        });
        const plan = buildExecutionPlan({
            symbol,
            interval,
            price,
            bars: slice,
            metrics,
            analysis,
            fundingRatePct: 0.01,
            spreadPct: 0.02,
            depth1PctUsd: 250_000,
            imbalancePct: 0,
            btcEnvironment: 'CONDUSIVE',
            htfContext,
            enforceHtf: htfFilter,
        });
        if (plan.action === 'WAIT') {
            i += 1;
            continue;
        }
        const dir = plan.action === 'LONG' ? 1 : -1;
        const stopDistPct = plan.stopDistPct;
        let entryIdx = i + 1;
        let entryPrice = bars[entryIdx].open;
        // Simulate realistic LIMIT pullback fill when plan targets a deeper price than signal close
        const isPullbackLimit = plan.orderType === 'LIMIT' &&
            (dir === 1 ? plan.entryPrice < price * 0.9985 : plan.entryPrice > price * 1.0015);
        if (isPullbackLimit) {
            let filled = false;
            const maxWaitIdx = Math.min(closedEnd - 2, i + 3);
            for (let w = i + 1; w <= maxWaitIdx; w += 1) {
                const wb = bars[w];
                const limitPrice = plan.entryPrice;
                const limitSl = limitPrice * (1 - (dir * stopDistPct) / 100);
                if (dir === 1) {
                    if (wb.open <= limitPrice) {
                        // Opened already at or below limit; fill at open if above SL
                        if (wb.open > limitSl) {
                            entryIdx = w;
                            entryPrice = wb.open;
                            filled = true;
                            break;
                        }
                        break;
                    }
                    if (wb.low <= limitPrice) {
                        entryIdx = w;
                        entryPrice = limitPrice;
                        filled = true;
                        break;
                    }
                }
                else {
                    if (wb.open >= limitPrice) {
                        if (wb.open < limitSl) {
                            entryIdx = w;
                            entryPrice = wb.open;
                            filled = true;
                            break;
                        }
                        break;
                    }
                    if (wb.high >= limitPrice) {
                        entryIdx = w;
                        entryPrice = limitPrice;
                        filled = true;
                        break;
                    }
                }
            }
            if (!filled) {
                limitMissed += 1;
                i += 2;
                continue;
            }
            limitFills += 1;
        }
        const entryBar = bars[entryIdx];
        const sl = entryPrice * (1 - (dir * stopDistPct) / 100);
        const tp1 = entryPrice * (1 + (dir * stopDistPct * tp1Rr) / 100);
        const tp = entryPrice * (1 + (dir * stopDistPct * rrTarget) / 100);
        const lastIdx = Math.min(closedEnd - 1, entryIdx + maxHoldBars);
        let outcome = 'TIMEOUT';
        let exitPrice = bars[lastIdx].close;
        let exitTime = bars[lastIdx].time;
        let barsHeld = Math.max(1, lastIdx - entryIdx + 1);
        let hitTp1 = false;
        let grossPct = 0;
        if (exitMode === 'fixed') {
            for (let j = entryIdx; j <= lastIdx; j += 1) {
                const b = bars[j];
                const hitSl = dir === 1 ? b.low <= sl : b.high >= sl;
                const hitTp = dir === 1 ? b.high >= tp : b.low <= tp;
                if (hitSl) {
                    outcome = 'SL';
                    exitPrice = sl;
                    exitTime = b.time;
                    barsHeld = j - entryIdx + 1;
                    break;
                }
                if (hitTp) {
                    outcome = 'TP';
                    exitPrice = tp;
                    exitTime = b.time;
                    barsHeld = j - entryIdx + 1;
                    break;
                }
            }
            grossPct =
                dir === 1
                    ? ((exitPrice - entryPrice) / entryPrice) * 100
                    : ((entryPrice - exitPrice) / entryPrice) * 100;
        }
        else if (exitMode === 'trailing_ema') {
            // Partial 35% @ TP1 (1.5R), remaining 65% moves SL to -0.3R and trails EMA20 ± 0.35*ATR up to TP2
            let leg1Closed = false;
            let leg1Pct = 0;
            let leg2Closed = false;
            let leg2Pct = 0;
            let trailingSl = entryPrice * (1 - (dir * stopDistPct * 0.3) / 100);
            for (let j = entryIdx; j <= lastIdx; j += 1) {
                const b = bars[j];
                if (!leg1Closed) {
                    const hitSl = dir === 1 ? b.low <= sl : b.high >= sl;
                    const hitTp1Bar = dir === 1 ? b.high >= tp1 : b.low <= tp1;
                    if (hitSl) {
                        outcome = 'SL';
                        exitPrice = sl;
                        exitTime = b.time;
                        barsHeld = j - entryIdx + 1;
                        leg1Pct = -stopDistPct;
                        leg2Pct = -stopDistPct;
                        leg1Closed = true;
                        leg2Closed = true;
                        break;
                    }
                    if (hitTp1Bar) {
                        leg1Closed = true;
                        hitTp1 = true;
                        tp1Hits += 1;
                        leg1Pct = stopDistPct * tp1Rr;
                    }
                }
                else {
                    // Ratchet trailing SL using previous closed bar's EMA20 + 0.35 * ATR buffer
                    const prevIdx = Math.max(0, j - 1);
                    const prevEma20 = ema20All[prevIdx] ?? entryPrice;
                    const atrBuffer = (metrics.atrPct / 100) * entryPrice * 0.35;
                    if (dir === 1) {
                        trailingSl = Math.max(trailingSl, prevEma20 - atrBuffer);
                    }
                    else {
                        trailingSl = Math.min(trailingSl, prevEma20 + atrBuffer);
                    }
                    const hitTrail = dir === 1 ? b.low <= trailingSl : b.high >= trailingSl;
                    const hitTp2 = dir === 1 ? b.high >= tp : b.low <= tp;
                    if (hitTrail) {
                        outcome = 'TP1_BE';
                        exitPrice = trailingSl;
                        exitTime = b.time;
                        barsHeld = j - entryIdx + 1;
                        leg2Pct =
                            dir === 1
                                ? ((trailingSl - entryPrice) / entryPrice) * 100
                                : ((entryPrice - trailingSl) / entryPrice) * 100;
                        leg2Closed = true;
                        break;
                    }
                    if (hitTp2) {
                        outcome = 'TP';
                        exitPrice = tp;
                        exitTime = b.time;
                        barsHeld = j - entryIdx + 1;
                        leg2Pct = stopDistPct * rrTarget;
                        leg2Closed = true;
                        break;
                    }
                }
            }
            if (!leg1Closed) {
                const timeoutPct = dir === 1
                    ? ((bars[lastIdx].close - entryPrice) / entryPrice) * 100
                    : ((entryPrice - bars[lastIdx].close) / entryPrice) * 100;
                leg1Pct = timeoutPct;
                leg2Pct = timeoutPct;
                outcome = 'TIMEOUT';
            }
            else if (!leg2Closed) {
                const timeoutPct = dir === 1
                    ? ((bars[lastIdx].close - entryPrice) / entryPrice) * 100
                    : ((entryPrice - bars[lastIdx].close) / entryPrice) * 100;
                leg2Pct = timeoutPct;
                outcome = 'TP1_BE';
            }
            grossPct = 0.35 * leg1Pct + 0.65 * leg2Pct;
        }
        else {
            // Partial exit: 50% at TP1 -> move remaining 50% stop to Breakeven (entryPrice) -> target TP2
            let leg1Closed = false;
            let leg1Pct = 0;
            let leg2Closed = false;
            let leg2Pct = 0;
            for (let j = entryIdx; j <= lastIdx; j += 1) {
                const b = bars[j];
                if (!leg1Closed) {
                    const hitSl = dir === 1 ? b.low <= sl : b.high >= sl;
                    const hitTp1Bar = dir === 1 ? b.high >= tp1 : b.low <= tp1;
                    if (hitSl) {
                        outcome = 'SL';
                        exitPrice = sl;
                        exitTime = b.time;
                        barsHeld = j - entryIdx + 1;
                        const lossPct = -stopDistPct;
                        leg1Pct = lossPct;
                        leg2Pct = lossPct;
                        leg1Closed = true;
                        leg2Closed = true;
                        break;
                    }
                    if (hitTp1Bar) {
                        leg1Closed = true;
                        hitTp1 = true;
                        tp1Hits += 1;
                        leg1Pct = stopDistPct * tp1Rr;
                    }
                }
                else {
                    const hitBe = dir === 1 ? b.low <= entryPrice : b.high >= entryPrice;
                    const hitTp2 = dir === 1 ? b.high >= tp : b.low <= tp;
                    if (hitBe) {
                        outcome = 'TP1_BE';
                        exitPrice = entryPrice;
                        exitTime = b.time;
                        barsHeld = j - entryIdx + 1;
                        leg2Pct = 0;
                        leg2Closed = true;
                        break;
                    }
                    if (hitTp2) {
                        outcome = 'TP';
                        exitPrice = tp;
                        exitTime = b.time;
                        barsHeld = j - entryIdx + 1;
                        leg2Pct = stopDistPct * rrTarget;
                        leg2Closed = true;
                        break;
                    }
                }
            }
            if (!leg1Closed) {
                const timeoutPct = dir === 1
                    ? ((bars[lastIdx].close - entryPrice) / entryPrice) * 100
                    : ((entryPrice - bars[lastIdx].close) / entryPrice) * 100;
                leg1Pct = timeoutPct;
                leg2Pct = timeoutPct;
                outcome = 'TIMEOUT';
            }
            else if (!leg2Closed) {
                const timeoutPct = dir === 1
                    ? ((bars[lastIdx].close - entryPrice) / entryPrice) * 100
                    : ((entryPrice - bars[lastIdx].close) / entryPrice) * 100;
                leg2Pct = timeoutPct;
                outcome = 'TP1_BE';
            }
            grossPct = 0.5 * leg1Pct + 0.5 * leg2Pct;
        }
        const netPct = grossPct - feeRtPct;
        const grossR = stopDistPct > 0 ? grossPct / stopDistPct : 0;
        const netR = stopDistPct > 0 ? netPct / stopDistPct : 0;
        cumGrossR += grossR;
        cumNetR += netR;
        trades.push({
            entryTime: entryBar.time,
            exitTime,
            action: plan.action,
            orderType: isPullbackLimit ? 'LIMIT' : 'MARKET',
            entryPrice,
            stopLoss: sl,
            tp,
            exitPrice,
            stopDistPct,
            outcome,
            hitTp1,
            grossR,
            netR,
            netPct,
            barsHeld,
        });
        equityCurve.push({
            tradeIndex: trades.length,
            time: exitTime,
            cumGrossR: Number(cumGrossR.toFixed(3)),
            cumNetR: Number(cumNetR.toFixed(3)),
        });
        i = entryIdx + barsHeld;
    }
    const wins = trades.filter((t) => t.outcome === 'TP' || t.outcome === 'TP1_BE').length;
    const losses = trades.filter((t) => t.outcome === 'SL').length;
    const timeouts = trades.filter((t) => t.outcome === 'TIMEOUT').length;
    const decided = wins + losses;
    const winrateDecidedPct = decided > 0 ? (wins / decided) * 100 : 0;
    const breakEvenWrPct = exitMode === 'partial_be'
        ? (1 / (1 + 0.5 * tp1Rr)) * 100
        : exitMode === 'trailing_ema'
            ? (1 / (1 + Math.max(0.25, 0.35 * tp1Rr - 0.65 * 0.3))) * 100
            : (1 / (1 + rrTarget)) * 100;
    const grossPos = trades.filter((t) => t.netR > 0).reduce((a, b) => a + b.netR, 0);
    const grossNeg = Math.abs(trades.filter((t) => t.netR < 0).reduce((a, b) => a + b.netR, 0));
    const profitFactorNet = grossNeg > 0 ? grossPos / grossNeg : grossPos > 0 ? 99 : 0;
    let peak = 0;
    let maxDrawdownR = 0;
    for (const pt of equityCurve) {
        if (pt.cumNetR > peak)
            peak = pt.cumNetR;
        const dd = peak - pt.cumNetR;
        if (dd > maxDrawdownR)
            maxDrawdownR = dd;
    }
    const calcSide = (side) => {
        const subset = trades.filter((t) => t.action === side);
        const w = subset.filter((t) => t.outcome === 'TP' || t.outcome === 'TP1_BE').length;
        const l = subset.filter((t) => t.outcome === 'SL').length;
        return {
            trades: subset.length,
            wins: w,
            losses: l,
            winratePct: w + l > 0 ? (w / (w + l)) * 100 : 0,
            netR: Number(subset.reduce((a, b) => a + b.netR, 0).toFixed(2)),
        };
    };
    const spanMs = closedEnd >= 2 ? bars[closedEnd - 1].time - bars[0].time : 0;
    const periodDays = spanMs / (1000 * 60 * 60 * 24);
    return {
        symbol,
        interval,
        feeMode,
        feeRtPct,
        exitMode,
        htfFilter,
        tp1Rr,
        rrTarget,
        barsTested: closedEnd,
        periodDays: Number(periodDays.toFixed(1)),
        totalTrades: trades.length,
        limitFills,
        limitMissed,
        wins,
        tp1Hits,
        losses,
        timeouts,
        winrateDecidedPct: Number(winrateDecidedPct.toFixed(1)),
        breakEvenWrPct: Number(breakEvenWrPct.toFixed(1)),
        totalGrossR: Number(cumGrossR.toFixed(2)),
        totalNetR: Number(cumNetR.toFixed(2)),
        avgGrossR: trades.length > 0 ? Number((cumGrossR / trades.length).toFixed(3)) : 0,
        avgNetR: trades.length > 0 ? Number((cumNetR / trades.length).toFixed(3)) : 0,
        profitFactorNet: Number(profitFactorNet.toFixed(2)),
        maxDrawdownR: Number(maxDrawdownR.toFixed(2)),
        longStats: calcSide('LONG'),
        shortStats: calcSide('SHORT'),
        equityCurve,
        recentTrades: trades.slice(-15).reverse(),
        updatedAt: Date.now(),
        cached: false,
    };
}
export function evaluateJournalSignal(item, bars) {
    const now = Date.now();
    const dir = item.action === 'LONG' ? 1 : -1;
    const feeRtPct = item.feeMode === 'maker' ? 0.04 : 0.10;
    const futureBars = bars.filter((b) => b.time >= item.recordedAt);
    if (futureBars.length === 0) {
        return {
            id: item.id,
            status: 'OPEN',
            hitTp1: false,
            exitPrice: null,
            exitTime: null,
            netR: null,
            evaluatedAt: now,
        };
    }
    let hitTp1 = false;
    let leg1Pct = 0;
    for (const b of futureBars) {
        if (!hitTp1) {
            const hitSl = dir === 1 ? b.low <= item.stopLoss : b.high >= item.stopLoss;
            const hitTp1Bar = dir === 1 ? b.high >= item.tp1 : b.low <= item.tp1;
            if (hitSl) {
                const netPct = -item.stopDistPct - feeRtPct;
                return {
                    id: item.id,
                    status: 'SL',
                    hitTp1: false,
                    exitPrice: item.stopLoss,
                    exitTime: b.time,
                    netR: item.stopDistPct > 0 ? Number((netPct / item.stopDistPct).toFixed(2)) : -1,
                    evaluatedAt: now,
                };
            }
            if (hitTp1Bar) {
                hitTp1 = true;
                leg1Pct =
                    dir === 1
                        ? ((item.tp1 - item.entryPrice) / item.entryPrice) * 100
                        : ((item.entryPrice - item.tp1) / item.entryPrice) * 100;
            }
        }
        else {
            const hitBe = dir === 1 ? b.low <= item.entryPrice : b.high >= item.entryPrice;
            const hitTp2 = dir === 1 ? b.high >= item.tp2 : b.low <= item.tp2;
            if (hitBe) {
                const grossPct = 0.5 * leg1Pct;
                const netPct = grossPct - feeRtPct;
                return {
                    id: item.id,
                    status: 'TP1_BE',
                    hitTp1: true,
                    exitPrice: item.entryPrice,
                    exitTime: b.time,
                    netR: item.stopDistPct > 0 ? Number((netPct / item.stopDistPct).toFixed(2)) : 0,
                    evaluatedAt: now,
                };
            }
            if (hitTp2) {
                const leg2Pct = dir === 1
                    ? ((item.tp2 - item.entryPrice) / item.entryPrice) * 100
                    : ((item.entryPrice - item.tp2) / item.entryPrice) * 100;
                const grossPct = 0.5 * leg1Pct + 0.5 * leg2Pct;
                const netPct = grossPct - feeRtPct;
                return {
                    id: item.id,
                    status: 'TP2',
                    hitTp1: true,
                    exitPrice: item.tp2,
                    exitTime: b.time,
                    netR: item.stopDistPct > 0 ? Number((netPct / item.stopDistPct).toFixed(2)) : 0,
                    evaluatedAt: now,
                };
            }
        }
    }
    return {
        id: item.id,
        status: 'OPEN',
        hitTp1,
        exitPrice: null,
        exitTime: null,
        netR: null,
        evaluatedAt: now,
    };
}
