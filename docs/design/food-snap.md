# Food Snap — Design Document (Shotday)

**Status:** Phase A **implemented in repo** (client + `shotday-ios` proxy). Remaining ship work is **ops/store**: EAS **1.1.0** binary, ASC 7-day intro + listing, hosted legal HTML, TestFlight §27.  
**Implementation tracker:** **§28** — update Status as each item is completed (do not leave the table stale).  
**Target app version for Food Snap ship:** **`1.1.0`** (§15.1). Current production baseline: `1.0.3`.  
**Upgrade rule:** **1.1.0 must not** break existing trial/paid users or wipe local data (§15.2).  

**App:** Shotday iOS (`C:\Workspaces\Shotday`)  
**Related service (read-only reference):** CalSnap AI cloud function  
`https://us-central1-calsnap-ai-app.cloudfunctions.net/analyzeMeal`  
**HARD LOCK — CalSnapAI:** Do **not** modify any code under `C:\Workspaces\CalSnapAI`, and do **not** edit, redeploy, or change the CalSnap-owned `analyzeMeal` Cloud Function. Shotday may only **call** it (via Shotday proxy). See **§0**.  


**UI previews (open in a browser):** [`food-snap-previews.html`](./food-snap-previews.html)  
**Visual system:** §10 (maps to `src/theme/theme.ts` — not a separate CSS framework in-app)  
**E2E tech & navigation:** §21–§27 (routes, state machine, API + **§22.6 proxy gap fill**, modules, migration, edges, tests)  
**Build checklist:** §28 Implementation tracker (Status must be updated as work completes)

**Entry control:** teal **⊕** on **Fuel header only** → action sheet (Take photo / Library) → Review → Save. **No ⊕ on Home.**

**Auth/quota (locked):** **Option B** — Shotday proxy. Free = **1 lifetime Snap** (DeviceCheck + server quota). Trial/Pro = **unlimited** (RevenueCat `pro`). Apple intro = **7 days** (§13.1). Proxy JSON/auth/GCP/abuse: **§22.6**. Product rules: §13.

| Preview | Impacted surface |
|---|---|
| Fuel + ⊕ | Header plus, today kcal/protein/water strip, Snap rows |
| FAB vs header | Why header ⊕ wins over floating FAB |
| ⊕ action sheet | Chooser — not instant camera |
| Consent | AI Data Sharing modal (CalSnap-style; Google Gemini disclosure) |
| Review | Edit estimate before save |
| Home discovery | §6b next-step secondary link + Fuel today line |
| Home one-time tip | §6b Food Snap comfort tip (once) |
| Marketing copy | §6c where/how to say Food Snap (ASC, web, in-app) |
| History | Timeline Snap rows + optional day kcal |
| Weekly wrap | Avg kcal on shot-day eve comfort slot |
| Settings | Privacy / calorie + fiber guides (Phase B/C) |

---

## 0. Hard lock — CalSnapAI untouched (non-negotiable)

**At any cost:** Food Snap work must **never** modify CalSnapAI.

| Forbidden | Allowed |
|---|---|
| Edit, delete, or reformat any file under `C:\Workspaces\CalSnapAI` | **Read** CalSnapAI only as a reference for the live API contract |
| Change, redeploy, or “improve” CalSnap’s `analyzeMeal` function / GCP project `calsnap-ai-app` | Shotday **proxy** (`foodSnapAnalyze` in Shotday’s own GCP project) may **HTTP POST** the existing public `analyzeMeal` URL |
| Open PRs / commits in the CalSnapAI repo for Food Snap | All new backend code lives under Shotday (`backend/foodSnapAnalyze/` or equivalent) |
| Share Shotday secrets into CalSnap env or vice versa as a reason to touch CalSnap | Shotday Secret Manager holds Shotday’s copies of credentials needed to *call* the API |

**Rationale:** CalSnapAI is a separate product/workspace. Food Snap is Option B (proxy) so Shotday owns quota, secrets, and product policy without forking or patching CalSnap.

**If upstream `analyzeMeal` is insufficient:** do **not** patch CalSnap — either adapt the Shotday proxy mapping, or later consider Option C (Shotday-owned clone in Shotday GCP) as a **new** function. Still no edits to `C:\Workspaces\CalSnapAI`.

**Tracker:** Treat any accidental CalSnapAI change as a **revert-immediately** incident; §28 must never list CalSnapAI code edits as an implementation item.

---

## 1. Purpose

Help Shotday users on a **body-weight reduction** journey estimate **calories and macros** from a meal photo, while keeping Shotday’s core identity:

- **Protein-first** fuel logging (existing tiles stay primary)
- **Free forever** shot / food / symptom logging
- Calm GLP-1 UX (no calorie-shame, no MyFitnessPal clone)
- Five-tab IA unchanged: **Home · Shot · Fuel · Symptoms · Settings**

Food Snap is an **optional AI estimate** that enriches the Fuel log — not a sixth tab and not a replacement for one-tap protein presets.

---

## 2. Product principles

1. **Protein remains #1.** Calories support fat-loss insight; they must not outrank protein or shot rhythm on Home.
2. **Estimate, then confirm.** Every Snap result is editable before save; AI can be wrong.
3. **No guilt framing.** Copy avoids “you failed your budget.” Prefer “guide for weight loss” and “adjust if needed.”
4. **Explicit AI consent (CalSnap-style).** Shotday is otherwise on-device. Before the first Snap, show a full **AI Data Sharing** modal: what is sent, **Google Gemini** as processor, HTTPS, no sale of data, privacy link. Gate camera/library until the user Allows.
5. **Do not clutter.** At most one new primary entry (Fuel Snap) plus sparse insight surfaces (Home one-liner, weekly wrap).
6. **Reuse CalSnap’s `analyzeMeal` as a black-box HTTP API only.** Call via Shotday proxy. **Never** modify `C:\Workspaces\CalSnapAI` or the CalSnap-owned function (§0).

---

## 3. Goals and non-goals

### Goals (v1)

- Capture meal photo (camera or library)
- Call `analyzeMeal` and show calories + macros
- Save into Shotday’s local food log (extends today’s protein-only entries)
- Show daily calories + protein on Fuel and a compact line on Home
- Show Snap meals in History; include avg kcal in weekly wrap when relevant
- Privacy consent + soft disclaimer (not medical advice)

### Non-goals (v1)

- New bottom tab
- Full CalSnap UI (oil sliders, deep item editors, barcode, reports)
- Hard calorie budgets with lockouts or aggressive deficit UI
- Replacing manual protein tiles
- Changing **any** code in `C:\Workspaces\CalSnapAI` or editing/redeploying CalSnap’s `analyzeMeal` (**hard lock — §0**)
- Offline AI analysis

---

## 4. Current Shotday context

| Area | Today |
|---|---|
| Tabs | Home, Shot, Fuel (Food), Symptoms, Settings |
| Food model | `FoodEntry`: name, `proteinGrams`, preset flag, timestamp — **no calories** |
| Fuel UX | Protein target from weight (0.7 g/lb) + water; App Store copy historically said “no calories, no macros, no guilt” |
| Insights | Home next-step, trough ring, weekly wrap (shot-day eve), History timeline |
| Privacy | Local AsyncStorage; listing emphasizes no cloud |

Food Snap **extends** the food model and **updates** listing/privacy language when implemented.

---

## 5. API reference (existing `analyzeMeal`)

**Endpoint:** `POST https://us-central1-calsnap-ai-app.cloudfunctions.net/analyzeMeal`  
**Owner project:** `calsnap-ai-app` (Google Cloud)

### Expected nutrition payload (conceptual)

Implementation should confirm the live request/response contract from CalSnap docs/clients before coding. The backend normalizes fields in the spirit of:

| Field | Use in Shotday |
|---|---|
| `dish_name` / meal title | Display name (editable) |
| `total_calories` | Daily kcal totals |
| `total_protein_g` | Feeds existing protein progress |
| `total_carbs_g` / carbs | Optional detail |
| `total_fat_g` / fat | Optional detail |
| `total_fiber_g` / fiber | Optional GLP-1 constipation insight |
| `items[]` | Optional review breakdown; not required to persist item-level in v1 |

### Client responsibilities

- Send image in the format the function already accepts (match CalSnap client; do not invent a new contract without verifying)
- Handle network errors, timeouts, and empty/low-confidence results gracefully
- Never auto-save without user confirmation
- Treat macros as **estimates**

### Auth / quota — **locked: Option B (Shotday proxy)**

Live CalSnap `analyzeMeal` is **not** called from the app. The iOS client calls **only** a Shotday Cloud Function proxy (§22.4–§22.5).

| Concern | Design |
|---|---|
| Secrets | Proxy holds CalSnap Bearer / `APP_SECRET` (EAS / GCP secrets). **Never** in the IPA. |
| Free limit | **1 lifetime Food Snap** — enforced on proxy via **Apple DeviceCheck** + server bit (survives uninstall/reinstall). |
| Trial / Pro | **Unlimited** Snaps — proxy looks up entitlement via **RevenueCat REST** (or webhook-cached store). App does **not** send `isPro` / `X-Is-Pro`. |
| Abuse | Soft daily ceiling **30** Snaps/day for Trial/Pro (cost guard only — §22.6). |

App → proxy contract, auth, GCP deploy, DeviceCheck, and RC entitlement id: **§22.6**. Navigation/state: **§21–§27**.

---


## 6. Information architecture

### Primary entry — Fuel tab

- Header action: teal circular **⊕** (top-right next to “Fuel”)
- Tap ⊕ → **action sheet**: Take photo · Choose from library · Cancel (never open camera immediately)
- Stays with “log food”; does not compete with Shot on Home
- Fuel tabs remain Protein / Water; Snap is a **mode/action**, not a third peer tab

### Secondary entry — Home (optional, sparse)

- **No ⊕ / FAB on Home**
- **No ⊕ on the bottom Fuel tab icon**
- Home markets Snap with **words**; Fuel owns the **⊕ action**

### Avoid

- Sixth tab
- Home center plus / floating action button
- ⊕ badge on bottom tab bar
- Settings-only discovery
- Overlaying Snap on Shot celebration (wrong job)
- Jumping straight from ⊕ into the camera

---

## 6b. Marketing Food Snap on Home (best approach)

**Principle:** Market Snap loudly on the **App Store**; inside the app, **discover on Home with copy**, **act on Fuel with ⊕**.

### Chosen pattern (ship this)

**A. Fold into the existing next-step card (primary discovery)**  
When `buildHomeNextStep` action is `FOOD` (protein/water):

- Keep primary CTA: **Log protein ›** / **Log water ›**
- Add one secondary line: **Or snap a meal on Fuel ›**
- Tap → `navigate('Food')` (optionally scroll/focus header ⊕). **Do not** open camera or chooser from Home.

**B. One-time comfort tip (launch awareness)**  
Use the existing **single** Home comfort insight slot (same mutex as first-week / free-forever / weekly wrap):

- Badge: `NEW`
- Headline: `Food Snap`
- Detail: `Estimate calories from a meal photo on Fuel. Protein stays first.`
- Actions: **Got it** (dismiss) · **Try on Fuel ›** (navigate to Fuel)
- Profile flag e.g. `hasSeenFoodSnapHomeTip` — show once, never nag
- Priority: after first-week calm if still active; before or after free-forever tip (pick one order and keep it stable — recommend **after** first-week, **before** free-forever for launch)

**C. Fuel today line (ongoing, not a promo banner)**  
When the user has any kcal logged today (or always once Snap exists):

- `Today · 1,240 kcal · 82g protein`
- If no Snap yet and no kcal: optional muted subline `Snap meals on Fuel for calorie estimates` — remove after first Snap or tip dismiss

### Explicitly not on Home

| Pattern | Why reject |
|---|---|
| ⊕ / FAB | Competes with trough + next-step; wrong job for Home |
| Permanent “Calorie finder” card | Clutter; guilt/diet-app vibe |
| Auto camera from Home | Skips intent; breaks consent/chooser flow |
| ⊕ on bottom Fuel tab | Looks like a badge; mis-taps; tab bar must stay clean |

