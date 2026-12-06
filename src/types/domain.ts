// Shotday — domain types
// Pure-data shapes persisted to AsyncStorage. NEVER add functions to these
// types — keep them serializable end-to-end.

// ────────────────────────────────────────────────────────────────────
// Drug + dose
// ────────────────────────────────────────────────────────────────────

export type DrugFamily = 'OZEMPIC' | 'WEGOVY' | 'MOUNJARO' | 'ZEPBOUND' | 'OTHER';

/**
 * Ozempic + Wegovy share one ladder (semaglutide).
 * Mounjaro + Zepbound share another (tirzepatide).
 * OTHER means user typed a custom drug name; ladder is unknown so we
 * surface a flat one-rung "Custom" placeholder in the UI.
 */
export type LadderId = 'SEMAGLUTIDE' | 'TIRZEPATIDE' | 'CUSTOM';

export interface DoseRung {
  /** Display value, e.g. "0.25 mg", "2.5 mg". */
  label: string;
  /** Numeric value in mg for sorting/comparison. */
  mg: number;
}

// ────────────────────────────────────────────────────────────────────
// Injection log
// ────────────────────────────────────────────────────────────────────

export const INJECTION_ZONES = [
  'BELLY_UL',
  'BELLY_UR',
  'BELLY_LL',
  'BELLY_LR',
  'THIGH_L',
  'THIGH_R',
  'ARM_L',
  'ARM_R',
  'OTHER',
] as const;

export type InjectionZone = typeof INJECTION_ZONES[number];

export interface Injection {
  id: string;
  /** ISO-8601 timestamp the user logged. */
  takenAt: string;
  zone: InjectionZone;
  /** Free-text note when zone === 'OTHER'. */
  zoneNote?: string;
  /** Dose taken at this injection (mg). Snapshotted so changing current dose later doesn't rewrite history. */
  doseMg: number;
}

// ────────────────────────────────────────────────────────────────────
// Side-effect log
// ────────────────────────────────────────────────────────────────────

/**
 * Slider-style metrics (intensity 1–5). MOOD + ANXIETY were added
 * because Wegovy carries an FDA black-box warning for depression /
 * suicidal ideation and "food noise / mood swings" are among the
 * most-reported GLP-1 effects on patient forums. Logging zero data
 * about them was a real clinical gap.
 */
export const SIDE_EFFECT_METRICS = [
  'NAUSEA',
  'FATIGUE',
  'CONSTIPATION',
  'APPETITE_SUPPRESSION',
  'MOOD',
  'ANXIETY',
] as const;

export type SideEffectMetric = typeof SIDE_EFFECT_METRICS[number];

export const SIDE_EFFECT_CHIPS = [
  'HEADACHE',
  'HEARTBURN',
  'SULFUR_BURPS',
  'DIZZINESS',
  'DIARRHEA',
] as const;

export type SideEffectChip = typeof SIDE_EFFECT_CHIPS[number];

export interface SideEffectEntry {
  id: string;
  /** ISO-8601 timestamp. */
  loggedAt: string;
  /**
   * Day after the most recent injection. Was originally restricted to
   * 1..3 to match a too-narrow side-effect window; widened to 1..7
   * so reports through the full weekly cycle are stamped with their
   * real day. Stored as `number` (still always 1..7 in practice) to
   * avoid future TypeScript constraint bumps when the window grows.
   */
  dayAfterShot: number;
  /** 1–5 sliders. Defaults to 1 ("none") if not set. */
  metrics: Record<SideEffectMetric, number>;
  /** Multi-select chips that were toggled on. */
  chips: SideEffectChip[];
  /** Free-text custom symptoms entered via "Other". */
  customSymptoms: string[];
  /** Snapshot of dose at the time so we can correlate later. */
  doseMg: number;
}

// ────────────────────────────────────────────────────────────────────
// Food / protein log
// ────────────────────────────────────────────────────────────────────

export type FoodEntrySource = 'PRESET' | 'CUSTOM' | 'SNAP';

export interface FoodEntry {
  id: string;
  loggedAt: string;
  /** Display name, e.g. "Greek yogurt", "Custom (32g)". */
  name: string;
  proteinGrams: number;
  /** True for the 8 default tiles, false for user-added custom entries. */
  preset: boolean;
  /** Optional calories (Food Snap / future manual). Missing = protein-only row. */
  calories?: number | null;
  carbsGrams?: number | null;
  fatGrams?: number | null;
  fiberGrams?: number | null;
  source?: FoodEntrySource;
  snapMeta?: {
    analyzedAt: string;
    hadPhoto: boolean;
  };
}

// ────────────────────────────────────────────────────────────────────
// Water / hydration log
// ────────────────────────────────────────────────────────────────────

export interface WaterEntry {
  id: string;
  /** ISO-8601 timestamp. */
  loggedAt: string;
  /** Amount in fluid ounces. Standard normalized unit stored in DB. */
  amountOz: number;
  /** Display label, e.g. "Glass (8 oz)", "Bottle (16 oz)", "Custom". */
  label?: string;
}

