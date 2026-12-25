export type Interval = '1m' | '3m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d';

export type UniverseMode = 'small_mid' | 'micro_cap' | 'early_breakout' | 'all' | 'high_vol';

export interface SymbolDirectoryItem {
  symbol: string;
  baseAsset: string;
  price: number;
  priceChange24hPct: number;
  quoteVolume24hUsd: number;
}

export type MarketRegime =
  | 'STRONG_TREND_UP'
  | 'STRONG_TREND_DOWN'
  | 'VOLATILITY_SQUEEZE'
  | 'RANGING_CHOP'
  | 'OVERCROWDED_LONG'
  | 'OVERCROWDED_SHORT'
  | 'AVOID_ILLIQUID';

export type SweepSignal = 'BULL_SWEEP' | 'BEAR_SWEEP' | 'NONE';

export interface KlineBar {
  time: number; // open time epoch ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number; // base asset volume
  quoteVolume: number; // USDT volume
  takerBuyQuoteVolume: number; // aggressive market buy USDT volume
  takerSellQuoteVolume: number; // aggressive market sell USDT volume
  takerDelta: number; // buy - sell USDT volume
  trades: number;
}

export interface OpenInterestPoint {
  time: number;
  oi: number; // contracts/base
  oiUsd: number; // notional USDT
}

export interface OrderbookLevel {
  price: number;
  qty: number;
  notionalUsd: number;
  cumulativeUsd: number;
}

export interface OrderbookWall {
  side: 'bid' | 'ask';
  price: number;
  notionalUsd: number;
  distancePct: number;
  strengthRatio: number; // ratio vs median level notional
}

export interface OrderbookMetrics {
  bestBid: number;
  bestAsk: number;
  midPrice: number;
  spreadPct: number;
  depth05PctUsd: number;
  depth1PctUsd: number;
  depth2PctUsd: number;
  bidDepth1PctUsd: number;
  askDepth1PctUsd: number;
  imbalancePct: number; // -100 (all ask) to +100 (all bid) within 1%
  bidWalls: OrderbookWall[];
  askWalls: OrderbookWall[];
}

export interface TechnicalMetrics {
  adx14: number;
  plusDi: number;
  minusDi: number;
  atr14: number;
  atrPct: number;
  ema20: number;
  ema50: number;
  vwap: number;
  vwapDistPct: number;
  bbUpper: number;
  bbMiddle: number;
  bbLower: number;
  bbwPct: number;
  bbwPercentile: number; // 0-100 vs recent history
  isSqueeze: boolean;
  rsi14: number;
  rvol: number; // recent bar volume vs avg lookback
  takerBuyRatioPct: number; // % aggressive buys over last 10 bars
  recentSweep: SweepSignal;
  rangeHigh: number;
  rangeLow: number;
  changeRecentPct: number; // % over last 4 bars on active TF
  oiChangePct: number | null; // % change over recent OI window
}

export interface RegimeAnalysis {
  regime: MarketRegime;
  regimeLabel: string;
  strategyName: string;
  strategyBias: 'Long' | 'Short' | 'Dua Arah' | 'Hindari';
  summary: string;
  reasons: string[];
  avoidList: string[];
  entryChecklist: string[];
  atrStopRefPct: number;
  riskLevel: 'Rendah' | 'Sedang' | 'Tinggi' | 'Ekstrem';
  setupQuality: number; // deterministic 0-100 filter rank (liquidity + setup clarity)
}

export type ExecutionAction = 'LONG' | 'SHORT' | 'WAIT';

export type OrderTypeHint = 'MARKET' | 'LIMIT' | 'HOLD';

export type ExecutionStrategyMode = 'TREND' | 'RANGE' | 'SQUEEZE_WAIT' | 'CROWDED' | 'AVOID';

export type BacktestExitMode = 'fixed' | 'partial_be' | 'trailing_ema';

export type HtfBias = 'LONG' | 'SHORT' | 'NEUTRAL';

export interface HtfContext {
  interval: Interval;
  bias: HtfBias;
  ema20: number;
  ema50: number;
  vwap: number;
  adx14: number;
  detail: string;
}

export interface ExecutionFactor {
  label: string;
  vote: 'LONG' | 'SHORT' | 'NEUTRAL';
  detail: string;
}

export interface ExecutionPlan {
  action: ExecutionAction;
  orderType: OrderTypeHint;
  orderTypeLabel: string;
  strategyMode: ExecutionStrategyMode;
  strategyModeLabel: string;
  entryPrice: number;
  stopLoss: number;
  stopDistPct: number;
  stopBasis: 'Struktural' | 'ATR';
  tp1: number;
  tp1Pct: number;
  tp2: number;
  tp2Pct: number;
  rr1: number;
  rr2: number;
  exitPlanSummary: string;
  longScore: number;
  shortScore: number;
  confluenceCount: number;
  totalFactors: number;
  htfInterval: Interval;
  htfBias: HtfBias;
  htfDetail: string;
  marketOrderAllowed: boolean;
  marketOrderWarning: string | null;
  fundingWarning: string | null;
  feeDragTakerR: number;
  feeDragMakerR: number;
  factors: ExecutionFactor[];
  invalidationNote: string;
}

export interface CoinMeta {
  symbol: string;
  baseAsset: string;
  name?: string;
  marketCapUsd: number | null;
  categories: string[];
}

