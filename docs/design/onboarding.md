# Onboarding — Design Document (Shotday)

**Status:** Implemented in app for **1.1.0** (code complete; O8 manual TestFlight still open)  
**Goal:** Clean, consistent, simple, easy-to-navigate setup. **Not** one dense form.  
**Ships with:** **1.1.0** alongside Food Snap.  
**Related:** Food Snap stays **out** of onboarding (`food-snap.md` §6c) — shot-first.

---

## 1. Principles

| Principle | Meaning |
|---|---|
| **One job per screen** | One question, one primary CTA |
| **Short path** | Aim ≤ ~45–60s; progress dots so length feels clear |
| **Required vs optional** | Only **shot day** (and drug) hard-required; dose + weight **always offer Skip** (§1.3) |
| **End Paywall with Skip** | After SetupComplete → **Paywall** with clear Skip / Not now — **§1.4** |
| **Never stuck** | Every non-root screen has an escape — **§1.1** circle back (CalSnap-style) |
| **Back is safe** | Circle back + iOS swipe-back; draft answers kept in flow state |
| **No Pro hard-sell** | Trial mentioned lightly on Welcome only; Pro after first shot (existing FirstShotTrial) |
| **No Food Snap / camera** | Discover Snap later on Home/Fuel |
| **Privacy line** | On-device logging; no account |
| **Paywall never traps** | Always dismissible — **§1.2** (same circle control) |

### 1.1 Circle back button (locked — CalSnap parity)

**At any point** in onboarding (except the Welcome root), the user must see a **circular back control** with a **left chevron/arrow** — same pattern as CalSnap’s paywall `backCircle` + `ChevronLeft`.

| Spec | Value |
|---|---|
| Shape | Circle ~36×36, light surface fill, subtle border optional |
| Icon | `ChevronLeft` (lucide), ~22pt, high-contrast text color |
| Position | Top-leading (left), below safe area (~8pt under inset) |
| Hit target | ≥44pt effective (`hitSlop` OK) |
| a11y | `accessibilityLabel="Back"` / role button |
| Action | `navigation.goBack()` (or step −1); **never** a no-op |
| Swipe | Keep stack `gestureEnabled: true` where applicable |

**Per screen**

| Screen | Circle back? | Goes to |
|---|---|---|
| Welcome | **No** (flow root) — primary CTA only | — |
| Medication | **Yes** | Welcome |
| Dose | **Yes** | Medication |
| Shot day | **Yes** | Dose |
| Weight | **Yes** | Shot day |
| Reminders | **Yes** | Weight |
| SetupComplete | **Yes** | Reminders (do **not** set `onboardingComplete` until primary CTA) |

**Forbidden:** Steps with only a forward CTA and no back; disabling Android/iOS back without a visible control; trapping on SetupComplete without back.

**Shared component (implement):** e.g. `src/components/CircleBackButton.tsx` — reuse on onboarding **and** Paywall (§1.2).

### 1.2 Paywall & trial sheets — never stuck (locked)

Users must **always** be able to leave Paywall / trial upsell and keep free logging.

| Surface | Escape required |
|---|---|
| **Paywall** (`PaywallScreen`) | **Circle back** (CalSnap-style) top-leading → `navigation.goBack()` **and/or** clear “Not now — keep logging for free” |
| Modal presentation | `gestureEnabled: true` (swipe down to dismiss) — keep |
| Hardware / system back | Must dismiss Paywall (already `goBack`) |
| Purchase in flight | Disable double-submit; still allow dismiss **or** show cancel; never freeze with no exit |
| Restore failure / IAP unavailable | Error copy + dismiss still works |
| **FirstShotTrialSheet** | Explicit **Not now** / dismiss; must not block Home forever |
| **Food Snap quota → Paywall** | Same Paywall rules; Fuel remains usable after dismiss |

**Do not:** Full-screen Paywall with no close/back; require purchase to leave; hide dismiss during loading without a cancel path.

**Copy reminder:** Dismiss path reinforces free logging — never “you must subscribe to continue” for core shot/food/symptoms.

### 1.3 Skip during onboarding (locked — keep)

Optional steps **must** show a visible **Skip for now** (secondary text button), not only Continue.

| Step | Skip? | Effect |
|---|---|---|
| Welcome | n/a | — |
| Medication | **No** | Drug required (OTHER needs name) |
| **Dose** | **Yes — Skip for now** | `currentDoseMg = 0`, no doseHistory row; user can set later |
| Shot day | **No** | Required for weekly rhythm |
| **Weight** | **Yes — Skip for now** | `weight = 0`; protein target later in Settings |
| Reminders | Toggle off is the soft skip | Continue with `notificationsEnabled: false` — no separate Skip needed |
| SetupComplete | n/a | Primary CTA only (+ circle back) |