// ────────────────────────────────────────────────────────────────────
// Weight history
// ────────────────────────────────────────────────────────────────────

export interface WeightEntry {
  id: string;
  /** ISO-8601 timestamp when this weight was recorded. */
  loggedAt: string;
  weight: number;
  unit: WeightUnit;
  /** Optional user note, e.g. "home scale" or "doctor office". */
  note?: string;
}

// ────────────────────────────────────────────────────────────────────
// Dose history (escalation ladder events)
// ────────────────────────────────────────────────────────────────────

export interface DoseHistoryEntry {
  id: string;
  /** ISO-8601 date the user moved TO this dose. */
  startedAt: string;
  /** Display value of the dose. */
  label: string;
  /** mg value for ordering / comparison. */
  mg: number;
}

// ────────────────────────────────────────────────────────────────────
// Refill schedule
// ────────────────────────────────────────────────────────────────────

export interface RefillSchedule {
  /** Doses contained in one pen/vial. e.g. Ozempic = 4. */
  dosesPerPen: number;
  /** Date the user last filled a prescription. */
  lastFilledAt: string;
  /** True after user marks the next refill as "requested" but not yet picked up. */
  refillRequested: boolean;
}

export type RefillHistoryEventType =
  | 'SETUP'
  | 'REQUESTED'
  | 'PICKED_UP'
  | 'LAST_FILLED_CHANGED'
  | 'CONFIG_CHANGED';

export interface RefillHistoryEntry {
  id: string;
  type: RefillHistoryEventType;
  /** ISO-8601 timestamp when this refill event happened. */
  loggedAt: string;
  /** Snapshot of the pen/vial size after the event, when known. */
  dosesPerPen?: number;
  /** Snapshot of the last-filled date after the event, when known. */
  lastFilledAt?: string;
  /** Optional detail for report/export context. */
  note?: string;
}

// ────────────────────────────────────────────────────────────────────
// Smart alert metadata
// ────────────────────────────────────────────────────────────────────

export interface SmartAlertMeta {
  /** First time this derived alert id appeared on this device. */
  firstSeenAt: string;
  /** Set when the user opens the alert center or acts on this alert. */
  readAt: string | null;
}

export interface SmartAlertStorage {
  byId: Record<string, SmartAlertMeta>;
}

// ────────────────────────────────────────────────────────────────────
// Soft review prompt metadata
// ────────────────────────────────────────────────────────────────────

export interface ReviewPromptState {
  lastShownAt: string | null;
  lastDismissedAt: string | null;
  reviewedAt: string | null;
  weeklyProgressViewedAt: string | null;
  doctorReportViewedAt: string | null;
}

// ────────────────────────────────────────────────────────────────────
// User profile (set during onboarding, editable in settings)
// ────────────────────────────────────────────────────────────────────

