// Domain types. They mirror the Postgres schema in supabase/migrations so the
// local IndexedDB store can later be swapped for Supabase without UI changes.

export type ComponentType = "required" | "optional" | "bonus";
export type RuleCategory = "Pre-trade" | "Session" | "Entry" | "Risk" | "Management" | "Daily" | "Process";
export type Severity = "Critical" | "Major" | "Minor";
export type CheckMethod = "Auto" | "Semi-auto" | "Manual";
export type Grade = "A+" | "A" | "B" | "C";

/** Keys of the built-in automatic checks a rule can be wired to. */
export type AutoCheckKey =
  | "max_trades_per_day"
  | "in_allowed_window"
  | "session_not_blocked"
  | "max_entries_per_session"
  | "required_components"
  | "position_count"
  | "lot_size"
  | "sl_not_moved"
  | "journal_complete"
  | "min_rr";

export interface SessionWindow {
  id: string;
  name: string;
  /** "HH:MM" in IST. A window may wrap past midnight (start > end). */
  startIst: string;
  endIst: string;
  allowed: boolean;
}

export interface StrategyComponent {
  id: string;
  name: string;
  description: string;
  exampleImage?: string; // data URL
  type: ComponentType;
  weight: number; // 1–5
}

export interface EntryModel {
  id: string;
  name: string;
  description: string;
  exampleImage?: string;
  requiredComponentIds: string[];
}

export interface Rule {
  id: string;
  number: number;
  text: string;
  category: RuleCategory;
  severity: Severity;
  checkMethod: CheckMethod;
  autoCheckKey?: AutoCheckKey;
}

export interface GradingThresholds {
  /** Bonus components needed (with all Required present) for A+. */
  bonusForAPlus: number;
  /** Required components that may be missing and still grade B. */
  maxMissingForB: number;
}

export interface StrategyVersion {
  id: string;
  strategyName: string;
  version: string; // "1.0", "1.1" …
  description: string;
  instruments: string[];
  biasTf: string;
  entryTf: string;
  defaultLot: number;
  defaultPositions: number;
  maxTradesPerDay: number;
  maxEntriesPerSession: number;
  minRR: number; // e.g. 2 means 1:2
  maxRiskPct: number;
  contractSize: number; // ounces per lot for XAUUSD
  slRule: string;
  tpRule: string;
  effectiveFrom: string; // YYYY-MM-DD
  createdAt: string;
  sessions: SessionWindow[];
  components: StrategyComponent[];
  entryModels: EntryModel[];
  rules: Rule[];
  grading: GradingThresholds;
}

export type AccountType = "live" | "demo" | "prop";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  startingBalance: number;
  createdAt: string;
}

export type EntryType = "executed" | "missed" | "rule-break";
export type Direction = "long" | "short";
export type TradeStatus = "open" | "closed";
export type HtfBias = "bullish" | "bearish" | "range";
export type ExitReason = "tp" | "sl" | "be" | "manual" | "partial";
export type RuleResult = "followed" | "broken" | "na";
export type Badge = "clean" | "minor" | "broken";

export interface RuleCheck {
  ruleId: string;
  result: RuleResult;
  /** true while the value comes from the auto-check; false once the trader overrides it. */
  auto: boolean;
  reason?: string;
}

export interface Partial {
  id: string;
  time: string; // HH:MM IST
  price: string;
  lots: string;
}

/** Prices and money are kept as decimal strings to avoid float drift. */
export interface Trade {
  id: string;
  seq: number;
  accountId: string;
  versionId: string;
  entryType: EntryType;
  status: TradeStatus;
  date: string; // YYYY-MM-DD in IST
  entryAtUtc: string; // ISO
  exitAtUtc?: string;
  session: string;
  sessionOverridden: boolean;
  instrument: string;
  direction: Direction;

  entryModelId?: string;
  htfBias?: HtfBias;
  biasTf?: string;
  entryTf?: string;
  componentIds: string[];
  setupGrade?: Grade;
  gradeOverridden: boolean;
  setupNotes?: string;

  entryPrice?: string;
  positions?: string;
  lots?: string;
  sl?: string;
  tp1?: string;
  tp2?: string;
  slMoved?: "no" | "tighter" | "wider";
  exitPrice?: string;
  exitReason?: ExitReason;
  partials: Partial[];
  pnlManual?: string;
  commission?: string;
  swap?: string;
  mae?: string;
  mfe?: string;
  missedReason?: string;
  hypotheticalExit?: string;

  ruleChecks: RuleCheck[];

  preAnalysis?: string;
  postReview?: string;
  emotionsBefore: string[];
  emotionsDuring: string[];
  emotionsAfter: string[];
  mistakes: string[];
  lessons?: string;
  rating?: number;
  wouldTakeAgain?: "yes" | "no";
  tags: string[];

  // Derived on every save (see lib/derive.ts). Never edited directly.
  pnl?: string;
  rPlanned?: number;
  rRealized?: number;
  points?: string;
  riskAmount?: string;
  riskPct?: number;
  hypotheticalR?: number;
  compliancePct: number;
  badge: Badge;
  completenessPct: number;

  createdAt: string;
  updatedAt: string;
}

export type ScreenshotSlot = "before" | "after" | "extra";
export type ExtraLabel = "HTF" | "MTA" | "LTF confirmation" | "Entry TF" | "Management" | "Other";

export interface Screenshot {
  id: string;
  tradeId: string;
  slot: ScreenshotSlot;
  label?: ExtraLabel;
  caption?: string;
  image: Blob;
  thumb: Blob;
  sort: number;
  /** Set once the image is stored in Supabase Storage (cloud mode only). */
  storagePath?: string;
  thumbPath?: string;
}

export interface DailyAck {
  date: string; // IST date
  acknowledgedAt: string;
  versionId: string;
}

export interface Settings {
  currentVersionId: string;
  nextSeq: number;
  theme: "dark" | "light";
  challengeTarget: number;
}