### Store vs in-app (summary)

| Channel | Message |
|---|---|
| ASC / web (loud) | Full Food Snap benefit — see **§6c** |
| Home | Soft discovery (A + B + C) |
| Fuel | Teal header ⊕ → action sheet → review → save |

### Copy tone on Home

- Prefer: “Estimate calories from a meal photo”
- Avoid: “calorie counter”, “diet tracker”, “you’re over budget”

---

## 6c. Where to say & how to say Food Snap (marketing copy — locked)

**Timing:** Say this **only with 1.1.0** (feature live). Do **not** put Food Snap AI claims on the live store/app while still on `1.0.3` without Snap (§12.1).

**Product truth to communicate:** Shotday can **estimate** calories and macros from a meal photo using AI (Google Gemini via Shotday proxy). Estimates are editable. Not medical/dietary advice. Protein logging stays primary; free forever logging unchanged.

### 6c.1 Where to say it

| Surface | Say Food Snap? | Role | Notes |
|---|---|---|---|
| **App Store — Description** | **Yes** | Primary acquisition | Replace/soften “No calories, no macros” (§12). Keep free-logging forever. |
| **App Store — What’s New (1.1.0)** | **Yes** | Launch beat | Lead with Food Snap. |
| **App Store — Promo text** | **Yes** | Short hook | ≤170 characters; estimate wording. |
| **App Store — Screenshots / preview video** | **Yes** | Proof | Show Fuel ⊕ → review macros; caption with estimate language. |
| **App Store — Review notes** | **Yes** (ops) | Reviewer path | How to try Snap; mention AI photo analysis + consent. |
| **Hosted marketing / `docs/legal/index.html`** | **Yes** | Web parity | Update “not a calorie diary” / “No calories” to allow Snap as optional estimate. |
| **FAQ (web `#faq` + any in-app help)** | **Yes** | Clarity | What Snap is, AI/Gemini, editable, free vs trial/Pro limits. |
| **Privacy policy HTML** | **Yes** (required) | Legal | Photos → proxy → Gemini; not retained in v1; journal on-device. |
| **Home — next-step secondary** | Soft | Discovery | “Or snap a meal on Fuel ›” — not a loud AI pitch. |
| **Home — one-time tip** | Soft | Launch awareness | §6b B copy. |
| **Fuel — header / empty subline** | Soft | Action | ⊕ is the verb; optional muted “Snap for calorie estimates”. |
| **AI consent modal** | Full disclosure | Trust | Name Gemini; not a marketing hype screen (§7.1a). |
| **Paywall / quota sheet** | **Yes** | Conversion | Snap as a Pro/trial benefit after free Snap used — still “estimate”. |
| **Settings — AI meal analysis** | Neutral | Control | Toggle label + short explainer. |
| **Onboarding Welcome / setup steps** | **No / minimal** | Shot-first | Do **not** center Food Snap in onboarding. Default **omit**. Stepped onboarding (not dense form): [`onboarding.md`](./onboarding.md). |
| **FirstShotTrial sheet** | Optional one line | After first shot | May mention Pro includes unlimited Food Snap — don’t make Snap the only reason to trial. |
| **Widget / push** | **No (v1)** | — | Out of scope. |

### 6c.2 How to say it — approved lines

**Preferred short names:** `Food Snap` · `Snap` (in-app once taught)

| Use | Approved copy |
|---|---|
| ASC promo / headline | `Food Snap — estimate calories & macros from a meal photo` |
| What’s New bullet | `Food Snap: snap a meal to estimate calories, protein, carbs, and fat — edit before you save. Protein logging stays free.` |
| Description paragraph | `New: Food Snap. Take or choose a meal photo and get an AI estimate of calories and macros. Adjust anything before it lands in your Fuel log. Manual protein and water stay one-tap and free forever.` |
| Home tip detail | `Estimate calories from a meal photo on Fuel. Protein stays first.` |
| Home secondary | `Or snap a meal on Fuel ›` |
| Paywall / quota | `Unlimited Food Snap estimates with Pro` / `You’ve used your free Food Snap — start your 7-day trial for more` |
| Screenshot caption | `Estimate · edit · save` |
| Disclaimer (near Snap / store) | `Estimates only — not medical or dietary advice.` |

**Macros to name in marketing (v1):** calories, protein, carbs, fat, and fiber (Review, Fuel guides, Settings goal, History charts, exports, doctor report).

### 6c.3 How **not** to say it — banned / avoid

| Avoid | Why |
|---|---|
| “Measures” / “calculates exact” / “accurate macros” | Overclaims AI; support + App Review risk |
| “Dietitian-grade” / “clinical” / “prescribes a diet” | Medical overreach |
| “Calorie counter” / “diet tracker” / “you’re over budget” | Shame tone; wrong brand |
| “All data stays on device” (unqualified) once Snap ships | False once photos hit the proxy |
| Advertising Food Snap on **1.0.3** before binary exists | Feature not available |
| Leading onboarding with AI food | Undercuts shot-first identity |

### 6c.3a Positioning vs protein

Always pair Snap with protein-first identity when space allows:

- Good: “Protein stays first. Food Snap adds optional calorie estimates.”
- Bad: Replacing protein tiles messaging with a calorie-only pitch.

### 6c.4 Retire / rewrite when 1.1.0 ships

These live lines **must change** in the same submit (also §13.2 / store docs):

| Current (pre-Snap) | Direction |
|---|---|
| “No calories, no macros, no guilt.” | → Guilt-free **estimates** optional via Food Snap; protein still one-tap; no shame UX |
| “not a calorie diary” | → Not a diet diary; optional AI meal estimates on Fuel |
| ASC privacy: no camera/photos | → Disclose camera/photo library for Food Snap |

---

## 7. User flows

### 7.1 First-time Snap — AI consent gate (required)

Same pattern as CalSnap’s `AIDataConsentModal` / `has_consented_ai_data_sharing` (Apple 5.1.1 / 5.1.2 style disclosure).

1. User taps Fuel header **⊕** (or Home deep-link `openSnap`)
2. If `profile.hasConsentedAiMealAnalysis !== true` → present **AI Data Sharing** modal (**§7.1a**); do **not** open camera/library yet
3. **Allow** → set `hasConsentedAiMealAnalysis: true` → proceed to chooser  
   **Decline** → dismiss → Fuel idle; manual protein/water still work; ⊕ can show consent again next tap
4. If already consented → skip modal → chooser

### 7.1a AI Data Sharing modal — content (Shotday-branded)

**Presentation:** full-height / page-sheet modal (scrollable), teal Shotday chrome — not a one-line alert.

| Block | Copy / content |
|---|---|
| Badge | Data Privacy & Protection |
| Title | AI Data Sharing Disclosure |
| Subtitle | Before analyzing a meal photo, review how data is processed. |
| **1. What is sent** | **Meal photos** from camera or library. (v1: no voice note / barcode unless added later.) |
| **2. Third-party AI** | Photo is sent securely to **Google Gemini AI** (via Shotday’s Cloud Function / proxy) to estimate calories, protein, carbs, fat, and fiber. |
| **3. Privacy & security** | HTTPS/TLS · Not sold to third parties · Processed for analysis only · State retention truthfully (ephemeral processing if that matches your GCP/Gemini settings; do not claim “zero training” unless your Google/Gemini terms & config actually support it) |
| **4. On-device journal** | Shot log, manual food, symptoms, weight stay on this iPhone unless the user exports/shares. |
| Disclaimer | Estimates only — not medical advice. |
| Link | Read full Shotday Privacy Policy → `https://www.spinwheelgo.com/shotday/privacy.html` |
| Primary CTA | **Allow & continue** |
| Secondary CTA | **Decline** (keep logging without AI Snap) |

**Settings (v1 or v1.1):** toggle “AI meal analysis” bound to the same flag (like CalSnap Settings). Turning **off** does not delete past Snap entries; next ⊕ shows the modal again (or blocks Snap until re-allowed — prefer re-show modal).

**Component name (planned):** `FoodSnapAIConsentModal` (parity with CalSnap `AIDataConsentModal`).

### 7.2 Capture → review → save

1. Chooser → camera or photo library (system permission) — **only after AI consent**
2. Compress → upload / analyze (loading state, cancelable if feasible) — see §21–§23 for nav/states
3. **Review sheet**
   - Meal name (editable)
   - Calories (editable)
   - Protein / Carbs / Fat (/ Fiber) (editable)
   - Optional: “AI estimate — adjust portions if needed”
4. **Save** → local `FoodEntry` (extended) + haptic + comfort toast  
   **Discard** → no log write
5. Fuel today strip updates; protein progress includes Snap protein

### 7.3 Failure paths

| Case | UX |
|---|---|
| Permission denied | Explain + link to iOS Settings; keep manual tiles |
| Network / 5xx | “Couldn’t analyze — try again or log protein manually” |
| Unusable result (0 kcal empty plate, etc.) | Soft message; allow manual entry |
| Rate / quota | Free exhausted → trial/paywall; Trial/Pro unlimited (proxy §22.5). Paywall **always dismissible** (circle back / Not now) — see [`onboarding.md`](./onboarding.md) §1.2 |

---

## 8. Data model (proposed)

Extend local food storage (schema migration when implemented). Conceptual shape:

```ts
// Proposed — not implemented
interface FoodEntry {
  id: string;
  loggedAt: string;
  name: string;
  proteinGrams: number;
  preset: boolean;

  // New / optional for Snap + future manual kcal
  calories?: number | null;
  carbsGrams?: number | null;
  fatGrams?: number | null;
  fiberGrams?: number | null;
  source?: 'PRESET' | 'CUSTOM' | 'SNAP';
  snapMeta?: {
    analyzedAt: string;
    /** Do not store full image long-term in v1 unless product requires it */
    hadPhoto: boolean;
  };
}
```

### Tracking priorities for weight reduction

| Persist | Priority | Why |
|---|---|---|
| Calories | P0 | Energy balance |
| Protein g | P0 | Muscle preservation + existing targets |
| Carbs / Fat g | P1 | Detail on review + optional day totals |
| Fiber g | P2 | GLP-1 GI insight |
| Itemized ingredients | P3 | Review-only in v1 |
| Photo blob | **Locked: do not persist** | Analyze → review from temp URI → discard local temp; never store image in AsyncStorage/Firestore. Macros only on Save. Revisit only if users demand re-edit-from-photo (Phase C+) |

### Derived aggregates (local)

- `caloriesForDay(foods, day)` — Phase A shows **logged sum only** (no goal ring)
- Reuse `totalProteinForDay`
- `avgCaloriesOnLoggedDays(foods, windowDays)` for weekly wrap
- **Calorie goal (locked):** none in Phase A; Phase B = optional **user-entered** daily kcal in Settings; auto/heuristic TDEE **not** in v1 (GLP-1 advice risk) — any future heuristic must be labeled estimate, never medical advice

---

## 9. UI surfaces — what shows where

### 9.1 Fuel (primary)

| Element | Content |
|---|---|
| Header | Teal ⊕ (opens photo chooser) |
| Today strip | **Calories** · **Protein** · Water (protein remains visually primary) |
| Protein list | Existing tiles + Snap-sourced rows with kcal subtitle |
| Empty state | Mention Snap as alternative to tiles |

### 9.2 Snap Review sheet (modal)

| Element | Content |
|---|---|
| Hero | Thumbnail (session only) |
| Fields | Name, kcal, P/C/F/(fiber) |
| Actions | Save · Discard · Retry |
| Footer | Estimate disclaimer |

### 9.3 Home (compact insight + Snap discovery)

