var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx, extraExtensions, ignoreCase) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        if (extraExtensions) {
            for (var extension in extraExtensions) {
                var suffix = path.slice(-extension.length);
                if (suffix === extension || ignoreCase && suffix.toLowerCase() === extension.toLowerCase()) {
                    var output = extraExtensions[extension];
                    return output === extension ? path : path.slice(0, -extension.length) + output;
                }
            }
        }
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { analyzeOrderbook, buildExecutionPlan, classifyRegime, computeHtfContext, computeTechnicalMetrics, evaluateJournalSignal, getHtfInterval, runHistoricalBacktest, } from './src/lib/analysis.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const BINANCE_FAPI = 'https://fapi.binance.com';
const COINGECKO_API = 'https://api.coingecko.com/api/v3';
const VALID_SYMBOL_RE = /^[A-Z0-9]{2,20}USDT$/;
const VALID_INTERVALS = new Set(['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1d']);
const VALID_OI_PERIODS = new Set(['5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d']);
const VALID_UNIVERSES = new Set([
    'small_mid',
    'micro_cap',
    'early_breakout',
    'all',
    'high_vol',
]);
const EXCLUDED_BASES = new Set([
    'USDC',
    'FDUSD',
    'TUSD',
    'USDP',
    'DAI',
    'BUSD',
    'EUR',
    'XAU',
    'XAG',
    'PAXG',
]);
function getCached(cache, key) {
    const entry = cache.get(key);
    if (!entry)
        return null;
    if (Date.now() > entry.expiresAt) {
        cache.delete(key);
        return null;
    }
    return entry.data;
}
function setCached(cache, key, data, ttlMs) {
    cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}
