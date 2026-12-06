/**
 * Single source of truth for what stays free vs what Shotday Pro unlocks.
 *
 * Free forever (no subscription required after trial):
 *   Shot, Food, Symptoms, dose, refill, weight, history, local reminders, export,
 *   Trough Day (named cycle day + ring + text share — no mg).
 *
 * Pro only (TRIAL or paid PRO):
 *   Cycle Concierge (coach), smart alerts, weekly milestones, doctor reports,
 *   and medication-level curves (coach insight).
 *
 * Screens must gate Pro destinations with ProtectedFeature and/or
 * requireProAccess(). Do not show full Pro data on free surfaces.
 */

export const FREE_FOREVER_FEATURES = [
  'shot_log',
  'food_log',
  'symptom_log',
  'dose_ladder',
  'refill',
  'weight',
  'history',
  'local_reminders',
  'export',
  'trough_day',
] as const;

export const PRO_ONLY_FEATURES = [
  'coach',
  'alerts',
  'milestones',
  'reports',
  'levels',
] as const;

export type FreeForeverFeature = (typeof FREE_FOREVER_FEATURES)[number];
export type ProOnlyFeature = (typeof PRO_ONLY_FEATURES)[number];

/** What the free tier already includes — shown on Paywall for contrast. */
export const FREE_FOREVER_SUMMARY = [
  'Your weekly shot ring on Home',
  'Log shots, food, symptoms, dose, refill, and weight',
  'One free Food Snap meal estimate',
  'Optional calorie and fiber goals',
  'History, export, and reminders on this iPhone',
] as const;

/** Compact paywall bullets — keep the plan picker above the fold. */
export const PRO_PAYWALL_BULLETS = [
  'Estimated medication levels and day-by-day tips',
  'Smart alerts for shot day, check-ins, and refill',
  'Doctor-ready PDF (shots, protein, calories, fiber)',
  'Unlimited Food Snap meal estimates',
  'Weekly Progress, fiber summary, and weight milestones',
] as const;

/** Longer cards — kept for docs / Settings detail if needed. Prefer bullets on Paywall. */
export const PRO_PAYWALL_BENEFITS = [
  {
    title: 'See how medication levels change through the week',
    body: 'A simple chart shows when levels tend to peak and when appetite may return.',
  },
  {
    title: 'Daily tips that match your shot week',
    body: 'Gentle guidance that changes with the day after your shot — not generic advice.',
  },
  {
    title: 'Helpful reminders at the right time',
    body: 'Nudges for shot day, check-ins, protein, or refill — without noisy spam.',
  },
  {
    title: 'Weekly progress you can see',
    body: 'Consistency, weight trends when you log them, and a fiber summary when you’ve set a goal or logged fiber.',
  },
  {
    title: 'A PDF report ready for your doctor visit',
    body: 'Shots, symptoms, weight, protein, calories and fiber (on days you logged them), and refills in one summary you can share.',
  },
  {
    title: 'Unlimited Food Snap estimates',
    body: 'Snap a meal photo for calorie, protein, carbs, fat, and fiber estimates. Edit before you save. Logging food by hand stays free. Protein stays first on Fuel.',
  },
] as const;