| Element | Content |
|---|---|
| Next-step (when FOOD) | Primary log CTA + secondary **Or snap a meal on Fuel ›** |
| One-time comfort tip | Food Snap intro → Fuel (see §6b) |
| One line under next-step / fuel area | `Today · 1,240 kcal · 82g protein` |
| Rules | No ⊕ on Home; hide empty promo once tipped/snapped; never a large calorie ring that beats trough/shot |

### 9.4 History

| Element | Content |
|---|---|
| Timeline row | `Chicken bowl · 520 kcal · 38g protein` |
| Day group (optional) | Day kcal total when any entry has calories |

### 9.5 Weekly wrap (existing shot-day eve comfort slot)

| Element | Content |
|---|---|
| Extra line when kcal data exists | `Avg ~X kcal on logged days · protein Y/7 days` |
| Pair with | Weight delta only if weight entries exist (later) |

### 9.6 Settings

- **AI meal analysis** toggle ↔ `hasConsentedAiMealAnalysis` (v1 strongly recommended; CalSnap parity)
- Link to Privacy Policy
- **Calorie goal** on/off + number — **Phase B only** (user-entered; no auto algorithm in v1)
- Free Snap remaining — optional UX cache only; proxy/DeviceCheck are authoritative

### 9.7 Explicitly not on Home first viewport

- Large calorie dashboard
- Macro pie charts
- Competing cards with trough ring / next-step

---

## 10. Visual design — color, theme, style

Food Snap must look like **Shotday**, not a neon calorie app. Reuse the existing theme in `src/theme/theme.ts` (“medical-grade calm”). Do **not** introduce a second brand palette.

### 10.1 Source of truth (already in app)

| Token | Light | Role |
|---|---|---|
| `primary` | `#0E9F8E` (`teal500`) | ⊕ button, CTAs, SNAP chip, accents |
| `primary` pressed | `#0B8276` (`teal600`) | Pressed states |
| Soft teal wash | `#CCEEEA` (`teal100`) | Icon wells, chip background (`primary + '18'` pattern OK) |
| `bg` | `#F8FAFC` | Screen background |
| `surface` | `#FFFFFF` | Cards, sheets |
| `surfaceMuted` | `#F1F5F9` | Macro tiles, inset panels |
| `text` | `#0F172A` | Headlines |
| `textMuted` | `#64748B` | Secondary copy |
| `border` | `#E2E8F0` | Hairlines |
| `success` | `#10B981` | Saved / on-track toasts |
| `warning` | `#F59E0B` | Soft estimate caveats (not shame) |
| `danger` | `#EF4444` | Errors only (upload failed) — never “over calories” |

Dark mode: same `primary`; surfaces use `grey900` / `grey800` / `grey700` from theme.

### 10.2 Spacing, radii, type (reuse)

| System | Values |
|---|---|
| Spacing | `xs 4` · `sm 8` · `md 12` · `lg 16` · `xl 24` · `2xl 32` |
| Radii | cards `lg (16)` · sheets `xl (24)` · ⊕ / pills `full (999)` · chips `sm/md` |
| Type | `title` Fuel header · `heading` card titles · `body` / `caption` detail · `captionMedium` eyebrows |
| Elevation | Soft only — prefer border + light shadow; no multi-layer glow, no purple gradients |

### 10.3 Food Snap–specific components

**Fuel header ⊕**
- Size ~36×36, `borderRadius: full`, fill `primary`, icon `onPrimary` (`+`)
- Soft shadow: teal-tinted, low opacity (impressive but calm)
- Do **not** use a second color (orange/red FAB)

**Today strip (Calories · Protein · Water)**
- Three equal cards; **Protein** is the visual hero (tint border / soft teal wash / slightly stronger value color)
- Calories + Water: neutral `surface` + muted labels
- Numbers: bold; units in `caption` muted
- Avoid red/green “budget remaining” bars in v1

**SNAP chip**
- Eyebrow/chip: `primary` text on soft teal wash
- Label: `SNAP` (uppercase, `captionMedium`)
- Sits beside meal name in Fuel list + History

**Action sheet (after ⊕)**
- Dim backdrop ~40% slate
- Bottom sheet: `surface`, `radii.xl`, generous padding
- Rows: `surfaceMuted` rounded blocks, title + muted subtitle
- Cancel: outline / muted, not destructive red

**AI consent modal (`FoodSnapAIConsentModal`)**
- Page-sheet / full scroll modal (CalSnap parity), Shotday teal — not purple indigo
- Section cards for What / Gemini / Privacy guarantees
- Primary **Allow & continue** = teal filled; **Decline** = muted text button
- Privacy policy opens in browser

**Review sheet**
- Same modal/stack language as other Shotday sheets
- Review macro grid: 4 muted tiles (kcal / P / C / F); editable fields use standard inputs
- Primary **Save** = teal filled; **Discard** = bordered neutral

**Home discovery (§6b)**
- Next-step card unchanged accent treatment; secondary link = `primary` text, not a second button block
- One-time tip: standard comfort card; `NEW` eyebrow in `primary`
- No floating ⊕, no tab-bar badge, no full-bleed calorie hero

**Loading / success**
- Analyze: calm spinner on `primary`, caption “Estimating nutrition…”
- Save: existing comfort toast style (teal pill, short confirmation)

### 10.4 What “more impressive” means here

Do:
- Strong teal ⊕ affordance and clear SNAP chip hierarchy
- Protein-hero today strip (one glance: protein first, calories second)
- Polished sheet motion (fade / slide) consistent with current modals
- Crisp empty/loading/error states

Don’t:
- Purple/indigo AI clichés, neon gauges, confetti calorie celebrations
- Dark-mode-only Snap UI
- Heavy glassmorphism or glow stacks
- Guilt meters (red over-budget rings)

### 10.5 CSS / implementation note

- **App:** React Native `StyleSheet` + `useTheme()` tokens — no web CSS in product code
- **Design previews only:** `docs/design/food-snap-previews.html` mirrors these tokens for stakeholder review
- When implementing, prefer theme keys over hardcoded hex so light/dark stay correct

### 10.6 Preview reference

Open [`food-snap-previews.html`](./food-snap-previews.html) for visual mockups aligned to this section.

---

## 11. Copy guidelines

**Good**

- “AI estimate — adjust if the portion looks off”
- “Protein first; calories are a guide for weight loss”
- “Photo is sent only to analyze this meal”

**Avoid**

- “You blew your calories”
- “Unlock everything with a free trial” style confusion with Pro
- Implying clinical accuracy or dietitian-grade analysis

Disclaimer (in-app + privacy update): tracking tool, not medical advice; estimates only.

---

## 12. Privacy, legal, App Store

| Topic | Design requirement |
|---|---|
| AI consent | Full **AI Data Sharing** modal before first camera/library use; name **Google Gemini**; Allow/Decline; optional Settings toggle (§7.1a) |
| Privacy policy | Update Shotday privacy page: meal photos may be sent for AI nutrition analysis via Google Gemini / Cloud Function; **photos not retained** after analysis in v1; retention & training claims must match actual GCP/Gemini config |
| App Store description | Soften “no calories” language when feature ships; keep free logging forever — approved lines in **§6c** |
| Camera usage string | `NSCameraUsageDescription` (+ photo library if needed) |
| Encryption / export | Unchanged if still non-exempt; confirm if new networking changes answers |
| Not medical advice | Retain existing disclaimer surfaces |

### 12.1 Copy timing (locked)

Ship privacy + ASC updates in the **same release train as the Food Snap camera binary** — not earlier “empty” claims, not deferred after users already have Snap.

| When | What |
|---|---|
| **Before** the EAS Build that adds camera/picker | Update hosted privacy URL (`…/shotday/privacy.html`): meal photos → Shotday proxy → Google Gemini; journal on-device; DeviceCheck; **no photo persistence** in v1 |
| **Same App Store submit** as that binary | ASC Privacy Nutrition Labels as needed; What’s New; description; review notes mentioning AI meal photo analysis |
| **Do not** | Submit a camera-capable binary while store/privacy still imply “everything stays on device with no cloud AI” |

**Product honesty:** Food Snap is a deliberate exception to “no cloud.” Marketing must not claim all data never leaves the device once Snap exists — distinguish **journal data (local)** vs **Snap analysis (network)**.

---

## 13. Monetization (locked)

| Tier | How proxy knows | Snap access |
|---|---|---|
| **Free** | No active Trial/Pro from RevenueCat | **1 lifetime** Food Snap (DeviceCheck + server quota). Then ⊕ → trial/paywall. |
| **Apple intro trial / Pro** | RevenueCat subscriber entitlement active | **Unlimited** Food Snaps (same policy for trial and paid Pro). |
| All tiers | — | Unlimited **manual** protein/water (unchanged). |

### 13.1 Apple intro trial length (locked)

| Item | Choice |
|---|---|
| Duration | **7 days** (not 14) |
| Where configured | App Store Connect → subscription Introductory Offer → Free, **7 days** on monthly + yearly |
| In-app copy | `APPLE_TRIAL_LABEL` / paywall / FirstShotTrial → **“7-day”** |
| ASC listing / promo / legal | Must say **7-day** free trial (Guideline 3.1.2 — no mismatch with offer) |
| Food Snap cost rationale | Shorter window + soft abuse **30**/day caps Gemini spend vs a 14-day unlimited-Snap trial |
| Proxy | Unchanged — only cares that RC `pro` is active, not trial day count |
| Pro price (USD, locked 1.1.0) | **$9.99/month** or **$34.99/year** (**71%** save vs monthly: `round(1 − 34.99/(9.99×12))`). Paywall computes live via `pricing.ts`. |

### 13.2 Copy sweep requirement (locked) — **7-day everywhere, no leftover 14-day**

**Requirement:** Before shipping the 7-day intro offer, **every** user-facing and store-facing surface that mentions the Apple Pro trial must say **7-day** (or “7 days”), not 14. Includes hosted HTML, FAQ sections, and all iOS app strings. A single leftover “14-day” is a Guideline **3.1.2** risk.

| Surface | Examples to update / grep |
|---|---|
| **Hosted HTML** | `docs/legal/index.html` (pricing + **`#faq`**), `docs/legal/terms.html`, privacy if it mentions trial, any marketing landing HTML |
| **FAQ (web)** | FAQ answers that currently say “14-day trial” → **7-day** |
| **FAQ / help in iOS app** | Any Settings help, subscription explainer, onboarding FAQ-style copy |
| **iOS app UI copy** | `APPLE_TRIAL_LABEL`, `FREE_TRIAL_LABEL` (`src/copy/subscription.ts`, `src/domain/entitlement.ts`); Paywall; Home Pro blurb; Settings subscription line; Welcome/onboarding; `FirstShotTrialSheet` |
| **IAP fallbacks** | `iap.ts` mock `introLabel` (“14 days free” → “7 days free”) |
| **ASC / store docs** | `docs/store/app-store-listing.md`, `iap-products.md`, `app-store-connect-setup.md`, `revenuecat-setup.md`; live ASC description, What’s New, review notes |
| **Comments / types** | Profile field comments that say “14-day free trial” (avoid shipping stale docs in repo that reviewers/devs trust) |

**Mandatory check before submit:**

```text
rg -i "14-day|14 day|14 days" --glob "!**/node_modules/**" --glob "!**/food-snap.md"
```

Expect **zero** hits that describe the **Apple Pro introductory trial** (chart windows like “last 14 days” of protein history are OK if unrelated to subscription).

**Rules**
- Do **not** trust a client `isPro` flag for limits.
- Free quota is **lifetime 1**, not 1/day — reinstall must not reset it (DeviceCheck).
- After **7-day** trial expires → treat as Free with free Snap already consumed → next Snap requires subscribe.
- Core shot / manual food / symptoms stay free. Snap is the AI upsell surface.

**Accepted leakage (no account):** new device / factory reset / DeviceCheck unavailable may allow another free Snap — optional soft IP/day guard; do not require Sign in with Apple for v1.

---

## 14. Phased delivery

Item-level Status lives in **§28**. Phases below are the grouping only.

### Phase A — Foundation (ship candidate)