Skip must be as easy as Continue (not buried). Skipping never blocks reaching Home.

### 1.4 End of onboarding — **Paywall with Skip** (locked)

Show Paywall **once** at the end of onboarding, **always skippable**. Never block free logging.

```
… → Reminders → SetupComplete → [Paywall] → Home
                              ↘ Skip / Not now / circle back ↗
```

| Rule | Detail |
|---|---|
| When | After SetupComplete primary CTA (before or as gate into Main app) |
| Required to continue? | **No** — Skip is first-class |
| Escapes (all required) | **Circle back** (§1.1) · **“Not now — keep logging for free”** / **Skip** · swipe dismiss if modal |
| Purchase | Optional; success → Home as Pro |
| Skip / dismiss | → Home with full free logging; `onboardingComplete: true` |
| Tone | Soft upsell (7-day trial), not “subscribe to continue” |
| Core logging | Shot / food / symptoms never gated by this screen |
| Trial price reassurance | **§1.4a** — visible “Nothing due today…” when intro applies |

**SetupComplete CTA copy:** prefer `Continue` or `See what’s in Pro` → Paywall — **not** “Subscribe to start”. Alternate: `Continue` always opens Paywall; Skip lives **on** Paywall.

**Flags**

| Flag | When |
|---|---|
| `onboardingComplete` | Set when user **leaves** end Paywall (purchase **or** skip) into Home — or set on SetupComplete Continue and present Paywall as first modal; either OK if Home is reachable via Skip |
| `hasSeenOnboardingPaywall` | Set `true` when end Paywall is shown/dismissed — **suppress duplicate** FirstShotTrial soft sheet for the same session/era so users aren’t nagged twice |

**FirstShotTrial interaction:** If user already skipped/saw onboarding Paywall (`hasSeenOnboardingPaywall`), **do not** immediately show FirstShotTrial after first shot (or delay heavily). Prefer one Pro ask in early life.

**Forbidden:** Paywall with no Skip; back that returns to a dead end; requiring trial to finish onboarding.

### 1.4a Paywall trial reassurance copy (locked)

When the selected plan has an Apple introductory free trial, Paywall must show a **visible reassurance line** (not only buried in legal fine print):

> **Nothing due today. Cancel anytime in Apple ID settings.**

| Rule | Detail |
|---|---|
| Exact line (default) | `Nothing due today. Cancel anytime in Apple ID settings.` |
| When shown | Intro trial available on selected product (`introLabel` / StoreKit intro) |
| When hidden | Already Pro, or no intro eligibility (show normal price terms only) |
| Placement | Near primary CTA — above or immediately below **Start 7-day trial — $0.00 today** (or equivalent) |
| Also keep | Existing Apple disclosure block + “then $X/period” terms |
| CTA alignment | Prefer button like `Start 7-day free trial — $0.00 today` so it matches the reassurance |
| Trial length | Must say **7-day** everywhere (not 14) — §13.1 / §13.2 in `food-snap.md` |
| Applies to | End-of-onboarding Paywall **and** any later Paywall entry (Settings, Home, Food Snap quota) |

**Do not** imply $0 forever — the “then $X” line remains required for Guideline 3.1.2.

### 1.5 After Skip → Home: do they know what to do? (locked)

**Yes — guided by Home, not left blank.** Skipping Paywall must land on Home with an obvious next action.

| Guidance | What new users see |
|---|---|
| **Primary — Home next-step card** | Existing `buildHomeNextStep`: when `injections.length === 0` → badge **START HERE**, headline **Log your first shot**, CTA **Log shot ›** → body map / shot log |
| **Bottom tabs** | Home · Shot · Fuel · Symptoms · Settings — always visible for exploration |
| **Paywall Skip copy** | Must set expectation: e.g. **“Not now — log my first shot free”** (not a vague dismiss) |
| **SetupComplete subcopy** | Remind: after Pro screen (skippable), first job is logging a shot on Home |

**Sequence for a skipper**

```
Skip Paywall → Home
  → next-step “Log your first shot” (START HERE)
  → after first shot → fuel / symptoms next-steps advance automatically
  → Food Snap discovery later (§6b) — not day-zero required
```

**Design rules**

1. Do **not** clear or hide the START HERE next-step for brand-new profiles.  
2. Do **not** stack FirstShotTrial on top of START HERE in the same beat if they just skipped onboarding Paywall (`hasSeenOnboardingPaywall`) — let them log the shot first.  
3. Optional comfort tip only **after** first shot or lower priority than START HERE (existing mutex — next-step wins).  
4. If next-step card were ever A/B removed, onboarding Skip would be unsafe — treat next-step as **required** chrome for day-zero users.

