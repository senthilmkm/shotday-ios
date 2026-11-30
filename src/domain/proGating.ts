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
  'Trough Day cycle ring',
  'Shot, food, and symptom logging',
  'Dose ladder, refill countdown, weight',
  'History, export, local reminders',
] as const;

export const PRO_PAYWALL_BENEFITS = [
  {
    title: 'See when your medication peaks & fades',
    body: 'Track your live GLP-1 concentration curve and simulate dose changes before your next titration.',
  },
  {
    title: 'Catch appetite-return days early',
    body: 'Cycle Concierge adapts daily guidance to where you are in your 7-day shot cycle.',
  },
  {
    title: 'Smart alerts that keep you on track',
    body: 'Timely nudges when a shot, symptom check-in, protein target, or pharmacy refill needs attention.',
  },
  {
    title: 'Weekly milestones & progress score',
    body: '8-week adherence rhythm and weight-loss milestones that make consistency visible.',
  },
  {
    title: '1-tap doctor-ready report',
    body: 'Walk into every appointment with shots, symptoms, weight, protein, and refills in one summary.',
  },
] as const;

