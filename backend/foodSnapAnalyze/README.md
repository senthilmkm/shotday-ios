# foodSnapAnalyze (Shotday proxy)

Shotday Option B proxy — **do not** modify `C:\Workspaces\CalSnapAI` or CalSnap’s `analyzeMeal`.

## Live deploy

| Item | Value |
|---|---|
| GCP project | **`shotday-ios`** |
| Region | `us-central1` |
| Runtime | Node.js 22 (gen2) |
| URL | `https://us-central1-shotday-ios.cloudfunctions.net/foodSnapAnalyze` |
| Firestore | `(default)` in `nam5` |

## What this does

1. Validate request (`image_base64`, `rc_app_user_id`, `request_id`, timestamp skew)
2. Verify Apple DeviceCheck (unless `FOOD_SNAP_DEV_BYPASS=1`)
3. Look up RevenueCat entitlement `pro` (secret API key)
4. Enforce quota: **1 free lifetime** (DeviceCheck bit0 + Firestore mirror) / **unlimited trial·Pro** / **abuse 30/day**
5. Free path **claims** DeviceCheck bit0 + Firestore mirror **before** upstream (reinstall / concurrent-safe; no refund on upstream failure)
6. Forward to CalSnap `analyzeMeal` with Shotday Bearer + `X-Is-Pro: true` (Shotday already gated)

## Secrets (Secret Manager on `shotday-ios`)

- `CALSNAP_BEARER_TOKEN`
- `CALSNAP_APP_SECRET`
- `REVENUECAT_SECRET_API_KEY`
- `DEVICECHECK_KEY_ID` / `DEVICECHECK_PRIVATE_KEY` / `DEVICECHECK_TEAM_ID`

Optional env on the function (not secrets):

- `DEVICECHECK_ENV=development` — Apple sandbox DeviceCheck host (TestFlight/dev)
- `FOOD_SNAP_DEV_BYPASS=1` — simulator only; **never** production
- `CALSNAP_ANALYZE_URL` — defaults to CalSnap production `analyzeMeal`
- `FOOD_SNAP_DAILY_ABUSE_LIMIT` — default `30`

## Redeploy

```bash
cd backend/foodSnapAnalyze
gcloud functions deploy foodSnapAnalyze \
  --gen2 --runtime=nodejs22 --region=us-central1 --project=shotday-ios \
  --source=. --entry-point=foodSnapAnalyze \
  --trigger-http --allow-unauthenticated \
  --memory=512Mi --timeout=60s --max-instances=10 \
  --set-secrets=CALSNAP_BEARER_TOKEN=CALSNAP_BEARER_TOKEN:latest,CALSNAP_APP_SECRET=CALSNAP_APP_SECRET:latest,REVENUECAT_SECRET_API_KEY=REVENUECAT_SECRET_API_KEY:latest,DEVICECHECK_KEY_ID=DEVICECHECK_KEY_ID:latest,DEVICECHECK_PRIVATE_KEY=DEVICECHECK_PRIVATE_KEY:latest,DEVICECHECK_TEAM_ID=DEVICECHECK_TEAM_ID:latest
```

## App env

```
EXPO_PUBLIC_FOOD_SNAP_PROXY_URL=https://us-central1-shotday-ios.cloudfunctions.net/foodSnapAnalyze
```

Set in `eas.json` for development / preview / production builds.

## Local lib tests

```bash
cd backend/foodSnapAnalyze
npm install
npm test
```