export type WeightUnit = 'LB' | 'KG';
export type ThemePreference = 'AUTO' | 'LIGHT' | 'DARK';
export type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export interface UserProfile {
  /** Set true after the user completes the 6-step onboarding flow. */
  onboardingComplete: boolean;
  /** Drug they're on. OTHER triggers customDrugName. */
  drug: DrugFamily;
  /** Free-text custom drug name when drug === 'OTHER'. */
  customDrugName?: string;
  /** Current dose in mg. 0 means "I don't know yet" (skip during onboarding). */
  currentDoseMg: number;
  /** Display label for the current dose, e.g. "0.5 mg". */
  currentDoseLabel: string;
  /** Body weight, used to compute protein target only. */
  weight: number;
  weightUnit: WeightUnit;
  /**
   * ISO timestamp of the last weight update. `null` for legacy
   * profiles that pre-date this field. Used to nudge "has your
   * weight changed?" after ~60 days so the protein target stays
   * calibrated to current body weight rather than starting weight.
   */
  weightUpdatedAt: string | null;
  /** The day of the week the user takes their shot. */
  shotDay: DayOfWeek;
  /** Theme preference. AUTO = follow iOS system. */
  themePreference: ThemePreference;
  /**
   * Single switch the user can flip in Settings to silence ALL
   * scheduled local notifications (shot reminder, side-effect
   * prompt, refill nudge). When false, the notification scheduler
   * MUST clear the plan and skip future scheduling — granting OS
   * permission alone shouldn't reactivate notifications the user
   * declined inside the app.
   */
  notificationsEnabled: boolean;
  /** Hour-of-day for the morning shot reminder. Default 9 (9 AM). */
  shotReminderHour: number;
  /** Hour-of-day for the evening side-effect prompt. Default 20 (8 PM). */
  sideEffectPromptHour: number;
  /** Hour-of-day for refill reminders. Default 9 (9 AM). */
  refillReminderHour: number;
  /** Quiet-hours start, default 22 (10 PM). */
  quietHoursStart: number;
  /** Quiet-hours end, default 7 (7 AM). */
  quietHoursEnd: number;
  /**
   * Legacy field — local Pro trial removed. Apple intro trial length is
   * configured in App Store Connect (currently 7 days). null = unused.
   */
  trialStartedAt: string | null;
  /**
   * ISO timestamp until which the user has an active subscription. Set
   * by the IAP layer after a successful purchase or restore. null = no
   * active subscription. Cached locally so paywall logic still works
   * offline; canonical state lives in App Store / RevenueCat.
   */
  proUntil: string | null;
  /**
   * Dev-only override that grants PRO entitlement without going through
   * the App Store. Hidden behind __DEV__ in the Settings screen. Useful
   * when testing the paywall flow in Expo Go where IAP can't run.
   */
  devProOverride: boolean;
  /**
   * Tracks whether the user has been presented with the post-onboarding paywall.
   * Prevents re-opening the paywall automatically on every subsequent cold launch.
   */
  hasSeenOnboardingPaywall?: boolean;
  /**
   * One-time soft Pro trial sheet after the first logged shot.
   * Once true, never show again (Start trial or Not now).
   */
  hasSeenFirstShotTrialPrompt?: boolean;
  /** Dismissed the first-week calm strip on Home. */
  hasDismissedFirstWeekCalm?: boolean;
  /** One-time “logging stays free” tip after the first-shot trial path. */
  hasSeenFreeForeverTip?: boolean;
  /** One-time soft shot-reminder confirmation sheet. */
  hasSeenShotReminderPrompt?: boolean;
  /** AI Food Snap data-sharing consent (Google Gemini disclosure). */
  hasConsentedAiMealAnalysis?: boolean;
  /** One-time Home tip for Food Snap. */
  hasSeenFoodSnapHomeTip?: boolean;
  /** Optional local id for Snap support logs — not free-quota authority. */
  snapUserId?: string | null;
  /**
   * Optional daily calorie guide (user-entered only — never auto TDEE).
   * `null` / omitted = off. Soft progress on Fuel; never blocks logging.
   */
  dailyCalorieGoalKcal?: number | null;
  /**
   * Optional daily fiber guide (user-entered only — never auto algorithm).
   * `null` / omitted = off. Soft progress on Fuel from Snap + manual fiber logs.
   */
  dailyFiberGoalG?: number | null;
  /**
   * Monotonically increasing counter of total lifetime injections logged on this device.
   * Unlike db.injections.length, this counter is never decremented when an entry is deleted,
   * preventing free-tier limit evasion by deleting historical records.
   */
  lifetimeInjectionsCount?: number;
}

// ────────────────────────────────────────────────────────────────────
// Storage envelope
// ────────────────────────────────────────────────────────────────────

/** Top-level shape persisted under a single AsyncStorage key. */
export interface ShotdayDb {
  /** Bumped when storage shape evolves; used for migrations. */
  schemaVersion: number;
  profile: UserProfile;
  injections: Injection[];
  sideEffects: SideEffectEntry[];
  foods: FoodEntry[];
  waterEntries: WaterEntry[];
  weightEntries: WeightEntry[];
  doseHistory: DoseHistoryEntry[];
  refill: RefillSchedule | null;
  refillHistory: RefillHistoryEntry[];
  smartAlerts: SmartAlertStorage;
  reviewPrompt: ReviewPromptState;
}

export const CURRENT_SCHEMA_VERSION = 1;

export const DEFAULT_PROFILE: UserProfile = {
  onboardingComplete: false,
  drug: 'OZEMPIC',
  currentDoseMg: 0,
  currentDoseLabel: '',
  weight: 0,
  weightUnit: 'LB',
  weightUpdatedAt: null,
  shotDay: 'SUNDAY',
  themePreference: 'AUTO',
  notificationsEnabled: true,
  shotReminderHour: 9,
  sideEffectPromptHour: 20,
  refillReminderHour: 9,
  quietHoursStart: 22,
  quietHoursEnd: 7,
  trialStartedAt: null,
  proUntil: null,
  devProOverride: false,
  hasSeenOnboardingPaywall: false,
  hasSeenFirstShotTrialPrompt: false,
  hasDismissedFirstWeekCalm: false,
  hasSeenFreeForeverTip: false,
  hasSeenShotReminderPrompt: false,
  hasConsentedAiMealAnalysis: false,
  hasSeenFoodSnapHomeTip: false,
  snapUserId: null,
  dailyCalorieGoalKcal: null,
  dailyFiberGoalG: null,
  lifetimeInjectionsCount: 0,
};

export const EMPTY_DB: ShotdayDb = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  profile: DEFAULT_PROFILE,
  injections: [],
  sideEffects: [],
  foods: [],
  waterEntries: [],
  weightEntries: [],
  doseHistory: [],
  refill: null,
  refillHistory: [],
  smartAlerts: { byId: {} },
  reviewPrompt: {
    lastShownAt: null,
    lastDismissedAt: null,
    reviewedAt: null,
    weeklyProgressViewedAt: null,
    doctorReportViewedAt: null,
  },
};