**Answer to “are we giving any user navigation?”**  
Yes: **one clear next-step card + tab bar**. That is the navigation system for new users — keep it, and make Paywall Skip CTA language point at the first shot.

---

## 2. Current vs target

| Today | Target |
|---|---|
| Welcome → **one long QuickSetup scroll** → SetupComplete | Welcome → **4–5 short steps** → SetupComplete |
| Medication + dose + weight + shot day + reminders on one page | Split across screens |
| Easy to miss fields / feel like a form | Chip/tap-first; minimal typing |

---

## 3. Flow (locked)

```
Welcome
  → Medication          (drug [+ custom name])
  → Dose                (optional rungs / skip)
  → Shot day            (required)
  → Weight              (optional — Skip available)
  → Reminders           (toggle + Continue; request OS permission if on)
  → SetupComplete       (Continue → Paywall)
  → Paywall             (Subscribe optional · Skip / Not now / circle back → Home)
       → Main app (onboardingComplete = true)
```

**Progress UI:** top dots or `Step X of 5` on setup steps (not on Welcome / Complete).

### Screen-by-screen

#### 3.1 Welcome
- **Circle back:** none (root)  
- **Job:** Brand + one promise + start  
- **Hero:** “Your weekly GLP-1 companion” (keep)  
- **Body (one sentence):** Log shots, symptoms, and protein on this iPhone — private by design.  
- **Bullets:** Max **2** (e.g. shot rhythm + protein). Drop the 4-icon wall or collapse behind “What’s included”.  
- **Privacy row:** On-device · Logging free · No accounts  
- **CTA:** `Get started`  
- **Foot:** Optional Pro later · **7-day** Apple trial when you subscribe (not 14)  
- **Disclaimer:** Keep short not-medical-advice  

#### 3.2 Medication
- **Circle back:** → Welcome  
- **Job:** Which drug?  
- **UI:** Large chips — Ozempic / Wegovy / Mounjaro / Zepbound / Something else  
- **If OTHER:** single text field for name  
- **CTA:** `Continue` (enabled when drug selected; OTHER needs non-empty name)  
- **Back:** Welcome  

#### 3.3 Dose
- **Circle back:** → Medication  
- **Job:** Current dose if known  
- **UI:** Ladder chips when available; custom mg for OTHER / no ladder  
- **Optional:** `Skip for now` secondary  
- **If dose chosen:** compact “Since when?” (default today) — same doseHistory semantics as today  
- **CTA:** `Continue`  
- **Back:** Medication (preserve selection)  

#### 3.4 Shot day
- **Circle back:** → Dose  
- **Job:** Weekly shot day — **required** (no silent Sunday default)  
- **UI:** Mon–Sun chips; none pre-selected for new users  
- **CTA:** `Continue` enabled only when a day is selected  
- **Back:** Dose  

#### 3.5 Weight
- **Circle back:** → Shot day  
- **Job:** Protein target preview  
- **UI:** Unit toggle lb/kg + numeric field; live `~ X g protein/day` when valid  
- **Secondary:** `Skip for now` (weight stays 0; user can set later in Settings)  
- **CTA:** `Continue` (if valid weight) or rely on Skip  
- **Back:** Shot day  

#### 3.6 Reminders
- **Circle back:** → Weight  
- **Job:** Local notifications preference  
- **UI:** Single clear toggle “Remind me on shot day” (default **on**) + one line of explanation  
- **CTA:** `Continue` — if on, request OS permission here (same as today)  
- **Back:** Weight  

#### 3.7 SetupComplete
- **Circle back:** → Reminders (completion flag still unset)  
- **Job:** Celebrate setup; point to next beat  
- **CTA:** `Continue` → **Paywall** (§1.4) — do **not** go straight to Home  
- **Subcopy:** Optional one line: “Next you can try Pro — or skip and start logging free.”  
- **No Food Snap** on this screen  

#### 3.8 End Paywall (onboarding)
- **Circle back / Skip / Not now:** → Home + `onboardingComplete: true` + `hasSeenOnboardingPaywall: true`  
- **Subscribe / Start 7-day trial:** existing purchase flow → Home as Pro + same flags  
- **Must not** trap; free logging promised on dismiss CTA  
- Reuse `PaywallScreen` (or thin wrapper) with onboarding entry context if needed for analytics  

---

## 4. Navigation & state