1. Consent + camera/library  
2. **Shotday proxy** client (not direct CalSnap) + DeviceCheck token + review sheet  
3. Proxy quota: 1 free lifetime / unlimited Trial·Pro via RC  
4. Extended `FoodEntry` + migration  
5. Fuel today strip (kcal + protein + water)  
6. History rows + quota → paywall path  

### Phase B — Insights

1. Home one-liner  
2. Weekly wrap avg kcal  
3. **User-entered** calorie goal in Settings (optional; no auto TDEE)  

### Phase C — Polish / Pro

1. Doctor report / export columns  
2. Weight correlation (“kcal vs prior week”)  
3. Stronger review editing (portion scale)  
4. Abuse ceiling ops tuning (default 30/day already locked)  
5. **App Attest ↔ `rc_app_user_id` binding** (post-launch hardening — not a v1 ship blocker)

---

## 15. Native libraries & binary impact

Shotday today has **no** camera / image-picker packages (`package.json`). Food Snap needs new Expo modules and a **new EAS production build** (not OTA-only), because Info.plist usage strings and native modules change.

### Required (v1)

| Package | Purpose | Native? |
|---|---|---|
| **`expo-image-picker`** | Camera capture + photo library pick (recommended primary) | Yes — new native module + permission strings |
| *(config)* Camera / library usage descriptions in `app.json` → iOS `Info.plist` | App Store / OS permission prompts | Yes — binary |

**Recommended approach:** use **`expo-image-picker` only** for v1 (camera *or* library). That matches common Expo patterns and is enough for Snap → upload → review.

Suggested `app.json` keys when implementing (not applied yet):

- `NSCameraUsageDescription` — e.g. “Shotday uses the camera to estimate calories and macros from a meal photo.”
- `NSPhotoLibraryUsageDescription` — e.g. “Shotday lets you choose an existing meal photo to estimate nutrition.”

### Optional (not required for v1)

| Package | When to add |
|---|---|
| `expo-camera` | Only if we need a custom in-app camera UI (CalSnap uses both; Shotday can skip for v1) |
| `expo-image-manipulator` | Client-side resize/compress before upload (cost/latency); can also compress via picker quality options first |
| `expo-file-system` | If we need explicit file URIs / cleanup beyond what the picker returns |
| `expo-network` / NetInfo | Optional offline detection before calling `analyzeMeal` |

### Already in Shotday (reuse — no new native dep)

| Existing | Use for Snap |
|---|---|
| `fetch` / HTTPS | POST image to **Shotday proxy** (not CalSnap directly) |
| AsyncStorage + domain storage | Persist extended `FoodEntry` locally |
| `expo-haptics` | Success on save |
| Navigation / modals | Consent + review sheets |
| RevenueCat (`react-native-purchases`) | App already uses for Trial/Pro; **proxy** uses RC REST with same App User ID — app does not send Pro flag |
| DeviceCheck (`react-native-device-check` + config plugin) | Token every proxy request; free-Snap bit0 |

### Explicitly not needed for Food Snap v1

- ML on-device packages (Core ML wrappers, TensorFlow Lite, etc.) — analysis stays on the cloud function  
- New IAP / RevenueCat **packages** — SDK already present; proxy needs RC **secret API key** in GCP  
- Push-notification changes — Snap does not require them  
- Sign in with Apple — not required for free quota if DeviceCheck is wired |

### Ship constraint

| Change type | Delivery |
|---|---|
| Native modules + Info.plist permission strings | **EAS Build** (new App Store / TestFlight binary) |
| Review UI, Fuel strip, History rows, consent flags (after binary exists) | Can iterate partly via **EAS Update** once the binary includes picker + permissions |

### 15.1 Target marketing version (locked)

| Item | Value |
|---|---|
| **Food Snap first ship version** | **`1.1.0`** |
| Current baseline (pre–Food Snap) | `1.0.3` (see `app.json` / `package.json` today) |
| Why `1.1.0` | Native modules (picker + DeviceCheck) + major feature — minor bump, not a patch |
| Files to bump together at implement | `app.json` → `expo.version`, root `package.json` → `version`, `package-lock.json` root version |
| iOS build number | Leave to EAS remote / autoIncrement — do **not** hardcode stale `buildNumber` in `app.json` |
| Android `versionCode` | Same — remote/autoIncrement if used |
| OTA | Do **not** ship Food Snap camera/DeviceCheck via OTA on `1.0.3`; first Snap binary is **`1.1.0`** |
| Proxy `app_version` field | Client should send `"1.1.0"` (or the live `expo.version`) after bump |
| Upgrade safety | **§15.2** — must not harm existing trial/paid users or wipe local data |

### 15.2 Upgrade safety — `1.0.x` → `1.1.0` (locked, non-negotiable)

Updating to **1.1.0** must be a **additive, backwards-compatible** upgrade. Existing **Apple intro trial**, **paid Pro**, and **all local journal data** must survive.

| Must preserve | How |
|---|---|
| **Paid Pro** | Do not clear `profile.proUntil`, do not change RevenueCat App User ID strategy, do not force logout/restore that drops entitlement. After update, `configureIap` + existing RC anonymous id should still resolve `pro`. |
| **Active Apple trial** | Same as Pro — trial is StoreKit/RC entitlement. Users mid-trial keep remaining time from **Apple** (ASC intro length change to 7-day applies to **new** intro offers, not clawback of an already-started 14-day intro). |
| **Free forever logging** | Shot / food / symptoms / dose / refill / history / weight paths unchanged in behavior for non-Snap users. |
| **Local DB** | Keep storage key `@shotday/db/v1`. **Do not** call `clearDb` on upgrade. **Do not** bump `schemaVersion` in a way that triggers `migrate()` → `EMPTY_DB` reset (today unknown schema **wipes** data — Food Snap must only **add optional fields** via `{ ...defaults, ...persisted }` spread). |
| **Existing `FoodEntry` rows** | Old protein-only rows stay valid; new calorie fields optional. |
| **Profile flags** | Preserve `hasSeenFirstShotTrialPrompt`, notification prefs, drug/dose/weight, etc. New Snap flags default only when missing. |
| **Dev override** | Preserve `devProOverride` if set (debug builds). |

| Must not do on 1.1.0 upgrade | Why |
|---|---|
| Reset AsyncStorage / “migrate by wiping” | Loses injections, foods, symptoms, entitlement mirrors |
| Require re-subscribe / re-start trial | Breaks paid and trial trust |
| Change bundle id or RC project linkage | Orphans purchases |
| Gate core logging behind Snap consent or network | Violates free-forever promise |
| Auto-consume DeviceCheck free Snap for Pro users in a way that affects entitlement | DeviceCheck is Snap-quota only — never tied to Pro status |
| Re-show FirstShotTrial solely because version bumped | Respect existing `hasSeenFirstShotTrialPrompt` |

**7-day trial copy vs live subscribers:** Changing ASC intro to 7 days and in-app copy to “7-day” must **not** shorten an already-granted Apple trial. Copy describes the **current offer for new subscribers**; existing trials follow Apple’s original grant.

**Verification (required before 1.1.0 submit):**

1. Install **1.0.3** → log shots/food/symptoms → start trial or purchase Pro → update to **1.1.0** TestFlight → confirm data + Pro/trial still active without restore drama.  
2. Free user on 1.0.3 with rich local history → update → history intact; Snap ⊕ appears; no wipe.  
3. Automated/storage tests: migrate of a **1.0.3-shaped** blob gains Snap defaults **without** dropping arrays or `proUntil`.

**Tracker:** §28 items **N7**, **C1**, **V5**.

CalSnap reference (do not copy code blindly; packages differ by SDK): CalSnapAI currently lists `expo-image-picker` and `expo-camera`. Shotday on Expo SDK 54 should install SDK-compatible versions via `npx expo install expo-image-picker` when implementation starts.

---

## 16. Technical notes (for later implementation — not building now)

- Prefer JS/OTA-safe work where possible after the camera-capable binary ships; **first Snap release still needs EAS Build**
- Reuse patterns: `deferPresentation`, comfort toasts, Fuel `nextAfterLog`, Home comfort mutex (don’t stack Snap sheets on trial/reminder)
- Keep analysis off the critical path for shot logging
- Pin/verify TLS endpoint; handle large image compression before upload (match CalSnap practices)
- Feature flag / remote kill switch recommended if shared GCP cost spikes

---


## 17. Success metrics (product)

- % of Fuel users who complete ≥1 Snap / week  
- Share of protein grams coming from Snap vs presets  
- % of Snap results edited before save (quality signal)  
- Retention: users with Snap + weight logs vs protein-only  
- Support load: “inaccurate calories” tickets  
- GCP cost per active Snap user  

---

## 18. Open questions

### P0 — resolved (see §13, §22.4–§22.5)

| # | Topic | Decision |
|---|---|---|
| 1 | Auth to CalSnap `analyzeMeal` | **Option B** — Shotday proxy holds Bearer + app secret |
| 2 | Billing / tenancy | Proxy may forward to shared CalSnap function; Shotday owns quota/entitlement |
| 3 | Free quota identity | **Apple DeviceCheck** + server bit (not local UUID alone) |
| 4 | Free / paid Snap caps | Free = **1 lifetime**; Trial/Pro = **unlimited** via **RevenueCat** server lookup (no client `X-Is-Pro`) |

### P1 — resolved in §22.6

| # | Topic | Decision |
|---|---|---|
| 5 | Proxy JSON contract | §22.6.2–§22.6.3 locked |
| 6 | App→proxy auth | DeviceCheck every request + RC lookup + request_id/timestamp; no App Attest v1 |
| 7 | GCP deploy | Canonical project id **`shotday-app`**; if taken use `shotday-ios` / `shotday-prod` and patch URL — CF gen2 `foodSnapAnalyze` `us-central1` |
| 8 | DeviceCheck module | `react-native-device-check` + Apple capability + `.p8` in Secret Manager |
| 9 | RC entitlement | **`pro`** (fallback `pro_access`); secret API key on proxy |
| 10 | Abuse ceiling | **30** successful Snaps / UTC day / RC user (env-tunable) |
| 11 | Photo persistence | **No** — temp URI for review only; discard after save/cancel; macros only on device |
| 12 | Calorie goal | **None in Phase A**; Phase B = user-entered only; no auto heuristic in v1 |
| 13 | Privacy / ASC timing | **Same release train** as Food Snap camera binary (§12.1) |
| 14 | App Attest | **Post-v1 / Phase C** — not a launch blocker |
| 15 | Apple intro trial length | **7 days** (§13.1) |
| 15b | Trial copy sweep | HTML + FAQ + iOS app + store docs must all say **7-day**, not 14 (§13.2) |

### P2 — polish (non-blocking)

16. Cancel-in-flight upload UX details  
17. Doctor report / export calorie columns (Phase C)  
18. Exact RC REST field parsing against live subscriber payload in staging  
19. Execute GCP project create and write the **actual** project id into env/docs if not `shotday-app`  
20. When changing live offer 14→7: update ASC intro + `docs/store/*` + legal landing copy (still may say 14 until executed)

---

## 19. Decision summary