export interface ScannerRow {
  symbol: string;
  baseAsset: string;
  name?: string;
  categories: string[];
  marketCapUsd: number | null;
  price: number;
  markPrice: number;
  priceChange24hPct: number;
  rsVsBtcPct: number;
  quoteVolume24hUsd: number;
  fundingRatePct: number; // e.g. 0.01 means 0.01%
  nextFundingTime: number;
  spreadPct: number;
  depth1PctUsd: number;
  imbalancePct: number;
  confirmedCandle: boolean;
  metrics: TechnicalMetrics;
  analysis: RegimeAnalysis;
  execution: ExecutionPlan;
  updatedAt: number;
}

export interface BtcCompass {
  symbol: string;
  price: number;
  change24hPct: number;
  change1hPct: number;
  changeRecentTfPct: number;
  fundingRatePct: number;
  adx14: number;
  atrPct: number;
  regimeLabel: string;
  altEnvironment: 'CONDUSIVE' | 'CAUTION' | 'RISK_OFF';
  altEnvironmentLabel: string;
  note: string;
}

export interface ScannerResponse {
  timeframe: Interval;
  universe: UniverseMode;
  confirmedOnly: boolean;
  btcCompass: BtcCompass;
  pairs: ScannerRow[];
  totalActivePerps: number;
  updatedAt: number;
  cached: boolean;
  marketCapSynced: boolean;
}

export interface KlinesResponse {
  symbol: string;
  interval: Interval;
  confirmedOnly: boolean;
  bars: KlineBar[];
  oiHistory: OpenInterestPoint[];
  fundingRatePct: number;
  nextFundingTime: number;
  markPrice: number;
  rsVsBtcPct: number | null;
  metrics: TechnicalMetrics;
  analysis: RegimeAnalysis;
  execution: ExecutionPlan;
  updatedAt: number;
}

export interface DepthResponse {
  symbol: string;
  bids: OrderbookLevel[];
  asks: OrderbookLevel[];
  metrics: OrderbookMetrics;
  updatedAt: number;
}

export interface NarrativeSource {
  title: string;
  url: string;
}

export interface NarrativeResponse {
  symbol: string;
  summaryMarkdown: string;
  sources: NarrativeSource[];
  categories: string[];
  marketCapUsd: number | null;
  generatedAt: number;
  cached: boolean;
}

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  action: 'LONG' | 'SHORT';
  orderType?: OrderTypeHint;
  entryPrice: number;
  stopLoss: number;
  tp: number;
  exitPrice: number;
  stopDistPct: number;
  outcome: 'TP' | 'TP1_BE' | 'SL' | 'TIMEOUT';
  hitTp1?: boolean;
  grossR: number;
  netR: number;
  netPct: number;
  barsHeld: number;
}

export interface BacktestEquityPoint {
  tradeIndex: number;
  time: number;
  cumGrossR: number;
  cumNetR: number;
}

export interface BacktestSideStats {
  trades: number;
  wins: number;
  losses: number;
  winratePct: number;
  netR: number;
}

export interface BacktestResponse {
  symbol: string;
  interval: Interval;
  feeMode: 'taker' | 'maker';
  feeRtPct: number;
  exitMode: BacktestExitMode;
  htfFilter: boolean;
  tp1Rr: number;
  rrTarget: number;
  barsTested: number;
  periodDays: number;
  totalTrades: number;
  limitFills: number;
  limitMissed: number;
  wins: number;
  tp1Hits: number;
  losses: number;
  timeouts: number;
  winrateDecidedPct: number;
  breakEvenWrPct: number;
  totalGrossR: number;
  totalNetR: number;
  avgGrossR: number;
  avgNetR: number;
  profitFactorNet: number;
  maxDrawdownR: number;
  longStats: BacktestSideStats;
  shortStats: BacktestSideStats;
  equityCurve: BacktestEquityPoint[];
  recentTrades: BacktestTrade[];
  updatedAt: number;
  cached: boolean;
}

export type JournalStatus = 'OPEN' | 'TP2' | 'TP1_BE' | 'SL' | 'EXPIRED';

export interface SignalJournalEntry {
  id: string;
  symbol: string;
  interval: Interval;
  action: 'LONG' | 'SHORT';
  orderType: OrderTypeHint;
  strategyMode: ExecutionStrategyMode;
  regime: MarketRegime;
  regimeLabel: string;
  entryPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  stopDistPct: number;
  rr1: number;
  rr2: number;
  feeMode: 'taker' | 'maker';
  confluenceCount: number;
  totalFactors: number;
  // Live-only snapshot fields that Binance free historical klines lack
  fundingRatePct: number;
  oiChangePct: number | null;
  imbalancePct: number;
  spreadPct: number;
  btcEnvironment: 'CONDUSIVE' | 'CAUTION' | 'RISK_OFF';
  recordedAt: number;
  status: JournalStatus;
  hitTp1: boolean;
  exitPrice: number | null;
  exitTime: number | null;
  netR: number | null;
  lastEvaluatedAt: number | null;
  note?: string;
}

export interface JournalEvaluateItem {
  id: string;
  symbol: string;
  interval: Interval;
  action: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  stopDistPct: number;
  feeMode: 'taker' | 'maker';
  recordedAt: number;
}

export interface JournalEvaluateResult {
  id: string;
  status: JournalStatus;
  hitTp1: boolean;
  exitPrice: number | null;
  exitTime: number | null;
  netR: number | null;
  evaluatedAt: number;
}