| Topic | Choice |
|---|---|
| Navigator | Keep `OnboardingNavigator`; replace `QuickSetup` with step screens **or** one `SetupPager` with internal steps |
| Preferred impl | **Stack screens** (`OnboardingMedication`, `OnboardingDose`, …) for clear back + analytics  
| Persist when | Write profile fields **incrementally per step** *or* hold draft until Reminders Continue then one write before SetupComplete — prefer **one write before SetupComplete** (fewer partial DBs) matching today’s “save then Complete” timing, collecting draft in React context / parent  
| `onboardingComplete` | Still only on SetupComplete CTA |
| Re-entry | If user kills app mid-flow, restart Welcome or resume last step — v1: restart Welcome is OK if draft not persisted |

### Draft shape (memory)

```ts
type OnboardingDraft = {
  drug: DrugFamily;
  customDrugName?: string;
  currentDoseMg: number;
  currentDoseLabel: string;
  doseStartedAt: Date | null;
  shotDay: DayOfWeek | null;
  weight: number;
  weightUnit: WeightUnit;
  notificationsEnabled: boolean;
};
```

Flush to `updateDb` (profile + doseHistory + weightEntries) on navigation to SetupComplete — same data rules as current `QuickSetupScreen.onSubmit`.

---

## 5. Visual / UX consistency

- Same theme tokens as app (`theme.ts`)  
- One primary button bottom-pinned; secondary text button for Skip  
- Large chips for choices (reuse `Chip`)  
- No nested cards / no long scroll walls  
- Dynamic Type: step title + short subtitle; avoid clipping CTA  
- VoiceOver: step title as header; chips labeled  

---

## 6. Copy (locked tone)

| Screen | Title | Subtitle example |
|---|---|---|
| Medication | What’s your medication? | You can change this later in Settings. |
| Dose | Current dose? | Optional — skip if you’re not sure. |
| Shot day | Which day do you inject? | We’ll use this for your weekly rhythm. |
| Weight | Your weight | Used for a protein target. Skip if you prefer. |
| Reminders | Shot-day reminders? | Optional. Stays on this iPhone. |
| Complete | You’re all set | Next: log your first shot on Home. |

---

## 7. Out of scope (onboarding)

- Food Snap / AI consent / camera  
- Forced trial **without** Skip at end of onboarding (§1.4 allows Paywall **with** Skip only)  
- Account / Sign in with Apple  
- Full dose ladder education  
- Calorie goals  

---

## 8. Implementation tracker

| ID | Item | Status | Notes |
|---|---|---|---|
| O1 | Design approved (this doc) | Done | 2026-03-06 |
| O2 | Replace QuickSetup with stepped screens / draft | Done | 2026-03-06 |
| O3 | Simplify Welcome (≤2 bullets, 7-day trial copy) | Done | |
| O4 | SetupComplete → Continue to Paywall; circle back to Reminders | Done | |
| O5 | `CircleBackButton` (CalSnap-style) on all setup steps | Done | + Paywall |
| O6 | End Paywall: Skip + circle back + Not now → Home (§1.2 / §1.4) | Done | |
| O6b | Paywall reassurance: “Nothing due today. Cancel anytime…” (§1.4a) | Done | |
| O7 | Tests: skip dose/weight; flush draft preserves data | Done | flushOnboardingDraft.test |
| O8 | Manual: every step has back; end Paywall dismissible; draft preserved | Not started | TestFlight |
| O9 | `hasSeenOnboardingPaywall` suppresses duplicate FirstShotTrial nag | Done | + unit test |
| O10 | Paywall Skip CTA copy → “log my first shot free”; verify Home next-step | Done | |

---

## 9. Relationship to Food Snap / 1.1.0

- Onboarding redesign is **orthogonal** to Food Snap proxy work.  
- **Do not** put Snap marketing in these steps.  
- Welcome foot copy must use **7-day** trial (§13.1 / §13.2 in `food-snap.md`).  
- End onboarding Paywall may mention unlimited Food Snap as a Pro benefit (estimate language §6c) — optional one line, not the only CTA.  
- Upgrade safety (§15.2): existing users with `onboardingComplete: true` never see this flow again.

---

## 10. Document history

| Date | Change |
|---|---|
| 2026-03-06 | Initial stepped onboarding design (replace dense QuickSetup) |
| 2026-03-06 | §1.1–§1.2 never-stuck: CalSnap-style circle back; Paywall always dismissible |
| 2026-03-06 | §1.3 keep Skip on dose/weight; §1.4 revised → Paywall at end **with** Skip |
| 2026-03-06 | §1.5 post-Skip Home guidance: START HERE next-step + Skip CTA copy |
| 2026-03-06 | §1.4a Paywall reassurance: “Nothing due today. Cancel anytime in Apple ID settings.” |