| Decision | Choice |
|---|---|
| Tab IA | Keep 5 tabs; Snap lives in **Fuel** |
| Primary insight | Daily **kcal + protein** on Fuel; sparse Home line |
| Weight-loss focus | Calories tracked; protein still hero; weekly avg kcal on wrap |
| Data | Extend local food log; cloud only for analysis |
| v1 depth | Review + save totals; not full CalSnap clone |
| Tone | Estimate, editable, no shame |
| Visual | Reuse Shotday teal theme; protein-hero strip; calm ⊕; no neon/guilt UI (§10) |
| Navigation | Fuel-local flow + optional stack `FoodSnapReview`; Home only `navigate('Food')` (§21) |
| Native (v1) | **`expo-image-picker` + Info.plist usage strings**; skip `expo-camera` unless custom camera UI is required |
| First ship | **EAS Build** required (not OTA-only) |
| App version | **`1.1.0`** for Food Snap first ship (§15.1); baseline today `1.0.3` |
| 1.1.0 upgrade | **No** impact to existing trial/paid users or local data (§15.2) |
| Home marketing | Next-step secondary link + one-time tip + fuel today line; **no Home ⊕** |
| Food Snap marketing copy | **§6c** — where/how to say; estimate language; same-train as 1.1.0; no onboarding takeover |
| App onboarding (parallel) | Stepped flow — not dense form — [`onboarding.md`](./onboarding.md); Snap stays out |
| Never stuck | CalSnap-style **circle back** on setup steps; Paywall always dismissible ([`onboarding.md`](./onboarding.md) §1.1–§1.2) |
| End onboarding Paywall | **Yes, with Skip** — SetupComplete → Paywall → Skip/subscribe → Home ([`onboarding.md`](./onboarding.md) §1.4) |
| Paywall reassurance | **“Nothing due today. Cancel anytime in Apple ID settings.”** when intro trial applies ([`onboarding.md`](./onboarding.md) §1.4a) |
| AI consent | Full **AI Data Sharing** modal before first Snap; disclose **Google Gemini**; Settings toggle (§7.1a) |
| CalSnapAI workspace | **HARD LOCK — never modify** `C:\Workspaces\CalSnapAI` or CalSnap `analyzeMeal` (§0) |
| Backend | **Option B — Shotday proxy** (secrets never in IPA); call existing `analyzeMeal` only |
| Free Snap | **1 lifetime** via **DeviceCheck + server quota** (reinstall-resistant) |
| Trial / Pro Snap | **Unlimited** via **RevenueCat** server entitlement lookup |
| Apple intro trial | **7 days** (ASC + in-app + listing copy must match; §13.1) |
| Pro price (USD) | **$9.99/mo** or **$34.99/yr** (ASC + fallbacks + landing; yearly **71%** vs monthly) |
| Trial copy sweep | All HTML, FAQ, and iOS strings → **7-day**; no leftover 14-day Pro trial (§13.2) |
| Client limit flags | **Do not send** `isPro` / `X-Is-Pro` from app — proxy decides |
| Proxy contract | §22.6 request/response JSON locked |
| App→proxy auth | DeviceCheck + RC App User ID + request_id/timestamp (no App Attest v1) |
| GCP | `shotday-app` / `foodSnapAnalyze` / `us-central1` + Secret Manager |
| RC entitlement | **`pro`** (fallback `pro_access`) via secret API key |
| DeviceCheck | Bit0 = free Snap consumed; `react-native-device-check` |
| Abuse ceiling | **30**/UTC day for Trial·Pro |
| Photo persistence | **No** — analyze/review temp only; do not store image |
| Calorie goal | Phase A none; Phase B user-entered only; no auto TDEE in v1 |
| Privacy / ASC copy | Same binary/submit as Food Snap (§12.1); privacy URL before review |
| GCP project id | Prefer `shotday-app`; substitute if taken; patch `EXPO_PUBLIC_FOOD_SNAP_PROXY_URL` |
| App Attest | Phase C / post-launch only |

---

## 20. Document history

| Date | Change |
|---|---|
| 2026-03-05 | Initial design from product discussion (pre-implementation) |
| 2026-03-05 | Added static screen previews: `food-snap-previews.html` |
| 2026-03-05 | Added native libraries & binary impact |
| 2026-03-05 | Previews + IA updated for Fuel-header ⊕ → action sheet (no Home FAB) |
| 2026-03-05 | Added §6b Home marketing best approach (next-step link + one-time tip) |
| 2026-03-05 | Previews updated for §6b Home discovery + one-time tip screens |
| 2026-03-05 | Added §10 Visual design (color, theme, style; maps to `theme.ts`) |
| 2026-03-06 | Added §21–§27 full E2E tech: navigation, state machine, API contract, architecture, migration, edges, tests |
| 2026-03-06 | AI consent upgraded to CalSnap-style AI Data Sharing modal (Gemini disclosure, Allow/Decline, Settings) |
| 2026-03-06 | Locked Option B proxy; free = 1 lifetime DeviceCheck+server quota; Trial/Pro unlimited via RevenueCat (§13, §22.4–§22.5) |
| 2026-03-06 | §22.6 gap fill: proxy JSON, auth, GCP deploy, DeviceCheck module, RC `pro`, abuse=30/day; flow diagram → proxy |
| 2026-03-06 | Locked remaining product gaps: no photo persist; calorie goal Phase B user-only; privacy/ASC same-train; GCP id rename policy; App Attest post-v1 |
| 2026-03-06 | Apple intro trial locked to **7 days** (§13.1) for Snap cost control; ASC/in-app copy must match |
| 2026-03-06 | §13.2 requirement: all HTML, FAQ, iOS app copy must use 7-day trial (no leftover 14-day) |
| 2026-03-06 | Added §28 Implementation tracker (living status table; update as items complete) |
| 2026-03-06 | §0 hard lock: never modify CalSnapAI workspace or CalSnap-owned `analyzeMeal` |
| 2026-03-06 | Target Food Snap ship version locked to **1.1.0** (§15.1) |
| 2026-03-06 | §15.2 upgrade safety: 1.1.0 must not affect trial/paid users or wipe local data |
| 2026-03-06 | Added §6c where/how to say Food Snap marketing (ASC, web, in-app; approved/banned lines) |
| 2026-03-06 | Linked stepped onboarding design (`onboarding.md`) — Snap omitted from setup |
| 2026-03-06 | Never-stuck nav: circle back + dismissible Paywall (`onboarding.md` §1.1–§1.2) |
| 2026-03-06 | Pro monthly price locked to **$9.99** (yearly remains $29.99; ~75% save vs monthly) — ASC + `iap.ts` fallbacks + landing/FAQ |
| 2026-03-06 | Pro yearly price locked to **$34.99** (**71%** save vs $9.99/mo) — Paywall shows computed Save % via `pricing.ts` |

---

# Part B — Full E2E tech & navigation

## 21. Navigation architecture

### 21.1 Current Shotday graph (unchanged backbone)

```
Root
├── OnboardingNavigator (until onboardingComplete)
└── AppNavigator (native stack)
    ├── MainTabs (bottom tabs)
    │   ├── Home
    │   ├── Shot
    │   ├── Food  ← tab label "Fuel"   [PRIMARY SNAP HOST]
    │   ├── Symptoms
    │   └── Settings
    ├── DoseLadder (modal)
    ├── Refill (modal)
    ├── WeeklyProgress (modal, Pro)
    ├── DoctorReport (modal, Pro)
    ├── Paywall (modal)
    ├── History (stack)
    └── MedicationLevels (modal, Pro)
```

### 21.2 Food Snap navigation decision (v1)

**Recommended:** keep Snap **mostly inside Fuel** with local React state + Modal sheets; add **one optional stack screen** for Review if the form is large.

| Approach | Pros | Cons | v1 choice |
|---|---|---|---|
| A. Fuel-local Modals only | No route churn; matches FirstShotTrial / CalSnap consent pattern | Heavy state in `FoodLogScreen` | **Default for AI consent + Chooser + Analyzing** |
| B. Stack screen `FoodSnapReview` | Cleaner edit form; back button; easier deep link later | Extra navigator entry | **Preferred for Review** |
| C. New tab | — | Violates 5-tab IA | Rejected |

### 21.3 Proposed route / param types

```ts
// MainTabsParamList — extend Food params only
Food: {
  initialTab?: 'PROTEIN' | 'WATER';
  /** Home §6b deep-link: focus Snap entry after landing on Fuel */
  openSnap?: boolean;
} | undefined;

// AppStackParamList — optional Review screen
FoodSnapReview: {
  localImageUri: string;
  /** Prefilled from analyzeMeal success */
  draft: {
    name: string;
    calories: number;
    proteinGrams: number;
    carbsGrams: number | null;
    fatGrams: number | null;
    fiberGrams: number | null;
  };
};
```

Home / tip CTAs:

```ts
navigation.navigate('Food', { openSnap: true });
// Fuel reads param once, clears it, then starts consent→chooser flow.
// Never: navigation that opens camera from Home directly.
```

### 21.4 Screen-by-screen navigation map

| From | User action | To | Notes |
|---|---|---|---|
| Fuel | Tap ⊕ | Chooser ActionSheet/Modal | After consent if needed |
| Fuel | Chooser → Take photo / Library | System picker | `expo-image-picker` |
| Fuel | Picker success | Analyzing overlay (Fuel modal) | Then Review |
| Fuel | Analyze success | `FoodSnapReview` stack **or** Review modal | Editable draft |
| Review | Save | pop/dismiss → Fuel | `updateDb` food entry + toast |
| Review | Discard | pop/dismiss → Fuel | No write |
| Review | Retry | Analyzing again | Same local image |
| Home next-step secondary | Or snap a meal on Fuel › | `Food` tab + `openSnap: true` | No camera |
| Home tip | Try on Fuel › | same | Marks tip seen |
| AI consent | Decline | Fuel idle | Flag stays false; Snap blocked until Allow |
| AI consent | Allow & continue | `hasConsentedAiMealAnalysis: true` → Chooser | |
| Permission denied | Open Settings | iOS Settings | Stay on Fuel |

### 21.5 Modal mutex (must not stack)

While Snap sheets are open, do **not** present:

- FirstShotTrialSheet  
- ShotReminderSheet  
- SoftReviewPromptSheet  
- SmartAlertsSheet / share cards  

Fuel-owned Snap flow should set a session flag (e.g. `foodSnapFlowActive`) that Home effects respect if user switches tabs mid-flow (prefer dismissing Snap flow on blur **or** pausing other prompts until Snap idle).

### 21.6 Flow diagram (logical)

```
[Fuel idle]
    │ ⊕
    ▼
{hasConsentedAiMealAnalysis?}
    │ no → [AI Data Sharing modal] → Allow→chooser / Decline→idle
    │ yes
    ▼
[Chooser: Take photo | Library | Cancel→idle]
    ▼
[System permission?] → deny → [Permission help] → idle
    ▼
[Picker] → cancel → idle
    ▼
    [Compress image] → [POST Shotday proxy foodSnapAnalyze]
    │                    (DeviceCheck token + rc_app_user_id + image)
    │
    ├─ success → [Review] → Save → [Fuel updated] / Discard → idle
    ├─ 401/403 → [Auth / DeviceCheck error] → idle or retry
    ├─ 429 free → [Quota sheet] → Paywall / start trial
    ├─ 429 abuse → [Slow down] sheet (Trial/Pro daily soft cap)
    └─ 5xx/network → [Retry / Manual log]
```

---

## 22. Live `analyzeMeal` API contract (CalSnap — **proxy-internal**)

**Shotday app does not call this URL.** Documented so the Option B proxy can forward correctly.

**Upstream URL:** `POST https://us-central1-calsnap-ai-app.cloudfunctions.net/analyzeMeal`  
**Source of truth (read-only):** `CalSnapAI/backend/analyzeMeal/index.js` — **read only; never edit or redeploy** (§0)

### 22.1 Request

| Part | Value |
|---|---|
| Method | `POST` only (`OPTIONS` for CORS preflight) |
| `Content-Type` | `application/json` |
| Header `Authorization` | **Required** `Bearer <token>` |
| Header `X-CalSnap-App-Secret` | **Required when** server env `APP_SECRET` is set; must match |
| Header `X-App-User-Id` | Recommended stable device/user id for quota |
| Header `X-Is-Pro` | `"true"` to skip free quota gate |
| Body `image_base64` | **Required** string (may include `data:image/jpeg;base64,` prefix; server strips it) |
| Body `voice_transcript` | Optional string (Shotday v1: omit) |
| Body `cultural_preset` | Optional string (Shotday v1: omit / `"Standard"`) |
| Body `user_id` | Optional fallback if header missing |
| Body `is_pro` | Optional boolean fallback |

