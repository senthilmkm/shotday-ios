import { DATA_EXPORT_DISCLAIMER } from '../copy/disclaimers';
import type { ShotdayDb } from '../types/domain';
import { escapeHtml } from './doctorReportPdf';

function displayDrug(db: ShotdayDb): string {
  if (db.profile.drug === 'OTHER') {
    return db.profile.customDrugName?.trim() || 'Custom medication';
  }
  const raw = db.profile.drug.replace(/_/g, ' ').toLowerCase();
  return raw.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function fmt(iso: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function section(title: string, rows: string[]): string {
  if (rows.length === 0) {
    return `<h2>${escapeHtml(title)}</h2><p class="empty">None logged.</p>`;
  }
  return `<h2>${escapeHtml(title)}</h2><ul>${rows
    .map((r) => `<li>${escapeHtml(r)}</li>`)
    .join('')}</ul>`;
}

/** Stable basename for Settings / Home export share sheets. */
export function dataExportBaseName(now: Date = new Date()): string {
  return `Shotday-Data-Export-${now.toISOString().slice(0, 10)}`;
}

/**
 * Human-readable PDF export of the full Shotday log (not a raw dump).
 * CSV/JSON remain available for spreadsheet / backup use.
 */
export function buildDataExportHtml(db: ShotdayDb, now: Date = new Date()): string {
  const calorieGoal = db.profile.dailyCalorieGoalKcal;
  const fiberGoal = db.profile.dailyFiberGoalG;
  const profileRows = [
    `Medication: ${displayDrug(db)}`,
    `Current dose: ${db.profile.currentDoseLabel || (db.profile.currentDoseMg > 0 ? `${db.profile.currentDoseMg} mg` : 'Not set')}`,
    `Shot day: ${db.profile.shotDay}`,
    `Weight: ${
      db.profile.weight > 0 ? `${db.profile.weight} ${db.profile.weightUnit.toLowerCase()}` : 'Not set'
    }`,
    ...(calorieGoal != null && calorieGoal > 0
      ? [`Daily calorie guide: ${Math.round(calorieGoal)} kcal (optional)`]
      : []),
    ...(fiberGoal != null && fiberGoal > 0
      ? [`Daily fiber guide: ${Math.round(fiberGoal)} g (optional)`]
      : []),
  ];

  const injections = [...db.injections]
    .sort((a, b) => new Date(b.takenAt).getTime() - new Date(a.takenAt).getTime())
    .slice(0, 200)
    .map((i) => `${fmt(i.takenAt)} · ${i.doseMg} mg · ${i.zone}${i.zoneNote ? ` (${i.zoneNote})` : ''}`);

  const symptoms = [...db.sideEffects]
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime())
    .slice(0, 200)
    .map((s) => {
      const peak = Math.max(...Object.values(s.metrics));
      const extras = [...s.chips, ...s.customSymptoms].join(', ');
      return `${fmt(s.loggedAt)} · day ${s.dayAfterShot} · peak ${peak}/5${extras ? ` · ${extras}` : ''}`;
    });

  const weights = [...db.weightEntries]
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime())
    .slice(0, 100)
    .map((w) => `${fmt(w.loggedAt)} · ${w.weight} ${w.unit.toLowerCase()}${w.note ? ` · ${w.note}` : ''}`);

  const foods = [...db.foods]
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime())
    .slice(0, 200)
    .map((f) => {
      const parts = [`${fmt(f.loggedAt)} · ${f.name}`];
      if (f.proteinGrams > 0) parts.push(`${f.proteinGrams} g protein`);
      if (f.calories != null && Number.isFinite(f.calories)) {
        parts.push(`${Math.round(f.calories)} kcal`);
      }
      if (f.fiberGrams != null && Number.isFinite(f.fiberGrams)) {
        parts.push(`${Math.round(f.fiberGrams)} g fiber`);
      }
      if (parts.length === 2 && f.proteinGrams === 0) {
        parts.push(`${f.proteinGrams} g protein`);
      }
      return parts.join(' · ');
    });

  const water = [...(db.waterEntries ?? [])]
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime())
    .slice(0, 200)
    .map((w) => `${fmt(w.loggedAt)} · ${w.amountOz} oz${w.label ? ` · ${w.label}` : ''}`);

  const doses = [...db.doseHistory]
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .slice(0, 50)
    .map((h) => `${fmt(h.startedAt)} · ${h.label} (${h.mg} mg)`);

  const refills = [...db.refillHistory]
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime())
    .slice(0, 50)
    .map((r) => `${fmt(r.loggedAt)} · ${r.type}${r.note ? ` · ${r.note}` : ''}`);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Shotday Data Export</title>
  <style>
    @page { margin: 48px 40px; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      color: #0f172a;
      font-size: 11px;
      line-height: 1.4;
    }
    h1 { font-size: 20px; color: #0f766e; margin: 0 0 4px; }
    .meta { color: #64748b; margin: 0 0 12px; }
    h2 {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0f766e;
      margin: 16px 0 6px;
      border-bottom: 1px solid #ccfbf1;
      padding-bottom: 3px;
    }
    section.block { page-break-inside: avoid; }
    ul { margin: 0; padding-left: 16px; }
    li { margin: 2px 0; }
    .empty { color: #94a3b8; margin: 0; }
    .disclaimer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      color: #475569;
      font-size: 10px;
      line-height: 1.45;
      page-break-inside: avoid;
    }
    .footer {
      margin-top: 10px;
      color: #64748b;
      font-size: 10px;
    }
  </style>
</head>
<body>
  <h1>Shotday data export</h1>
  <p class="meta">Generated ${escapeHtml(now.toLocaleString())}. Readable PDF of your on-device log.</p>
  <section class="block">${section('Profile', profileRows)}</section>
  <section class="block">${section('Injections (newest first)', injections)}</section>
  <section class="block">${section('Symptom check-ins', symptoms)}</section>
  <section class="block">${section('Weight', weights)}</section>
  <section class="block">${section('Food / protein / fiber', foods)}</section>
  <section class="block">${section('Water', water)}</section>
  <section class="block">${section('Dose history', doses)}</section>
  <section class="block">${section('Refill events', refills)}</section>
  <p class="disclaimer">${escapeHtml(DATA_EXPORT_DISCLAIMER)}</p>
  <p class="footer">Shotday keeps this data on your device. For spreadsheet analysis use CSV; for a full backup use JSON.</p>
</body>
</html>`;
}
