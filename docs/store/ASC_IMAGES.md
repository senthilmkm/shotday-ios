# App Store Connect images (1.1.0)

## iPhone screenshots — `1242 × 2688`

**Use these:** `docs/store/1242x2688/` — HTML mockups built from current screen copy, theme tokens, and layouts (`theme.ts`, Home / Shot / Fuel / Food Snap / Symptoms / Levels / Refill / History / Paywall / Settings).

Upload in this order (App Store → Screenshots → 6.5" / compatible slot):

| # | File | Story |
|---|---|---|
| 1 | `1242x2688/screenshot-01-home-1242x2688.png` | Home — shot week made clear |
| 2 | `1242x2688/screenshot-02-sites-1242x2688.png` | Shot — rotate injection sites |
| 3 | `1242x2688/screenshot-03-fuel-1242x2688.png` | Fuel — protein first + optional calorie/fiber guides + 7-day bars |
| 4 | `1242x2688/screenshot-04-food-snap-1242x2688.png` | Food Snap — estimate · edit · save |
| 5 | `1242x2688/screenshot-05-symptoms-1242x2688.png` | Symptoms — quick check-in |
| 6 | `1242x2688/screenshot-06-levels-1242x2688.png` | Pro — medication level curve |
| 7 | `1242x2688/screenshot-07-refill-1242x2688.png` | Refill countdown |
| 8 | `1242x2688/screenshot-08-history-1242x2688.png` | History Charts — calorie + fiber + protein trends |
| 9 | `1242x2688/screenshot-09-paywall-1242x2688.png` | Pro — PDF, calorie & fiber trends, Food Snap, 7-day trial |
| 10 | `1242x2688/screenshot-10-privacy-1242x2688.png` | Settings — calorie + fiber goals + private by design |
| 11 | `1242x2688/screenshot-11-weekly-progress-1242x2688.png` | Weekly progress — score, weight milestone, 8-week rhythm |

Regenerate after UI copy changes:

```bash
cd docs/store/1242x2688
node render.mjs
```

## Marketing / feature graphics

Still in `docs/store/` (illustrative banners, not in-app UI):

| Use | File | Size |
|---|---|---|
| Header / promotional banner | `marketing-header-3840x1646.png` | **3840 × 1646** |
| Search results graphic | `marketing-search-results-3840x2560.png` | **3840 × 2560** |

## Notes

- Brand teal `#0E9F8E`. Screenshot set mirrors live light-mode UI structure and strings from `src/screens/**` (Home today’s guides, Fuel optional calorie/fiber guides, Food Snap Review overlay, History Charts, Paywall bullets, Settings calorie + fiber goals); they are **code-faithful HTML captures**, not Simulator/TestFlight device photos.
- Prices / trial on paywall: **$9.99/mo**, **$34.99/yr**, **Save 71%**, **7-day** trial.
- Older `docs/store/screenshot-*-1242x2688.png` files are superseded marketing art — prefer `1242x2688/`.