**Limits:** `image_base64.length` must be ≤ `10 * 1024 * 1024` or **413**.

### 22.2 Success response (200)

```json
{
  "success": true,
  "data": {
    "dish_name": "string",
    "items": [
      {
        "name": "string",
        "weight_g": 0,
        "calories": 0,
        "protein_g": 0,
        "carbs_g": 0,
        "fat_g": 0,
        "fiber_g": 0
      }
    ],
    "estimated_oil_g": 0,
    "total_calories": 0,
    "total_protein_g": 0,
    "total_carbs_g": 0,
    "total_fat_g": 0,
    "total_fiber_g": 0,
    "glucose_impact_score": "string",
    "energy_crash_risk": "string",
    "ai_tip": "string"
  },
  "timestamp": "ISO-8601"
}
```

**Shotday v1 mapping (persist totals only):**

| API field | → FoodEntry |
|---|---|
| `data.dish_name` | `name` |
| `data.total_calories` | `calories` |
| `data.total_protein_g` | `proteinGrams` |
| `data.total_carbs_g` | `carbsGrams` |
| `data.total_fat_g` | `fatGrams` |
| `data.total_fiber_g` | `fiberGrams` |
| — | `source: 'SNAP'` |
| — | `preset: false` |

Ignore for v1 persist: `items[]`, oil, glucose/energy tip fields (may show tip once on Review optionally).

### 22.3 Error responses (client handling)

| Status | Body (typical) | Shotday UX |
|---|---|---|
| 401 | Missing Bearer | “Snap isn’t available yet” / config error (should not ship without auth plan) |
| 403 | Invalid App Signature | Same — secret mismatch |
| 400 | Missing/invalid `image_base64` | Retry capture |
| 413 | Image too large | Compress harder / retake |
| 429 | `QUOTA_EXCEEDED` | Quota sheet; optional Paywall |
| 503 | Free photo check unavailable | Retry later |
| 500 | Failed to analyze… | Retry / log protein manually |
| Network / timeout | — | Retry / manual |

**Client timeout recommendation:** 45–60s UI budget (server analysis has its own budget); show cancel if feasible (abort `fetch`).

### 22.4 Shotday auth strategy — **locked: Option B**

| Option | Status |
|---|---|
| **A. Shared secret in app + device UUID** | Rejected — secret extractable from IPA; UUID resets on reinstall |
| **B. Shotday proxy Cloud Function** | **Chosen** |
| **C. Dedicated Shotday `analyzeMeal` clone** | Deferred — revisit only if CalSnap sharing becomes ops/billing pain |
| **D. CalSnap Firebase login in Shotday** | Rejected — breaks no-account model |

**App → Shotday proxy only.** Proxy holds CalSnap `Bearer` + `APP_SECRET` (or calls Gemini directly later). Never embed CalSnap secrets in Expo channels / IPA.

**App request (conceptual):**

| Part | Value |
|---|---|
| URL | Shotday Cloud Function e.g. `POST …/foodSnapAnalyze` (exact URL TBD at implement) |
| Auth | Short-lived app attestation or signed request binding (implementation detail); include RC **App User ID** the purchases SDK already uses |
| Body / header | `device_check_token` (required for free path), `image_base64`, optional `snapUserId` (telemetry only) |
| **Not sent** | `is_pro`, `X-Is-Pro`, remaining snaps, daily cap |

**Proxy → CalSnap `analyzeMeal` (internal):** proxy may set `X-Is-Pro: true` when forwarding **after** Shotday has already enforced its own quota (so CalSnap’s free gate does not double-charge Shotday users incorrectly). Prefer treating CalSnap as an analysis engine and owning all product quota on Shotday.

### 22.5 Proxy quota & entitlement (locked)

```
onRequest(image, deviceCheckToken, rcAppUserId):
  1. Verify request authenticity (reject forged clients as far as practical)
  2. entitlement = RevenueCat GET /subscribers/{rcAppUserId}
       → has active Trial or Pro entitlement?
  3. if entitlement.active:
       optional: softDailyCount++ ; if > ABUSE_CEILING → 429
       → call analyzeMeal / Gemini
       → return { ok, data, tier: "pro"|"trial", remaining: null }
  4. else (Free):
       verify DeviceCheck token with Apple
       if freeSnapBit already set → 429 QUOTA_EXCEEDED
            { code, tier: "free", remaining: 0, upgrade: true }
       else:
         call analyzeMeal / Gemini
         on success: set DeviceCheck freeSnapBit = used
         → return { ok, data, tier: "free", remaining: 0 }
```

| Policy | Rule |
|---|---|
| Free | **1 lifetime** Snap; bit stored via **DeviceCheck** (survives uninstall/reinstall on same device) |
| Trial | Same as Pro for Snap — **unlimited** while RC says trial/intro active |
| Pro | **Unlimited** while RC Pro entitlement active |
| After trial ends | Free path; free bit usually already set → paywall |
| Client | Displays `remaining` / paywall from proxy response only |

**Reinstall loophole:** closed for same device by DeviceCheck. New phone / DeviceCheck failure: **fail closed** in production (deny free Snap; Trial/Pro still allowed via RC). Simulator/dev may bypass with `FOOD_SNAP_DEV_BYPASS=1` on proxy only.

**RevenueCat:** use **secret API key** on proxy only. Match the same App User ID the iOS SDK uses so trial start and Snap unlock stay in sync.

### 22.6 Gap fill — proxy contract, auth, GCP, DeviceCheck, RC (locked)

This section closes the remaining E2E holes so implementation can proceed without open architecture questions.

#### 22.6.1 GCP / deploy shape

| Item | Choice |
|---|---|
| Cloud project | **Live: `shotday-ios`** (canonical `shotday-app` was unavailable). **Never** reuse `calsnap-ai-app`. |
| Runtime | Cloud Functions **2nd gen**, Node 20, region **`us-central1`** |
| Function name | `foodSnapAnalyze` |
| Public URL | `https://us-central1-<actual-project-id>.cloudfunctions.net/foodSnapAnalyze` |
| App env | `EXPO_PUBLIC_FOOD_SNAP_PROXY_URL` = that URL |
| Trigger | HTTPS `onRequest`, max instance / concurrency tuned for cost |
| Timeout | **60s** (Gemini/analyzeMeal latency) |
| Memory | **512MiB** start; raise if OOM |
| Secrets (Secret Manager) | `CALSNAP_BEARER_TOKEN`, `CALSNAP_APP_SECRET`, `REVENUECAT_SECRET_API_KEY`, `DEVICECHECK_KEY_ID`, `DEVICECHECK_PRIVATE_KEY` (`.p8`), `DEVICECHECK_TEAM_ID` |
| Data store | **Firestore** (native mode) in same project — daily abuse counters + optional free-bit mirror |
| IAM | Function SA can read secrets; no public write to CalSnap secrets |

Deploy via Firebase CLI / `gcloud functions deploy` from a new folder e.g. `backend/foodSnapAnalyze/` **inside Shotday repo** (or sibling `ShotdayBackend` — prefer **in-repo `backend/`** for one PR). **Do not** put secrets in git.

#### 22.6.2 App → proxy request (locked JSON)

`POST {FOOD_SNAP_PROXY_URL}`  
`Content-Type: application/json`

```json
{
  "image_base64": "<string, required, may include data: URL prefix>",
  "device_check_token": "<base64 DeviceCheck token, required in production>",
  "rc_app_user_id": "<RevenueCat App User ID, required>",
  "request_id": "<uuid v4, required>",
  "client_timestamp": "<ISO-8601, required>",
  "snap_user_id": "<optional local UUID for support logs>",
  "app_version": "<e.g. 1.1.0>",
  "platform": "ios"
}
```

| Field | Rules |
|---|---|
| `image_base64` | Same size cap as CalSnap: length ≤ 10×1024×1024 else **413** |
| `device_check_token` | Required unless proxy `FOOD_SNAP_DEV_BYPASS=1` (simulator only) |
| `rc_app_user_id` | From `Purchases.getAppUserID()` after `configureIap` |
| `request_id` | Reject duplicate `request_id` seen in last 10 min (Firestore) — replay dampen |
| `client_timestamp` | Reject if \|now − ts\| > **5 minutes** |
| **Forbidden** | `is_pro`, `X-Is-Pro`, remaining count, entitlement claims |

#### 22.6.3 Proxy → app response (locked JSON)

**Success 200**

```json
{
  "ok": true,
  "tier": "free" | "trial" | "pro",
  "remaining": 0,
  "data": {
    "dish_name": "string",
    "total_calories": 0,
    "total_protein_g": 0,
    "total_carbs_g": 0,
    "total_fat_g": 0,
    "total_fiber_g": 0,
    "ai_tip": "string | null"
  },
  "request_id": "<echo>"
}
```

- Free success: `remaining` always **0** (lifetime 1 consumed).  
- Trial/Pro success: `remaining` = `null` (unlimited product policy) or omit.  
- Map `data.*` → `FoodSnapDraft` / `FoodEntry` as in §22.2.

**Error (4xx/5xx)** — body always JSON:

```json
{
  "ok": false,
  "code": "QUOTA_EXCEEDED" | "ABUSE_LIMIT" | "DEVICE_CHECK_FAILED" | "INVALID_REQUEST" | "IMAGE_TOO_LARGE" | "UPSTREAM_ERROR" | "UNAUTHORIZED" | "TEMP_UNAVAILABLE",
  "message": "human-readable short",
  "tier": "free" | "trial" | "pro" | null,
  "remaining": 0,
  "reset_at": "<ISO-8601 | null>",
  "upgrade": true,
  "request_id": "<echo or null>"
}
```

| HTTP | `code` | Client UX |
|---|---|---|
| 400 | `INVALID_REQUEST` | Retry / recapture |
| 401/403 | `UNAUTHORIZED` / `DEVICE_CHECK_FAILED` | Soft error; production free path blocked |
| 413 | `IMAGE_TOO_LARGE` | Compress / retake |
| 429 | `QUOTA_EXCEEDED` | Free exhausted → trial/paywall (`upgrade: true`) |
| 429 | `ABUSE_LIMIT` | “Try again tomorrow” (Trial/Pro soft cap); `reset_at` = next UTC midnight |
| 502/500 | `UPSTREAM_ERROR` | Retry / manual protein |
| 503 | `TEMP_UNAVAILABLE` | Retry later |

#### 22.6.4 App → proxy authenticity (locked v1)

No Shotday account. Authenticity stack:

1. **TLS** to GCP only.  
2. **Apple DeviceCheck** token verified server-side on **every** production request (proves real device / Apple ecosystem).  
3. **`rc_app_user_id`** trusted only as a *lookup key* for RevenueCat — never as proof of Pro by itself without RC REST confirmation.  
4. **Replay dampening:** `request_id` + timestamp window (§22.6.2).  
5. **Not in v1 (locked defer):** App Attest ↔ `rc_app_user_id` binding, Sign in with Apple — Phase C / post-launch if abuse appears in logs.  
6. **Not acceptable:** CalSnap `APP_SECRET` in the IPA; client-supplied `is_pro`.

**Threat notes (accepted for v1):**  
- A modified IPA can send another user’s `rc_app_user_id` if known → Phase C App Attest binding. RC anonymous IDs are not easily enumerable.  
- DeviceCheck free bit is the reinstall defense, not anti-IPA.

**Dev / simulator:** proxy env `FOOD_SNAP_DEV_BYPASS=1` skips DeviceCheck; never set on production.

#### 22.6.5 RevenueCat server lookup (locked)