const exchangeInfoCache = new Map();
const scannerCache = new Map();
const klinesCache = new Map();
const depthCache = new Map();
const cgMetaCache = new Map();
const narrativeCache = new Map();
const backtestCache = new Map();
const symbolsCache = new Map();
// Simple per-IP rate limit for AI narrative requests
const narrativeRateMap = new Map();
function checkNarrativeRateLimit(ip) {
    const now = Date.now();
    const entry = narrativeRateMap.get(ip);
    if (!entry || now > entry.resetAt) {
        narrativeRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
        return true;
    }
    if (entry.count >= 8)
        return false;
    entry.count += 1;
    return true;
}
// --- Safe Upstream Fetch Helpers ---
async function fetchJson(url, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
            throw new Error(`Upstream HTTP ${res.status}`);
        }
        return (await res.json());
    }
    finally {
        clearTimeout(timer);
    }
}
async function mapWithConcurrency(items, limit, worker) {
    const results = new Array(items.length);
    let cursor = 0;
    async function run() {
        while (cursor < items.length) {
            const idx = cursor;
            cursor += 1;
            results[idx] = await worker(items[idx]);
        }
    }
    const workers = Array.from({ length: Math.min(limit, items.length) }, () => run());
    await Promise.all(workers);
    return results;
}
function normalizeSymbol(raw) {
    if (typeof raw !== 'string')
        return null;
    const cleaned = raw.trim().toUpperCase();
    return VALID_SYMBOL_RE.test(cleaned) ? cleaned : null;
}
function normalizeInterval(raw, fallback = '15m') {
    if (typeof raw !== 'string')
        return fallback;
    const cleaned = raw.trim();
    return VALID_INTERVALS.has(cleaned) ? cleaned : fallback;
}
function normalizeUniverse(raw) {
    if (typeof raw !== 'string')
        return 'small_mid';
    const cleaned = raw.trim();
    return VALID_UNIVERSES.has(cleaned) ? cleaned : 'small_mid';
}
function parseKlines(raw) {
    if (!Array.isArray(raw))
        return [];
    const bars = [];
    for (const row of raw) {
        if (!Array.isArray(row) || row.length < 11)
            continue;
        const quoteVolume = Number(row[7]);
        const takerBuyQuoteVolume = Number(row[10]);
        const takerSellQuoteVolume = Math.max(0, quoteVolume - takerBuyQuoteVolume);
        bars.push({
            time: Number(row[0]),
            open: Number(row[1]),
            high: Number(row[2]),
            low: Number(row[3]),
            close: Number(row[4]),
            volume: Number(row[5]),
            quoteVolume,
            takerBuyQuoteVolume,
            takerSellQuoteVolume,
            takerDelta: takerBuyQuoteVolume - takerSellQuoteVolume,
            trades: Number(row[8]),
        });
    }
    return bars;
}
async function getActivePerpMap() {
    const cached = getCached(exchangeInfoCache, 'active');
    if (cached)
        return cached;
    const info = await fetchJson(`${BINANCE_FAPI}/fapi/v1/exchangeInfo`, 12000);
    const map = new Map();
    for (const s of info.symbols ?? []) {
        if (s.contractType === 'PERPETUAL' &&
            s.quoteAsset === 'USDT' &&
            s.status === 'TRADING' &&
            VALID_SYMBOL_RE.test(s.symbol) &&
            !EXCLUDED_BASES.has(s.baseAsset)) {
            map.set(s.symbol, s.baseAsset);
        }
    }
    setCached(exchangeInfoCache, 'active', map, 30 * 60_000);
    return map;
}
function stripBinanceMultiplier(baseAsset) {
    // Handle Binance contracts like 1000PEPE, 1000SHIB, 1000FLOKI, 1000000MOG
    return baseAsset.replace(/^10+/, '').toUpperCase();
}
async function getCoinGeckoMarketCapMap() {
    const cached = getCached(cgMetaCache, 'cg');
    if (cached)
        return cached;
    const map = new Map();
    try {
        const pages = await Promise.allSettled([
            fetchJson(`${COINGECKO_API}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false`, 7000),
            fetchJson(`${COINGECKO_API}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=2&sparkline=false`, 7000),
        ]);
        for (const res of pages) {
            if (res.status !== 'fulfilled' || !Array.isArray(res.value))
                continue;
            for (const coin of res.value) {
                const key = String(coin.symbol ?? '').toUpperCase();
                if (!key || map.has(key))
                    continue;
                map.set(key, {
                    symbol: `${key}USDT`,
                    baseAsset: key,
                    name: coin.name,
                    marketCapUsd: typeof coin.market_cap === 'number' ? coin.market_cap : null,
                    categories: [],
                });
            }
        }
    }
    catch {
        // Graceful fallback: CoinGecko rate limit should never break Binance scanner
    }
    setCached(cgMetaCache, 'cg', map, map.size > 0 ? 15 * 60_000 : 2 * 60_000);
    return map;
}
async function fetchOiHistory(symbol, interval, limit = 24) {
    const period = VALID_OI_PERIODS.has(interval) ? interval : '5m';
    try {
        const raw = await fetchJson(`${BINANCE_FAPI}/futures/data/openInterestHist?symbol=${encodeURIComponent(symbol)}&period=${encodeURIComponent(period)}&limit=${limit}`, 6000);
        if (!Array.isArray(raw))
            return [];
        return raw.map((item) => ({
            time: Number(item.timestamp),
            oi: Number(item.sumOpenInterest),
            oiUsd: Number(item.sumOpenInterestValue),
        }));
    }
    catch {
        return [];
    }
}
async function buildBtcCompass(btcTicker, btcPremium, timeframe = '15m') {
    const [rawBars15m, rawBarsTf] = await Promise.all([
        fetchJson(`${BINANCE_FAPI}/fapi/v1/klines?symbol=BTCUSDT&interval=15m&limit=100`, 7000).catch(() => []),
        timeframe === '15m'
            ? Promise.resolve(null)
            : fetchJson(`${BINANCE_FAPI}/fapi/v1/klines?symbol=BTCUSDT&interval=${encodeURIComponent(timeframe)}&limit=16`, 6000).catch(() => []),
    ]);
    const bars = parseKlines(rawBars15m);
    const metrics = computeTechnicalMetrics(bars, []);
    const price = Number(btcTicker?.lastPrice ?? bars[bars.length - 1]?.close ?? 0);
    const change24hPct = Number(btcTicker?.priceChangePercent ?? 0);
    const fundingRatePct = Number(btcPremium?.lastFundingRate ?? 0) * 100;
    // 1h change = ~4 bars of 15m
    const bar1hAgo = bars.length >= 5 ? bars[bars.length - 5] : bars[0];
    const change1hPct = bar1hAgo && bar1hAgo.close > 0 ? ((price - bar1hAgo.close) / bar1hAgo.close) * 100 : 0;
    const tfBars = rawBarsTf === null ? bars : parseKlines(rawBarsTf);
    const tfMetrics = computeTechnicalMetrics(tfBars.length >= 6 ? tfBars.slice(0, -1) : tfBars, []);
    const changeRecentTfPct = tfBars.length >= 6 ? tfMetrics.changeRecentPct : change1hPct;
    let altEnvironment = 'CONDUSIVE';
    let altEnvironmentLabel = 'Kondusif untuk Scalping Alt';
    let note = 'Volatilitas BTC stabil. Altcoin berpotensi bergerak sesuai struktur teknikal masing-masing.';
    if (change1hPct <= -1.35 || (change24hPct <= -5.0 && metrics.adx14 >= 26)) {
        altEnvironment = 'RISK_OFF';
        altEnvironmentLabel = 'Waspada BTC Dump';
        note = 'BTC sedang tertekan tajam. Posisi Long altcoin sangat rawan terseret turun meski narasi bagus.';
    }
    else if (Math.abs(change1hPct) >= 0.9 || metrics.atrPct >= 0.75 || Math.abs(fundingRatePct) >= 0.04) {
        altEnvironment = 'CAUTION';
        altEnvironmentLabel = 'BTC Volatil / Hati-hati';
        note = 'BTC mulai bergerak cepat. Kurangi ukuran posisi pada altcoin dan tunggu reaksi setelah BTC tenang.';
    }
    let regimeLabel = 'Sideways Tenang';
    if (metrics.isSqueeze)
        regimeLabel = 'Squeeze (Siap Gerak)';
    else if (metrics.adx14 >= 25 && metrics.plusDi > metrics.minusDi)
        regimeLabel = 'Trend Naik';
    else if (metrics.adx14 >= 25 && metrics.minusDi > metrics.plusDi)
        regimeLabel = 'Trend Turun';
    return {
        symbol: 'BTCUSDT',
        price,
        change24hPct,
        change1hPct,
        changeRecentTfPct,
        fundingRatePct,
        adx14: metrics.adx14,
        atrPct: metrics.atrPct,
        regimeLabel,
        altEnvironment,
        altEnvironmentLabel,
        note,
    };
}
// --- Initialize Shared Gemini Client (Server-Side Only) ---
function createGeminiClient() {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey)
        return null;
    return new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
}
// --- Express App ---
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));
app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: Date.now() });
});
app.get('/api/symbols', async (req, res) => {
    try {
        let all = getCached(symbolsCache, 'all');
        if (!all) {
            const [activePerps, tickers] = await Promise.all([
                getActivePerpMap(),
                fetchJson(`${BINANCE_FAPI}/fapi/v1/ticker/24hr`, 10_000),
            ]);
            const tickerMap = new Map();
            for (const t of tickers)
                tickerMap.set(t.symbol, t);
            all = Array.from(activePerps.entries())
                .map(([symbol, baseAsset]) => {
                const t = tickerMap.get(symbol);
                if (!t)
                    return null;
                const price = Number(t.lastPrice);
                const quoteVolume24hUsd = Number(t.quoteVolume);
                if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(quoteVolume24hUsd)) {
                    return null;
                }
                return {
                    symbol,
                    baseAsset,
                    price,
                    priceChange24hPct: Number(t.priceChangePercent || 0),
                    quoteVolume24hUsd,
                };
            })
                .filter((x) => x !== null)
                .sort((a, b) => b.quoteVolume24hUsd - a.quoteVolume24hUsd);
            setCached(symbolsCache, 'all', all, 60_000);
        }
        const q = typeof req.query.q === 'string' ? req.query.q.trim().toUpperCase().slice(0, 20) : '';
        const symbols = q
            ? all.filter((s) => s.symbol.includes(q) || s.baseAsset.includes(q))
            : all;
        res.json({ symbols, total: all.length });
    }
    catch (err) {
        console.error('Symbols directory error:', err);
        res.status(502).json({ error: 'Gagal memuat daftar kontrak Binance Futures.' });
    }
});
app.get('/api/scanner', async (req, res) => {
    try {
        const timeframe = normalizeInterval(req.query.timeframe, '15m');
        const universe = normalizeUniverse(req.query.universe);
        const confirmedOnly = req.query.confirmed !== '0';
        const cacheKey = `${timeframe}:${universe}:${confirmedOnly ? 'c' : 'l'}`;
        const cached = getCached(scannerCache, cacheKey);
        if (cached && req.query.force !== '1') {
            res.json({ ...cached, cached: true });
            return;
        }
        const [activePerps, tickers, premiums, cgMeta] = await Promise.all([
            getActivePerpMap(),
            fetchJson(`${BINANCE_FAPI}/fapi/v1/ticker/24hr`, 10000),
            fetchJson(`${BINANCE_FAPI}/fapi/v1/premiumIndex`, 8000),
            getCoinGeckoMarketCapMap(),
        ]);
        const tickerMap = new Map();
        for (const t of tickers)
            tickerMap.set(t.symbol, t);
        const premiumMap = new Map();
        for (const p of premiums)
            premiumMap.set(p.symbol, p);
        const btcCompass = await buildBtcCompass(tickerMap.get('BTCUSDT'), premiumMap.get('BTCUSDT'), timeframe);
        const MAJOR_BASES = new Set(['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'AVAX', 'TRX', 'TON', 'SUI', 'LINK']);
        // Pre-filter active USDT-M perpetuals with meaningful activity (avoid completely dead coins)
        const eligible = Array.from(activePerps.entries())
            .map(([symbol, baseAsset]) => {
            const ticker = tickerMap.get(symbol);
            const premium = premiumMap.get(symbol);
            if (!ticker || !premium)
                return null;
            const quoteVol = Number(ticker.quoteVolume);
            const price = Number(ticker.lastPrice);
            const change24h = Number(ticker.priceChangePercent);
            if (!Number.isFinite(quoteVol) || !Number.isFinite(price) || price <= 0)
                return null;
            if (quoteVol < 2_500_000)
                return null; // keep micro-caps down to $2.5M while dropping dead books
            const lookupKey = stripBinanceMultiplier(baseAsset);
            const meta = cgMeta.get(lookupKey) ?? cgMeta.get(baseAsset);
            const marketCapUsd = meta?.marketCapUsd ?? null;
            return {
                symbol,
                baseAsset,
                name: meta?.name,
                marketCapUsd,
                categories: meta?.categories ?? [],
                price,
                markPrice: Number(premium.markPrice || price),
                priceChange24hPct: change24h,
                quoteVolume24hUsd: quoteVol,
                fundingRatePct: Number(premium.lastFundingRate || 0) * 100,
                nextFundingTime: Number(premium.nextFundingTime || 0),
                isMajor: MAJOR_BASES.has(lookupKey) || (marketCapUsd !== null && marketCapUsd >= 10_000_000_000),
                isSmallMid: !MAJOR_BASES.has(lookupKey) &&
                    (marketCapUsd === null || marketCapUsd < 2_500_000_000) &&
                    quoteVol >= 10_000_000 &&
                    quoteVol <= 900_000_000,
                isMicroCap: !MAJOR_BASES.has(lookupKey) &&
                    (marketCapUsd === null || marketCapUsd < 500_000_000) &&
                    quoteVol >= 2_500_000 &&
                    quoteVol <= 30_000_000,
            };
        })
            .filter((x) => x !== null);
        let candidates = eligible;
        if (universe === 'small_mid') {
            const pool = eligible.filter((c) => c.isSmallMid);
            candidates = (pool.length >= 24 ? pool : eligible.filter((c) => !c.isMajor))
                .sort((a, b) => {
                const scoreA = Math.log10(a.quoteVolume24hUsd) * 8 +
                    (Math.abs(a.priceChange24hPct) >= 3 && Math.abs(a.priceChange24hPct) <= 30 ? 12 : 0) +
                    Math.abs(a.fundingRatePct) * 80;
                const scoreB = Math.log10(b.quoteVolume24hUsd) * 8 +
                    (Math.abs(b.priceChange24hPct) >= 3 && Math.abs(b.priceChange24hPct) <= 30 ? 12 : 0) +
                    Math.abs(b.fundingRatePct) * 80;
                return scoreB - scoreA;
            })
                .slice(0, 40);
        }
        else if (universe === 'micro_cap') {
            const pool = eligible.filter((c) => c.isMicroCap);
            candidates = (pool.length >= 16 ? pool : eligible.filter((c) => !c.isMajor))
                .sort((a, b) => {
                const scoreA = Math.log10(a.quoteVolume24hUsd) * 5 +
                    (Math.abs(a.priceChange24hPct) >= 2 && Math.abs(a.priceChange24hPct) <= 25 ? 16 : Math.abs(a.priceChange24hPct) * 0.4) +
                    Math.abs(a.fundingRatePct) * 100;
                const scoreB = Math.log10(b.quoteVolume24hUsd) * 5 +
                    (Math.abs(b.priceChange24hPct) >= 2 && Math.abs(b.priceChange24hPct) <= 25 ? 16 : Math.abs(b.priceChange24hPct) * 0.4) +
                    Math.abs(b.fundingRatePct) * 100;
                return scoreB - scoreA;
            })
                .slice(0, 40);
        }
        else if (universe === 'early_breakout') {
            // Combine active non-exhausted movers AND flat-24h coiled coins so fresh squeezes aren't filtered out before klines
            const activePool = eligible
                .filter((c) => !c.isMajor &&
                c.quoteVolume24hUsd >= 3_500_000 &&
                Math.abs(c.priceChange24hPct) >= 1.2 &&
                Math.abs(c.priceChange24hPct) <= 35)
                .sort((a, b) => {
                const sA = Math.abs(a.priceChange24hPct) * 0.9 + Math.log10(a.quoteVolume24hUsd) * 6;
                const sB = Math.abs(b.priceChange24hPct) * 0.9 + Math.log10(b.quoteVolume24hUsd) * 6;
                return sB - sA;
            })
                .slice(0, 20);
            const activeSet = new Set(activePool.map((c) => c.symbol));
            const flatCoiledPool = eligible
                .filter((c) => !c.isMajor &&
                !activeSet.has(c.symbol) &&
                c.quoteVolume24hUsd >= 4_500_000 &&
                Math.abs(c.priceChange24hPct) < 3.5)
                .sort((a, b) => b.quoteVolume24hUsd - a.quoteVolume24hUsd)
                .slice(0, 22);
            candidates = [...activePool, ...flatCoiledPool].slice(0, 42);
        }
        else if (universe === 'high_vol') {
            candidates = [...eligible]
                .sort((a, b) => b.quoteVolume24hUsd - a.quoteVolume24hUsd)
                .slice(0, 40);
        }
        else {
            const topVol = [...eligible]
                .sort((a, b) => b.quoteVolume24hUsd - a.quoteVolume24hUsd)
                .slice(0, 14);
            const topActiveAlt = eligible
                .filter((c) => !c.isMajor && !topVol.some((t) => t.symbol === c.symbol))
                .sort((a, b) => Math.abs(b.priceChange24hPct) - Math.abs(a.priceChange24hPct))
                .slice(0, 26);
            candidates = [...topVol, ...topActiveAlt].slice(0, 40);
        }
        const htfInterval = getHtfInterval(timeframe);
        // Fetch klines, HTF klines, OI history, and shallow orderbook for each candidate
        const enriched = await mapWithConcurrency(candidates, 6, async (c) => {
            try {
                const [rawKlines, rawHtfKlines, oiHistory, rawDepth] = await Promise.all([
                    fetchJson(`${BINANCE_FAPI}/fapi/v1/klines?symbol=${encodeURIComponent(c.symbol)}&interval=${encodeURIComponent(timeframe)}&limit=100`, 7000),
                    fetchJson(`${BINANCE_FAPI}/fapi/v1/klines?symbol=${encodeURIComponent(c.symbol)}&interval=${encodeURIComponent(htfInterval)}&limit=70`, 6000).catch(() => []),
                    fetchOiHistory(c.symbol, timeframe, 14),
                    fetchJson(`${BINANCE_FAPI}/fapi/v1/depth?symbol=${encodeURIComponent(c.symbol)}&limit=50`, 6000),
                ]);
                const bars = parseKlines(rawKlines);
                if (bars.length < 26)
                    return null;
                const htfBars = parseKlines(rawHtfKlines);
                const evalBars = confirmedOnly ? bars.slice(0, -1) : bars;
                const evalHtfBars = confirmedOnly && htfBars.length >= 23 ? htfBars.slice(0, -1) : htfBars;
                const evalPrice = evalBars[evalBars.length - 1].close;
                const livePrice = bars[bars.length - 1].close;
                const metrics = computeTechnicalMetrics(evalBars, oiHistory);
                const htfContext = computeHtfContext(evalHtfBars, htfInterval);
                const ob = analyzeOrderbook(rawDepth.bids ?? [], rawDepth.asks ?? [], c.markPrice);
                const analysis = classifyRegime({
                    metrics,
                    fundingRatePct: c.fundingRatePct,
                    spreadPct: ob.metrics.spreadPct,
                    depth1PctUsd: ob.metrics.depth1PctUsd,
                    priceChange24hPct: c.priceChange24hPct,
                });
                const execution = buildExecutionPlan({
                    symbol: c.symbol,
                    interval: timeframe,
                    price: evalPrice,
                    bars: evalBars,
                    metrics,
                    analysis,
                    fundingRatePct: c.fundingRatePct,
                    nextFundingTime: c.nextFundingTime,
                    spreadPct: ob.metrics.spreadPct,
                    depth1PctUsd: ob.metrics.depth1PctUsd,
                    imbalancePct: ob.metrics.imbalancePct,
                    btcEnvironment: btcCompass.altEnvironment,
                    htfContext,
                    enforceHtf: true,
                });
                const rsVsBtcPct = c.symbol === 'BTCUSDT' ? 0 : metrics.changeRecentPct - btcCompass.changeRecentTfPct;
                return {
                    symbol: c.symbol,
                    baseAsset: c.baseAsset,
                    name: c.name,
                    categories: c.categories,
                    marketCapUsd: c.marketCapUsd,
                    price: livePrice,
                    markPrice: c.markPrice,
                    priceChange24hPct: c.priceChange24hPct,
                    rsVsBtcPct,
                    quoteVolume24hUsd: c.quoteVolume24hUsd,
                    fundingRatePct: c.fundingRatePct,
                    nextFundingTime: c.nextFundingTime,
                    spreadPct: ob.metrics.spreadPct,
                    depth1PctUsd: ob.metrics.depth1PctUsd,
                    imbalancePct: ob.metrics.imbalancePct,
                    confirmedCandle: confirmedOnly,
                    metrics,
                    analysis,
                    execution,
                    updatedAt: Date.now(),
                };
            }
            catch {
                return null;
            }
        });
        const pairs = enriched
            .filter((r) => r !== null)
            .sort((a, b) => {
            if (universe === 'early_breakout') {
                const scoreA = a.metrics.rvol * 18 +
                    Math.max(0, a.metrics.oiChangePct ?? 0) * 4 +
                    (a.metrics.isSqueeze ? 12 : 0) +
                    Math.max(0, a.rsVsBtcPct) * 3 +
                    (a.execution.action !== 'WAIT' ? 16 : 0);
                const scoreB = b.metrics.rvol * 18 +
                    Math.max(0, b.metrics.oiChangePct ?? 0) * 4 +
                    (b.metrics.isSqueeze ? 12 : 0) +
                    Math.max(0, b.rsVsBtcPct) * 3 +
                    (b.execution.action !== 'WAIT' ? 16 : 0);
                return scoreB - scoreA;
            }
            return b.analysis.setupQuality - a.analysis.setupQuality;
        });
        const payload = {
            timeframe,
            universe,
            confirmedOnly,
            btcCompass,
            pairs,
            totalActivePerps: activePerps.size,
            updatedAt: Date.now(),
            cached: false,
            marketCapSynced: cgMeta.size > 0,
        };
        setCached(scannerCache, cacheKey, payload, 25_000);
        res.json(payload);
    }
    catch (err) {
        console.error('Scanner error:', err);
        res.status(502).json({
            error: 'Gagal mengambil data pasar dari Binance Futures API. Coba beberapa saat lagi.',
        });
    }
});
app.get('/api/klines', async (req, res) => {
    const symbol = normalizeSymbol(req.query.symbol);
    if (!symbol) {
        res.status(400).json({ error: 'Simbol tidak valid. Gunakan format seperti SOLUSDT.' });
        return;
    }
    const interval = normalizeInterval(req.query.interval, '15m');
    const confirmedOnly = req.query.confirmed !== '0';
    const rawLimit = Number(req.query.limit ?? 240);
    const limit = Number.isFinite(rawLimit) ? Math.max(50, Math.min(500, Math.round(rawLimit))) : 240;
    const cacheKey = `${symbol}:${interval}:${limit}:${confirmedOnly ? 'c' : 'l'}`;
    const cached = getCached(klinesCache, cacheKey);
    if (cached && req.query.force !== '1') {
        res.json(cached);
        return;
    }
    const htfInterval = getHtfInterval(interval);
    try {
        const [rawKlines, rawHtfKlines, oiHistory, premiumRaw, depthRaw] = await Promise.all([
            fetchJson(`${BINANCE_FAPI}/fapi/v1/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=${limit}`, 8000),
            fetchJson(`${BINANCE_FAPI}/fapi/v1/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(htfInterval)}&limit=80`, 7000).catch(() => []),
            fetchOiHistory(symbol, interval, 30),
            fetchJson(`${BINANCE_FAPI}/fapi/v1/premiumIndex?symbol=${encodeURIComponent(symbol)}`, 6000).catch(() => null),
            fetchJson(`${BINANCE_FAPI}/fapi/v1/depth?symbol=${encodeURIComponent(symbol)}&limit=50`, 6000).catch(() => null),
        ]);
        const bars = parseKlines(rawKlines);
        if (bars.length === 0) {
            res.status(404).json({ error: `Data candle untuk ${symbol} tidak ditemukan.` });
            return;
        }
        const htfBars = parseKlines(rawHtfKlines);
        const evalBars = confirmedOnly && bars.length >= 26 ? bars.slice(0, -1) : bars;
        const evalHtfBars = confirmedOnly && htfBars.length >= 23 ? htfBars.slice(0, -1) : htfBars;
        const markPrice = Number(premiumRaw?.markPrice ?? bars[bars.length - 1].close);
        const fundingRatePct = Number(premiumRaw?.lastFundingRate ?? 0) * 100;
        const nextFundingTime = Number(premiumRaw?.nextFundingTime || 0);
        const ob = depthRaw
            ? analyzeOrderbook(depthRaw.bids ?? [], depthRaw.asks ?? [], markPrice)
            : null;
        const firstPrice = evalBars[0].close;
        const evalLastPrice = evalBars[evalBars.length - 1].close;
        const roughChange = firstPrice > 0 ? ((evalLastPrice - firstPrice) / firstPrice) * 100 : 0;
        const metrics = computeTechnicalMetrics(evalBars, oiHistory);
        const htfContext = computeHtfContext(evalHtfBars, htfInterval);
        const analysis = classifyRegime({
            metrics,
            fundingRatePct,
            spreadPct: ob?.metrics.spreadPct ?? 0.02,
            depth1PctUsd: ob?.metrics.depth1PctUsd ?? 200_000,
            priceChange24hPct: roughChange,
        });
        const latestScannerEntry = getCached(scannerCache, `${interval}:small_mid:c`) ??
            getCached(scannerCache, `${interval}:small_mid:l`) ??
            getCached(scannerCache, '15m:small_mid:c') ??
            Array.from(scannerCache.values())[0]?.data ??
            null;
        const execution = buildExecutionPlan({
            symbol,
            interval,
            price: evalLastPrice,
            bars: evalBars,
            metrics,
            analysis,
            fundingRatePct,
            nextFundingTime,
            spreadPct: ob?.metrics.spreadPct ?? 0.02,
            depth1PctUsd: ob?.metrics.depth1PctUsd ?? 200_000,
            imbalancePct: ob?.metrics.imbalancePct ?? 0,
            btcEnvironment: latestScannerEntry?.btcCompass.altEnvironment ?? 'CONDUSIVE',
            htfContext,
            enforceHtf: true,
        });
        const rsVsBtcPct = symbol === 'BTCUSDT'
            ? 0
            : latestScannerEntry
                ? metrics.changeRecentPct - latestScannerEntry.btcCompass.changeRecentTfPct
                : null;
        const payload = {
            symbol,
            interval,
            confirmedOnly,
            bars,
            oiHistory,
            fundingRatePct,
            nextFundingTime,
            markPrice,
            rsVsBtcPct,
            metrics,
            analysis,
            execution,
            updatedAt: Date.now(),
        };
        setCached(klinesCache, cacheKey, payload, interval === '1m' ? 4_000 : 8_000);
        res.json(payload);
    }
    catch (err) {
        console.error('Klines error:', err);
        res.status(502).json({ error: `Gagal memuat candlestick ${symbol} dari Binance.` });
    }
});
app.get('/api/depth', async (req, res) => {
    const symbol = normalizeSymbol(req.query.symbol);
    if (!symbol) {
        res.status(400).json({ error: 'Simbol tidak valid.' });
        return;
    }
    const cached = getCached(depthCache, symbol);
    if (cached && req.query.force !== '1') {
        res.json(cached);
        return;
    }
    try {
        const raw = await fetchJson(`${BINANCE_FAPI}/fapi/v1/depth?symbol=${encodeURIComponent(symbol)}&limit=100`, 6000);
        const analyzed = analyzeOrderbook(raw.bids ?? [], raw.asks ?? []);
        const payload = {
            symbol,
            bids: analyzed.bids,
            asks: analyzed.asks,
            metrics: analyzed.metrics,
            updatedAt: Date.now(),
        };
        setCached(depthCache, symbol, payload, 2_500);
        res.json(payload);
    }
    catch (err) {
        console.error('Depth error:', err);
        res.status(502).json({ error: `Gagal memuat orderbook ${symbol}.` });
    }
});
const BACKTEST_ALLOWED_INTERVALS = new Set(['5m', '15m', '30m', '1h', '4h']);
app.get('/api/backtest', async (req, res) => {
    const symbol = normalizeSymbol(req.query.symbol);
    if (!symbol) {
        res.status(400).json({ error: 'Simbol tidak valid.' });
        return;
    }
    const rawInterval = normalizeInterval(req.query.interval, '15m');
    const interval = BACKTEST_ALLOWED_INTERVALS.has(rawInterval) ? rawInterval : '15m';
    const feeMode = req.query.feeMode === 'maker' ? 'maker' : 'taker';
    const exitMode = req.query.exitMode === 'fixed'
        ? 'fixed'
        : req.query.exitMode === 'trailing_ema'
            ? 'trailing_ema'
            : 'partial_be';
    const htfFilter = req.query.htf !== '0';
    const rawRr = Number(req.query.rr);
    const rrTarget = Number.isFinite(rawRr) ? Math.max(1.0, Math.min(3.0, Math.round(rawRr * 10) / 10)) : 2.5;
    const cacheKey = `${symbol}:${interval}:${feeMode}:${exitMode}:${htfFilter ? 'h1' : 'h0'}:${rrTarget}`;
    const cached = getCached(backtestCache, cacheKey);
    if (cached && req.query.force !== '1') {
        res.json({ ...cached, cached: true });
        return;
    }
    try {
        const rawKlines = await fetchJson(`${BINANCE_FAPI}/fapi/v1/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=1000`, 10_000);
        const bars = parseKlines(rawKlines);
        if (bars.length < 120) {
            res.status(422).json({
                error: `Histori candle ${symbol} (${interval}) terlalu pendek untuk backtest (${bars.length} bar, minimal 120).`,
            });
            return;
        }
        const result = runHistoricalBacktest({
            symbol,
            interval,
            bars,
            feeMode,
            exitMode,
            htfFilter,
            rrTarget,
        });
        setCached(backtestCache, cacheKey, result, 3 * 60_000);
        res.json(result);
    }
    catch (err) {
        console.error('Backtest error:', err);
        res.status(502).json({ error: `Gagal memuat histori backtest ${symbol} dari Binance.` });
    }
});
app.post('/api/journal/evaluate', async (req, res) => {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : null;
    if (!rawItems || rawItems.length === 0) {
        res.json({ results: [] });
        return;
    }
    const items = rawItems
        .slice(0, 25)
        .map((x) => {
        const symbol = normalizeSymbol(x?.symbol);
        const action = x?.action === 'LONG' || x?.action === 'SHORT' ? x.action : null;
        const entryPrice = Number(x?.entryPrice);
        const stopLoss = Number(x?.stopLoss);
        const tp1 = Number(x?.tp1);
        const tp2 = Number(x?.tp2);
        const stopDistPct = Number(x?.stopDistPct);
        const recordedAt = Number(x?.recordedAt);
        const id = typeof x?.id === 'string' ? x.id.slice(0, 80) : '';
        if (!id ||
            !symbol ||
            !action ||
            !Number.isFinite(entryPrice) ||
            !Number.isFinite(stopLoss) ||
            !Number.isFinite(tp1) ||
            !Number.isFinite(tp2) ||
            !Number.isFinite(stopDistPct) ||
            stopDistPct <= 0 ||
            !Number.isFinite(recordedAt)) {
            return null;
        }
        return {
            id,
            symbol,
            interval: normalizeInterval(x?.interval, '15m'),
            action,
            entryPrice,
            stopLoss,
            tp1,
            tp2,
            stopDistPct,
            feeMode: x?.feeMode === 'maker' ? 'maker' : 'taker',
            recordedAt,
        };
    })
        .filter((v) => v !== null);
    if (items.length === 0) {
        res.status(400).json({ error: 'Tidak ada item jurnal yang valid untuk dievaluasi.' });
        return;
    }
    try {
        // Group by symbol+interval to minimize Binance requests
        const barsByKey = new Map();
        const results = [];
        for (const item of items) {
            const evalInterval = item.interval === '1m' || item.interval === '3m' ? '5m' : item.interval;
            const key = `${item.symbol}:${evalInterval}`;
            let bars = barsByKey.get(key);
            if (!bars) {
                const startTime = Math.max(0, Math.floor(item.recordedAt) - 60_000);
                const raw = await fetchJson(`${BINANCE_FAPI}/fapi/v1/klines?symbol=${encodeURIComponent(item.symbol)}&interval=${encodeURIComponent(evalInterval)}&startTime=${startTime}&limit=500`, 8_000);
                bars = parseKlines(raw);
                barsByKey.set(key, bars);
            }
            results.push(evaluateJournalSignal(item, bars));
        }
        res.json({ results });
    }
    catch (err) {
        console.error('Journal evaluate error:', err);
        res.status(502).json({ error: 'Gagal mengevaluasi sinyal jurnal dari Binance.' });
    }
});
app.post('/api/narrative', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkNarrativeRateLimit(ip)) {
        res.status(429).json({ error: 'Terlalu banyak permintaan analisis narasi. Tunggu sebentar lalu coba lagi.' });
        return;
    }
    const symbol = normalizeSymbol(req.body?.symbol);
    if (!symbol) {
        res.status(400).json({ error: 'Simbol koin tidak valid.' });
        return;
    }
    const baseRaw = symbol.replace(/USDT$/, '');
    const cleanBase = stripBinanceMultiplier(baseRaw);
    const cached = getCached(narrativeCache, symbol);
    if (cached && req.body?.force !== true) {
        res.json({ ...cached, cached: true });
        return;
    }
    const ai = createGeminiClient();
    if (!ai) {
        res.status(503).json({
            error: 'Fitur analisis narasi AI belum memiliki kunci Gemini API di konfigurasi server (Settings > Secrets).',
        });
        return;
    }
    const timeframe = normalizeInterval(req.body?.timeframe, '15m');
    const regimeLabel = typeof req.body?.regimeLabel === 'string' ? req.body.regimeLabel.slice(0, 60) : '-';
    const strategyName = typeof req.body?.strategyName === 'string' ? req.body.strategyName.slice(0, 80) : '-';
    const funding = Number.isFinite(Number(req.body?.fundingRatePct))
        ? `${Number(req.body.fundingRatePct).toFixed(4)}%`
        : '-';
    const adx = Number.isFinite(Number(req.body?.adx14)) ? Number(req.body.adx14).toFixed(1) : '-';
    const rvol = Number.isFinite(Number(req.body?.rvol)) ? `${Number(req.body.rvol).toFixed(2)}x` : '-';
    const atrPct = Number.isFinite(Number(req.body?.atrPct)) ? `${Number(req.body.atrPct).toFixed(2)}%` : '-';
    const cgMeta = await getCoinGeckoMarketCapMap();
    const coinMeta = cgMeta.get(cleanBase) ?? cgMeta.get(baseRaw);
    const coinNameHint = coinMeta?.name ? `${coinMeta.name} (${cleanBase})` : cleanBase;
    try {
        const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            store: false,
            tools: [{ type: 'google_search' }],
            system_instruction: 'Kamu adalah analis risiko & narasi crypto futures yang objektif, skeptis, dan jujur. ' +
                'Jawab selalu dalam Bahasa Indonesia yang ringkas, terstruktur, dan langsung ke inti. ' +
                'Dilarang keras menyuruh "BELI SEKARANG", "JUAL SEKARANG", atau menjanjikan profit. ' +
                'Fokus pada fakta terbaru dari hasil pencarian web (katalis, sektor/narasi, unlock token, berita negatif/delisting/hack) ' +
                'dan hubungkan secara realistis dengan data teknikal yang diberikan untuk trader scalping.',
            input: `Lakukan riset narasi & risiko terkini untuk aset kripto ${coinNameHint} (pair futures Binance: ${symbol}, timeframe ${timeframe}).\n\n` +
                `Data teknikal saat ini (dihitung deterministik dari Binance Futures):\n` +
                `- Market Regime: ${regimeLabel}\n` +
                `- Metode cocok menurut data: ${strategyName}\n` +
                `- ADX(14): ${adx} | ATR%: ${atrPct} | RVOL: ${rvol} | Funding Rate: ${funding}\n\n` +
                `Susun respons singkat dengan 4 subbagian markdown (###):\n` +
                `### Narasi & Sektor Utama\n` +
                `(Apa narasi/sektor koin ini & apakah sentimennya lagi ramai, dingin, atau netral)\n` +
                `### Katalis & Berita Terbaru\n` +
                `(2-3 poin fakta terbaru yang relevan untuk pergerakan jangka pendek; sebut jujur jika tidak ada berita besar)\n` +
                `### Red Flag & Risiko Tersembunyi\n` +
                `(Cek potensi token unlock, isu delisting/monitoring tag, eksploit, whale dump, atau volatilitas news-driven)\n` +
                `### Kecocokan untuk Scalping Saat Ini\n` +
                `(Bagaimana narasi ini berinteraksi dengan regime ${regimeLabel} — kapan setup jadi tidak valid)`,
        });
        const summaryMarkdown = interaction.output_text?.trim();
        if (!summaryMarkdown) {
            res.status(502).json({ error: 'Respons analisis narasi kosong. Coba ulangi beberapa saat lagi.' });
            return;
        }
        const sourcesByUrl = new Map();
        for (const step of interaction.steps ?? []) {
            if (step.type === 'model_output') {
                for (const block of step.content ?? []) {
                    if (block.type === 'text') {
                        for (const ann of block.annotations ?? []) {
                            if (ann.type === 'url_citation' && ann.url && !sourcesByUrl.has(ann.url)) {
                                try {
                                    const parsed = new URL(ann.url);
                                    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                                        sourcesByUrl.set(ann.url, {
                                            url: parsed.toString(),
                                            title: ann.title || parsed.hostname,
                                        });
                                    }
                                }
                                catch {
                                    // skip malformed URLs
                                }
                            }
                        }
                    }
                }
            }
        }
        const payload = {
            symbol,
            summaryMarkdown,
            sources: Array.from(sourcesByUrl.values()).slice(0, 6),
            categories: coinMeta?.categories ?? [],
            marketCapUsd: coinMeta?.marketCapUsd ?? null,
            generatedAt: Date.now(),
            cached: false,
        };
        setCached(narrativeCache, symbol, payload, 10 * 60_000);
        res.json(payload);
    }
    catch (err) {
        console.error('Narrative AI error:', err);
        const status = typeof err?.status === 'number'
            ? err.status
            : 502;
        if (status === 401 || status === 403 || status === 400) {
            res.status(status).json({
                error: 'Kunci Gemini API tidak valid atau tidak memiliki izin. Periksa di Settings > Secrets.',
            });
            return;
        }
        if (status === 429) {
            res.status(429).json({
                error: 'Kuota Gemini API sedang penuh (rate limit). Tunggu sebentar lalu coba lagi.',
            });
            return;
        }
        res.status(502).json({
            error: 'Gagal menjalankan riset narasi AI saat ini. Coba ulangi beberapa saat lagi.',
        });
    }
});
// --- Serve Vite in Dev / Static Dist in Prod ---
async function startServer() {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
        const viteModule = 'vite';
        const { createServer: createViteServer } = await import(__rewriteRelativeImportExtension(/* @vite-ignore */ viteModule));
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: 'spa',
        });
        app.use(vite.middlewares);
    }
    else {
        const distPath = path.resolve(__dirname, 'dist');
        app.use(express.static(distPath));
        app.get('*', (_req, res) => {
            res.sendFile(path.join(distPath, 'index.html'));
        });
    }
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`PerpLens server running on http://localhost:${PORT}`);
    });
}
if (!process.env.VERCEL) {
    startServer().catch((err) => {
        console.error('Failed to start server:', err);
        process.exit(1);
    });
}
export default app;
