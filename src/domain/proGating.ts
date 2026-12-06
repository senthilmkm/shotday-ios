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
  'Your shot-week ring on Home',
  'Log shots, food, and how you feel',
  'One free Food Snap meal estimate',
  'Dose steps, refill countdown, and weight',
  'History, export, and reminders on this iPhone',
] as const;

/** Compact paywall bullets — keep the plan picker above the fold. */
export const PRO_PAYWALL_BULLETS = [
  'Weekly dose curve and day-by-day tips',
  'Smarter reminders (shot, check-in, refill)',
  'Doctor-ready PDF (shots, protein, calories, fiber)',
  'Unlimited Food Snap meal estimates',
  'Weekly Progress, weight milestones, and medication curves',
] as const;

/** Longer cards — kept for docs / Settings detail if needed. Prefer bullets on Paywall. */
export const PRO_PAYWALL_BENEFITS = [
  {
    title: 'See how your dose rides through the week',
    body: 'A simple curve shows when levels tend to peak and when appetite may creep back.',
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
    body: 'A clear look at how consistent you’ve been — and weight trends when you log them.',
  },
  {
    title: 'A PDF report ready for your doctor visit',
    body: 'Shots, symptoms, weight, protein, calories and fiber (on days you logged them), and refills in one summary you can share.',
  },
  {
    title: 'Unlimited Food Snap estimates',
    body: 'Snap a meal photo for calorie and macro estimates (including fiber). Edit before you save. Logging food by hand stays free. Protein stays first on Fuel.',
  },
] as const;