| Item | Value |
|---|---|
| Entitlement id | **`pro`** (lowercase) — matches ASC/RC setup + `iap.ts` (`entitlements.active.pro`) |
| Also accept | `pro_access` as fallback if misconfigured (same as client) |
| API | `GET https://api.revenuecat.com/v1/subscribers/{rc_app_user_id}` |
| Auth | `Authorization: Bearer {REVENUECAT_SECRET_API_KEY}` (secret key, **not** `appl_` public key) |
| Active? | `subscriber.entitlements.pro` exists and `expires_date` is null or &gt; now *(RC JSON field names per current REST docs)* |
| Trial vs Pro | If entitlement active → treat as **unlimited Snap**. Optionally set response `tier` to `"trial"` when product period is intro (if RC payload exposes it); else `"pro"`. **Same Snap policy either way.** |
| Cache | Optional 5–10 min in-memory / Firestore cache of entitlement to cut RC QPS; invalidate on 429 storms not required v1 |
| App User ID source | Whatever ID `react-native-purchases` already uses after `configureIap` (anonymous `$RCAnonymousID:…` until/unless logged in). App must call configure before first Snap. |

#### 22.6.6 DeviceCheck (locked)

| Item | Choice |
|---|---|
| Capability | Enable **DeviceCheck** on App ID `com.senthil.shotday` in Apple Developer |
| Key | Create DeviceCheck key → `.p8` → GCP secret `DEVICECHECK_PRIVATE_KEY` + `DEVICECHECK_KEY_ID` + Team ID |
| Bit meaning | **Bit 0** = `freeSnapConsumed` (0 = unused, 1 = used). Bit 1 reserved. |
| Client module | **`react-native-device-check`** (or equivalent maintained fork) via Expo **dev client / prebuild** config plugin — not Expo Go |
| Client API | `src/foodSnap/deviceCheckToken.ts` → generate token per analyze request |
| Verify | Proxy → Apple DeviceCheck query/validate API with token |
| Free path | If RC not active: if bit0 set → `429 QUOTA_EXCEEDED`; else analyze → **on success** set bit0 = 1 |
| Fail closed | Invalid/missing token in production → `403 DEVICE_CHECK_FAILED` (free and “anonymous” path). If RC active Pro/trial, still require valid DeviceCheck in production to reduce bot spam; if Apple DeviceCheck outage → `503 TEMP_UNAVAILABLE` |
| Mirror (optional) | Firestore `foodSnapFree/{hashedTokenOrDevice}` = used — backup if bit update fails after success (ops alert); do not grant a second free Snap if mirror says used |
| Ordering | Prefer: analyze success → set DeviceCheck bit. Accept rare double-free if crash between success and bit set. |

#### 22.6.7 Soft abuse ceiling (locked)

| Tier | Product limit | Soft abuse ceiling |
|---|---|---|
| Free | 1 lifetime | n/a (already 1) |
| Trial / Pro | Unlimited | **30 successful analyzes / UTC day / `rc_app_user_id`** |

- Counter in Firestore: `foodSnapDaily/{rcAppUserId}_{yyyyMMdd}` → `count`, increment **after** successful upstream analyze (or before with refund-on-fail — prefer **after success**).  
- Exceeded → `429 ABUSE_LIMIT` + `reset_at` next UTC midnight.  
- Not marketed as a product limit; copy: “Daily safety limit — try again tomorrow.”  
- Tunable via proxy env `FOOD_SNAP_DAILY_ABUSE_LIMIT` default **30**.

#### 22.6.8 Proxy internal sequence (canonical)

```
1. Parse JSON; validate fields + image size + timestamp + request_id uniqueness
2. Verify DeviceCheck token with Apple (unless DEV_BYPASS)
3. RC GET subscriber(rc_app_user_id) → entitlementActive?
4. if entitlementActive:
     if dailyCount >= ABUSE_LIMIT → 429 ABUSE_LIMIT
     else → forward to CalSnap analyzeMeal with server secrets
            (set X-Is-Pro: true so CalSnap free quota does not apply)
     on success → incr dailyCount → 200 ok tier trial|pro
5. else (Free):
     query DeviceCheck bit0 (and optional Firestore mirror)
     if used → 429 QUOTA_EXCEEDED upgrade:true
     else → forward analyzeMeal (X-Is-Pro: true OR dedicated Shotday upstream user —
             prefer X-Is-Pro true so CalSnap quota is not dual-enforced)
     on success → set bit0 + mirror → 200 ok tier free remaining:0
6. Map upstream errors → §22.6.3 codes
```

#### 22.6.9 Client module checklist (auth/quota)

| Module | Responsibility |
|---|---|
| `foodSnapAnalyzeClient.ts` | Build §22.6.2 body; POST proxy; parse §22.6.3; never talk to CalSnap URL |
| `deviceCheckToken.ts` | Produce `device_check_token` |
| `getRcAppUserId()` | Thin wrapper around Purchases getAppUserID (ensure IAP configured) |
| Quota UI | Map `QUOTA_EXCEEDED` → paywall; `ABUSE_LIMIT` → calm limit sheet |

---

## 23. Client state machine

### 23.1 States

| State | UI | Allowed transitions |
|---|---|---|
| `idle` | Fuel normal | → `consent` / `chooser` |
| `consent` | AI Data Sharing modal | → `chooser` / `idle` |
| `chooser` | Action sheet | → `picking` / `idle` |
| `picking` | System UI | → `compressing` / `idle` |
| `compressing` | Brief progress | → `analyzing` / `error` |
| `analyzing` | Overlay “Estimating…” | → `review` / `error` / `quota` |
| `review` | Review screen/modal | → `saving` / `analyzing` (retry) / `idle` |
| `saving` | Button loading | → `idle` (success) / `error` |
| `quota` | Quota sheet | → `Paywall` / `idle` |
| `error` | Inline alert / sheet | → `chooser` / `idle` / `analyzing` |

### 23.2 Session / profile flags

| Flag | Storage | When set |
|---|---|---|
| `hasConsentedAiMealAnalysis` | `profile` | AI consent Allow (CalSnap parallel: `has_consented_ai_data_sharing`) |
| `hasSeenFoodSnapHomeTip` | `profile` | Tip Got it / Try on Fuel |
| `snapUserId` | `profile` (UUID v4 once) | Optional local id for logs/support — **not** the free-quota authority |
| `foodSnapFlowActive` | memory only | true while not `idle` |
| Free Snap consumed | **DeviceCheck + proxy** | Authoritative; local cache optional for UX only |
| Trial/Pro unlimited | **RevenueCat (proxy)** | Authoritative; app `hasProAccess` may hint UI but cannot bypass proxy |

### 23.3 Draft object (memory only until Save)

```ts
type FoodSnapDraft = {
  localImageUri: string;
  name: string;
  calories: number;
  proteinGrams: number;
  carbsGrams: number | null;
  fatGrams: number | null;
  fiberGrams: number | null;
  analyzedAt: string;
  rawTip?: string | null;
};
```

Discard clears draft and **deletes temp image file** if created. Save persists macros only — **never** the photo blob (§8 locked).

---

## 24. Module / file architecture (planned touch list)

No code yet — ownership map for implementation:

| Area | Planned path | Responsibility |
|---|---|---|
| API client | `src/foodSnap/foodSnapAnalyzeClient.ts` | POST **Shotday proxy** only; DeviceCheck token + RC app user id; map 429 → quota UX |
| DeviceCheck | `src/foodSnap/deviceCheckToken.ts` | Generate Apple DeviceCheck token for free path |
| Image prep | `src/foodSnap/prepareSnapImage.ts` | read URI → jpeg base64, size guard |
| Domain aggregates | `src/domain/foodCalories.ts` | `caloriesForDay`, `avgCaloriesOnLoggedDays` |
| Home tip gate | `src/domain/foodSnapHomeTip.ts` | `shouldShowFoodSnapHomeTip` |
| Types | `src/types/domain.ts` | extend `FoodEntry`, profile flags |
| Storage migrate | `src/storage/storage.ts` | defaults for new profile fields; normalize foods |
| Fuel UI | `src/screens/Food/FoodLogScreen.tsx` | ⊕, strip, chooser, analyzing, `openSnap` param |
| Quota / upsell UI | sheet on Fuel | Free exhausted → trial/paywall |
| AI consent UI | `src/components/FoodSnapAIConsentModal.tsx` | CalSnap-style AI Data Sharing disclosure |
| Chooser UI | ActionSheet / small modal component | Take photo / Library |
| Review UI | `src/screens/Food/FoodSnapReviewScreen.tsx` **or** modal | edit + save |
| Home | `src/screens/Home/HomeScreen.tsx` | §6b link, tip, fuel line, mutex |
| Comfort | `src/domain/homeComfort.ts` | tip priority + weekly wrap kcal |
| History | `src/screens/History/timeline.ts` (+ list UI) | SNAP rows, day kcal |
| Config | `app.json` | camera/library usage strings; DeviceCheck capability if required |
| Env (app) | `EXPO_PUBLIC_FOOD_SNAP_PROXY_URL` only | no CalSnap secrets |
| Env (proxy GCP) | CalSnap Bearer/secret, RC secret API key, DeviceCheck keys | never in git / IPA |
| Native dep | `package.json` | `expo-image-picker` + `react-native-device-check` |
| Backend | `backend/foodSnapAnalyze/` → GCP `foodSnapAnalyze` | §22.5–§22.6 quota + forward to analyzeMeal |
| RC helper | `src/foodSnap/getRcAppUserId.ts` | Purchases App User ID after configureIap |

**Out of scope / forbidden paths:** **everything** under `C:\Workspaces\CalSnapAI`. No Food Snap commit may touch that workspace. Proxy-forward only (§0).

---

## 25. Schema & migration plan

### 25.1 Profile additions (`DEFAULT_PROFILE` + migrate spread)

```ts
hasConsentedAiMealAnalysis?: boolean; // default false — AI Snap gate
hasSeenFoodSnapHomeTip?: boolean;     // default false
snapUserId?: string | null;           // default null → create on first use (telemetry only)
// Do NOT use a local boolean as source of truth for free Snap remaining —
// DeviceCheck + proxy own that. Optional UX cache is fine if clearly non-authoritative.
```

Existing `migrate()` already does `{ ...empty.profile, ...db.profile }`, so **new defaults apply without schemaVersion bump** if fields are optional — same pattern as `hasSeenFirstShotTrialPrompt`.

**§15.2 critical:** Do **not** change `CURRENT_SCHEMA_VERSION` for Food Snap unless a real v1→v2 migrator preserves all collections and `proUntil`. A version mismatch today **resets to empty DB** — unacceptable for 1.1.0 upgrades.

### 25.2 FoodEntry additions

Optional fields (§8). Old entries without calories remain valid; UI treats missing kcal as “protein-only row.”

### 25.3 Aggregates

- Day kcal = sum of `calories` where `Number.isFinite`  
- Weekly wrap avg = mean of per-day kcal over days with ≥1 kcal entry in last 7 local days  
- Protein totals unchanged (`totalProteinForDay`)

### 25.4 Export / doctor report

Phase A: CSV/JSON export should include new fields when present.  
Phase C: doctor report optional calorie summary — Pro-gated if desired.

---

## 26. Edge cases, permissions, accessibility

| Case | Expected behavior |
|---|---|
| User denies camera | Message + Open Settings; library still offered |
| User denies library | Message + Open Settings; camera still offered |
| App backgrounds mid-analyze | Keep promise; on return show result or error; avoid duplicate submits |
| Double-tap ⊕ / Save | Disable controls while `analyzing` / `saving` |
| Tab away mid-flow | Prefer keep modal mounted or reset to `idle` (choose one; recommend **reset to idle** on Fuel blur for v1 simplicity) |
| Huge image | Compress before POST; if still large → 413 copy |
| Analyze returns 0 kcal implausible | Server may repair; if still unusable → soft error + manual log |
| No network | Detect early if possible; “Connect to analyze — or log protein manually” |
| VoiceOver | ⊕ label “Add meal snap”; chooser rows labeled; Review fields labeled; Save/Discard |
| Dynamic type | Review form scrollable; don’t clip primary actions |
| Kill switch | Remote flag / missing auth config → hide ⊕ or show “coming soon” |

---

## 27. Test plan (when implementing)

