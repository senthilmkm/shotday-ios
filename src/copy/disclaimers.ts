// Centralised disclaimer copy.
//
// Every health-adjacent surface in the app references one of these
// strings so the wording is consistent and a single edit propagates
// everywhere. Apple App Review specifically scrutinises medical-adjacent
// apps for clear "not medical advice" language; tweak with care.

/**
 * One-line tag used as a footer on health-adjacent surfaces (dose ladder,
 * side-effect log, refill, paywall, weekly progress, settings about).
 * Short, low-friction. Keep wording consistent for App Review.
 */
export const NOT_MEDICAL_ADVICE_SHORT =
  'Shotday is a tracking tool, not medical advice. Talk to your doctor before changing your dose.';

/** Slightly longer paragraph used in onboarding welcome + privacy/terms. */
export const NOT_MEDICAL_ADVICE_LONG =
  'Shotday helps you track your GLP-1 medication routine. It does not provide medical advice, diagnosis, or treatment. Always consult your prescribing physician before starting, stopping, or changing your dose. In an emergency, call your local emergency number.';

/**
 * Full disclaimer stamped on Export Your Data files (PDF / CSV / JSON)
 * and clinician-facing PDF reports. Longer than the in-app footer so a
 * shared file still carries clear “not medical advice” language offline.
 */
export const DATA_EXPORT_DISCLAIMER =
  'DISCLAIMER: Shotday is a personal tracking tool, not a medical device and not medical advice, diagnosis, or treatment. Data is logged on your device for your own records. Always consult your prescribing physician before starting, stopping, or changing medication or diet. In an emergency, call your local emergency number. Estimates (including Food Snap nutrition values and active medication level) are approximate and for educational/habit-tracking reference only.';

/** Tag that appears next to dose-change confirmations. */
export const DOSE_CHANGE_DISCLAIMER =
  'Logging a dose change here only updates your tracker. Confirm any actual dose change with your prescriber.';

/** Tag that appears next to side-effect logging. */
export const SIDE_EFFECT_DISCLAIMER =
  'Severe side effects? Stop logging and call your doctor or emergency services.';