### 27.1 Unit

- `caloriesForDay` / `avgCaloriesOnLoggedDays` (local timezone boundaries)  
- `shouldShowFoodSnapHomeTip` priority vs first-week / free tip  
- API error mapper (401/403/429/413/500 → UX codes)  
- FoodEntry mapping from `data` payload  
- migrate defaults for new profile flags  

### 27.2 Integration / component (as feasible)

- Fuel `openSnap` param starts consent/chooser once  
- Save writes food + updates strip  
- Mutex: Snap active suppresses review/trial prompts  

### 27.3 Manual TestFlight

1. Fresh install → Fuel ⊕ → consent → photo → review → save → strip/History  
2. Library path  
3. Deny permissions  
4. Airplane mode  
5. Free: first Snap succeeds; second Snap → quota / trial-paywall (proxy 429)  
6. Uninstall/reinstall: free Snap still blocked (DeviceCheck)  
7. Start Apple trial → Snap unlimited without client Pro flag  
8. Trial ends → Snap blocked again if free already used  
9. Home secondary link + one-time tip  
10. Dark mode Review/Fuel strip  
11. Confirm Pro/free **manual** logging elsewhere unaffected  

### 27.4 Pre-release checklist

- [x] Shotday proxy deployed; CalSnap + RC + DeviceCheck secrets in GCP only (`shotday-ios`)  
- [x] Actual GCP project id recorded; `EXPO_PUBLIC_FOOD_SNAP_PROXY_URL` matches  
- [x] App points at proxy URL only (no CalSnap secret in EAS public / IPA)  
- [x] Hosted privacy policy HTML updated in repo (§12.1) — **still publish to spinwheelgo.com** before submit  
- [ ] ASC description / What’s New / Privacy labels updated **same submit** as camera binary  
- [ ] Confirm no photo persistence in client or proxy storage  
- [ ] `NSCameraUsageDescription` / photo library strings present  
- [ ] DeviceCheck enabled for App ID / keys configured  
- [ ] Version bumped to **`1.1.0`** (§15.1); EAS Build of that binary (not OTA on 1.0.3)  
- [ ] §15.2: upgrade from 1.0.3 preserves trial/Pro and local data (no schema wipe)  
- [ ] **§0:** zero changes under `C:\Workspaces\CalSnapAI`; CalSnap `analyzeMeal` not edited/redeployed  
- [ ] §13.2: grep clean — no user-facing “14-day” Apple Pro trial left in HTML, FAQ, or iOS app  
- [ ] ASC intro offer + listing/legal match **7-day**  
- [ ] §28 tracker Status columns updated to match reality before submit  

---

## 28. Implementation tracker (living)

**How to use:** When an item is started or finished, **update this table in the same change** (Status + Notes/Date). Do not rely on chat memory alone.

**Status values:** `Not started` · `In progress` · `Done` · `Blocked` · `Deferred`

**Last tracker review:** 2026-03-06 — Phase A code complete in repo (Fuel state machine polish, mapping/export tests, 7-day copy grep); remaining: EAS 1.1.0 binary, ASC 7-day + listing, TestFlight verify.

### 28.1 Design / docs (meta)

| ID | Item | Phase | Status | Notes / date |
|---|---|---|---|---|
| D1 | Product + E2E design (`food-snap.md`) | Design | Done | Architecture locked §21–§27, §22.6 |
| D2 | HTML UI previews (`food-snap-previews.html`) | Design | Done | Includes AI consent preview |
| D3 | Keep §28 statuses current during implementation | Ongoing | Done | 2026-03-06 — statuses match repo; ops items left open |

### 28.2 Backend — Shotday proxy (§22.4–§22.6)

| ID | Item | Phase | Status | Notes / date |
|---|---|---|---|---|
| B1 | Create GCP/Firebase project (`shotday-app` or alternate) | A | Done | Live project **`shotday-ios`** (2026-03-06) |
| B2 | Secret Manager: CalSnap Bearer/secret, RC secret key, DeviceCheck `.p8` | A | Done | All six secrets on `shotday-ios` |
| B3 | Firestore: daily abuse counters + optional free-bit mirror | A | Done | Live `(default)` DB on `shotday-ios` / `nam5` |
| B4 | Implement `foodSnapAnalyze` Cloud Function (gen2, `us-central1`) | A | Done | Deployed Node 22 gen2 on `shotday-ios` |
| B5 | DeviceCheck verify + bit0 free Snap | A | Done | Keys in Secret Manager (`2UDRM4Y45M`); client needs EAS binary |
| B6 | RevenueCat REST entitlement `pro` lookup | A | Done | `lib/revenueCat.js` |
| B7 | Quota: 1 free lifetime / unlimited trial·Pro / abuse 30/day | A | Done | In proxy handler |
| B8 | Forward to CalSnap `analyzeMeal` + map §22.6.3 responses | A | Done | HTTP forward only |
| B8a | Confirm zero diffs under `C:\Workspaces\CalSnapAI` for Food Snap | A | Done | 2026-03-06 — no tracked source diffs; unrelated untracked store-screenshots only |
| B9 | Deploy proxy; set production URL | A | Done | `https://us-central1-shotday-ios.cloudfunctions.net/foodSnapAnalyze` |
| B10 | App Attest ↔ RC user binding | C | Deferred | Post-v1 |

### 28.3 Native / app config

| ID | Item | Phase | Status | Notes / date |
|---|---|---|---|---|
| N1 | `expo install expo-image-picker` + config plugin | A | Done | 2026-03-06 |
| N2 | `NSCameraUsageDescription` / photo library strings in `app.json` | A | Done | 2026-03-06 |
| N3 | `react-native-device-check` + DeviceCheck App ID capability | A | Done | Local Expo module `modules/shotday-device-check` (Swift); Apple DeviceCheck **Key** `2UDRM4Y45M` in Secret Manager; binary via N6 |
| N4 | `EXPO_PUBLIC_FOOD_SNAP_PROXY_URL` in EAS env | A | Done | Set in `eas.json` (dev/preview/production) |
| N5 | Bump marketing version → **`1.1.0`** (`app.json` + `package.json` + lock) | A | Done | 2026-03-06 |
| N6 | EAS production binary **1.1.0** with new native modules | A | Not started | Needs DeviceCheck + picker binary |
| N7 | Upgrade safety: no schema wipe; preserve Pro/trial + local DB (§15.2) | A | Done | storage test added; schemaVersion unchanged |

### 28.4 Client — data & domain

| ID | Item | Phase | Status | Notes / date |
|---|---|---|---|---|
| C1 | Extend `FoodEntry` + profile flags; storage migrate | A | Done | Additive defaults |
| C2 | `foodCalories.ts` aggregates (`caloriesForDay`, weekly avg) | A | Done | + tests |
| C3 | `foodSnapAnalyzeClient.ts` (proxy only, §22.6.2–3) | A | Done | TEMP_UNAVAILABLE if no URL |
| C4 | `deviceCheckToken.ts` + `getRcAppUserId.ts` | A | Done | Token null until native binary; RC via `getAppUserID` |
| C5 | `prepareSnapImage.ts` (compress, size guard) | A | Done | expo-image-manipulator + 8MB client budget |
| C6 | Food Snap state machine on Fuel (§23) | A | Done | Mutex + Open Settings + abuse/DeviceCheck UX + save guard (2026-03-06) |
| C7 | Unit tests: mapping, calories, tip gate, error mapper | A | Done | mapFoodSnapResult + client errors + export SNAP + tip/RC/calories/prepare/History |

### 28.5 Client — UI / navigation

| ID | Item | Phase | Status | Notes / date |
|---|---|---|---|---|
| U1 | Fuel header ⊕ + chooser (camera / library) | A | Done | Action sheet |
| U2 | `FoodSnapAIConsentModal` (Gemini disclosure) | A | Done | Plain language |
| U3 | Analyzing overlay + Review screen/modal (edit + save) | A | Done | Modal review |
| U4 | Quota sheet → Paywall / start trial | A | Done | Alert → Paywall |
| U5 | Fuel today strip (protein · kcal · fiber when logged) | A | Done | Header today line on Fuel |
| U6 | History SNAP rows + optional day kcal | A | Done | List + calendar day totals + SNAP chip |
| U7 | Nav: `Food` `openSnap` param; optional `FoodSnapReview` route | A | Done | `openSnap` wired Home → Fuel |
| U8 | Modal mutex vs FirstShotTrial / reminders | A | Done | `foodSnapFlowSession` gates Home sheets |
| U9 | Settings AI meal analysis toggle | A | Done | Binds `hasConsentedAiMealAnalysis` |
| U10 | Home §6b secondary link + one-time tip + fuel line | A | Done | Comfort priority + secondary CTA |
| U11 | User-entered calorie goal in Settings | B | Done | User-entered only — never auto target |
| U12 | Weekly wrap avg kcal line | B | Done | Logged-day avg only |
| U13 | Doctor report / export calorie columns | C | Done | Doctor PDF logged-day avg + optional goal |
| U14 | Portion scale / stronger review editing | C | Deferred | |

### 28.6 Trial 7-day + privacy / store (§12.1, §13.1–§13.2)

| ID | Item | Phase | Status | Notes / date |
|---|---|---|---|---|
| T1 | ASC introductory offer → **7 days** on monthly + yearly | A | Not started | Must set in App Store Connect |
| T2 | `APPLE_TRIAL_LABEL` / `FREE_TRIAL_LABEL` / iap fallbacks → 7-day | A | Done | |
| T3 | iOS UI: Paywall, Home, Settings, Welcome, FirstShotTrial | A | Done | + Nothing due today |
| T4 | Hosted HTML + FAQ (`docs/legal/index.html` `#faq`, etc.) → 7-day | A | Done | |
| T5 | `docs/store/*` listing/setup/iap docs → 7-day | A | Done | |
| T6 | Grep clean: no user-facing 14-day Pro trial (§13.2) | A | Done | App/legal/store clean; chart “14 days” windows OK; roadmap legacy notes → 7-day |
| T7 | Privacy policy HTML for Food Snap / Gemini / no photo retain | A | Done | `docs/legal/privacy.html` + terms 1.1.0 (host/deploy still required) |
| T8 | ASC description / What’s New / Privacy labels same submit | A | Not started | Follow §6c |
| T9 | Apply §6c copy: web/FAQ + retire “no calories” lines | A | Done | `docs/legal/index.html` hero/FAQ/privacy/Pro updated |

### 28.7 Verification

| ID | Item | Phase | Status | Notes / date |
|---|---|---|---|---|
| V1 | Manual TestFlight paths §27.3 | A | Not started | Incl. DeviceCheck reinstall |
| V2 | Confirm no photo blob stored client or server | A | In progress | Unit: SNAP save has no uri/base64; proxy/TF still confirm no server retain |
| V3 | Confirm free logging (shot/food/symptoms) unchanged | A | Not started | |
| V4 | Pre-release checklist §27.4 all checked | A | Not started | |
| V5 | Manual: 1.0.3 → 1.1.0 keeps trial/Pro + local data (§15.2) | A | Not started | Paid + trial + free histories |

### 28.8 Progress rollup

| Area | Done | Total ship-A* | Notes |
|---|---|---|---|
| Design meta (D*) | 3 | 3 | Tracker current |
| Backend (B1–B9) | 9 | 9 | Deployed on `shotday-ios` (B10 deferred) |
| Native (N*) | 6 | 7 | N6 EAS binary open |
| Client data (C*) | 7 | 7 | Phase A complete in repo |
| Client UI (U1–U10) | 10 | 10 | U11–U14 B/C |
| Trial/store (T*) | 8 | 9 | T1 ASC offer + T8 ASC listing still open |
| Verify (V*) | 0 | 5 | V2 partial (unit); TF + upgrade still open |
| **Ship Phase A** | **~43** | **~45** | Code done; ASC/EAS/TF remain |

\*Exclude Deferred rows from ship-A total.

---
