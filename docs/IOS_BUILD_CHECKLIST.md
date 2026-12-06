# iOS production build checklist

Use this before every `eas build --platform ios --profile production`. The build uploads the latest **git commit**. Uncommitted app edits are not included. Store screenshots are not part of the binary.

Run the commands from `C:\Workspaces\Shotday` in PowerShell. Separate commands with `;`, not `&&`.

Do **not** run `eas update` to put a **1.1.0** bundle (Food Snap / DeviceCheck / image picker) on a **1.0.3** install. `runtimeVersion` policy is `appVersion`. An EAS Update reaches installs of that same marketing version only. A new marketing version — and any new native modules — needs a new App Store / TestFlight binary.

**1.1.0 note:** First Food Snap ship requires this production EAS binary (picker + `shotday-device-check`). Proxy and ASC copy can be ready first; the IPA must still ship.

## 1. Version

These must show the same marketing version, for example `1.1.0`:

- `app.json` → `expo.version`
- `package.json` → `version`
- `package-lock.json` → the root `version` and `packages[""].version`
- `src/screens/Settings/SettingsScreen.tsx` → footer fallback `'1.1.0'` (only used when native version is missing)

`eas.json` has no marketing version. Leave it that way.

The iOS build number is **remote**. Do **not** set `ios.buildNumber` in `app.json`. EAS production uses the remote build number and increments it (`cli.appVersionSource: remote`, `build.production.ios.autoIncrement: true`). A failed request can still consume a number. The next build must only be higher than the last build uploaded to App Store Connect. Apple does not require the numbers to be consecutive.

Read the current remote number before building:

```powershell
npx eas-cli build:version:get --platform ios --non-interactive
```

Settings shows the **shipped** numbers from the IPA, not a hardcoded project build:

- Version → `Constants.nativeApplicationVersion` (then `expoConfig.version`, then `'1.1.0'`)
- Build → `Constants.nativeBuildVersion` (then `expoConfig.ios.buildNumber`, then `—`)

On a phone that installed this build, Settings → About should read something like `Version 1.1.0 · Build #<remote number>`.

## 2. Saved data on an update

An App Store / TestFlight update must keep local data for an active Apple trial and a paid Pro plan. Before building, confirm all of these are still true:

- The AsyncStorage key is still `@shotday/db/v1` in `src/storage/storage.ts`
- `CURRENT_SCHEMA_VERSION` is still `1` in `src/types/domain.ts` (or a real migrator preserves all collections + `proUntil` if you bump it)
- The bundle id is still `com.senthil.shotday`
- `migrate()` spreads `EMPTY_DB` defaults under the persisted profile — additive Food Snap fields only; it must **not** clear injections, foods, symptoms, `proUntil`, or wipe on a known schema version
- Entitlement remains Apple / RevenueCat via `profile.proUntil` — do not clear Pro on launch when RC is briefly empty
- Food Snap free quota is server + DeviceCheck — not a reason to reset the local journal

Do **not** rename the storage key, bump schema without a preserving migrator, or call `clearDb` on upgrade.

See also `docs/design/food-snap.md` §15.2.

## 3. Config that stays as-is

- `eas.json` → `cli.appVersionSource` is `remote`
- `eas.json` → `build.production.ios.autoIncrement` is `true`
- `eas.json` → `build.production.channel` is `production`
- `eas.json` → `build.production.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL` is `https://us-central1-shotday-ios.cloudfunctions.net/foodSnapAnalyze`
- `eas.json` → `build.production.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY` is set (public `appl_` key only — never the RC secret)
- `eas.json` → `submit.production.ios.appleId` is `senthil930@gmail.com`
- `eas.json` → `submit.production.ios.ascAppId` is `6775780888`
- `eas.json` → `submit.production.ios.appleTeamId` is `2KJK6895B3`
- `app.json` → `ios.bundleIdentifier` is `com.senthil.shotday`
- `app.json` → `runtimeVersion.policy` is `appVersion`
- `app.json` → camera / photo library usage strings present (`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`)
- `app.json` plugins include `expo-dev-client`, `expo-font`, `expo-notifications`, `@react-native-community/datetimepicker`, `expo-image-picker`
- Local native module `shotday-device-check` (`file:./modules/shotday-device-check`) is in `package.json` and autolinks for DeviceCheck tokens
- No `ios.buildNumber` in `app.json`

Do not start an Android production ship from this checklist unless you intentionally mean to.

**Never** put CalSnap Bearer / `APP_SECRET`, RevenueCat **secret** API key, or DeviceCheck `.p8` in EAS public env or the IPA. Those stay in GCP Secret Manager on `shotday-ios` for the proxy only.

## 4. Food Snap / native modules (1.1.0+)

Before the first 1.1.0 binary, confirm:

- [ ] `expo-image-picker` + config plugin (camera / library)
- [ ] `expo-image-manipulator` present (compress before upload)
- [ ] `modules/shotday-device-check` Swift module + podspec present
- [ ] Proxy live: `foodSnapAnalyze` on project `shotday-ios`
- [ ] Apple DeviceCheck key material already in Secret Manager (client only generates tokens; server verifies)
- [ ] Hosted privacy / terms / landing match Food Snap + **7-day** trial + prices (**$9.99** / **$34.99**, Save **71%**): `https://www.spinwheelgo.com/shotday/`

Do **not** modify anything under `C:\Workspaces\CalSnapAI` or redeploy CalSnap `analyzeMeal` for Shotday Food Snap.

## 5. Tooling

```powershell
eas --version
```

If it says a newer `eas-cli` is available, upgrade before building:

```powershell
npm install -g eas-cli
```

## 6. Local checks

```powershell
npx tsc --noEmit
npm test
npx expo config --type public --json
npx expo export --platform ios --output-dir .expo-export-check
Remove-Item -Recurse -Force .expo-export-check
git status --short
```

Pass looks like this:

- `tsc` exits with no errors
- `npm test` / Jest reports all suites passed (`fail 0`)
- Expo config `version` matches the marketing version (e.g. `1.1.0`), and `ios.bundleIdentifier` is `com.senthil.shotday`
- The resolved config has no shipping `ios.buildNumber` you rely on (remote wins)
- The iOS export finishes. Metro color warnings can be ignored
- `git status` shows no uncommitted app changes that you still want in this build — **commit first** if needed

Delete `.expo-export-check` even when the export fails, then fix the error and export again.

Optional proxy tests (if you touched backend):

```powershell
Set-Location backend\foodSnapAnalyze; npm test; Set-Location ..\..
```

## 7. App Store Connect (same train as the binary)

Same submit as the camera-capable IPA (see `docs/design/food-snap.md` §12.1 / §13):

- [ ] Introductory offer **7 days** on monthly + yearly
- [ ] Prices: monthly **$9.99**, yearly **$34.99**; yearly localization **Save 71% vs. monthly**
- [ ] Description / What’s New / promo / review notes for **1.1.0** Food Snap (paste from `docs/store/app-store-listing.md`)
- [ ] Privacy Nutrition Labels cover camera / photos as needed for Food Snap
- [ ] Privacy URL: `https://www.spinwheelgo.com/shotday/privacy.html`

## 8. Build and submit

```powershell
eas build --platform ios --profile production --auto-submit
```

During the run, confirm:

- Environment `production` loads
- Env includes `EXPO_PUBLIC_FOOD_SNAP_PROXY_URL` and `EXPO_PUBLIC_REVENUECAT_IOS_KEY`
- The remote build number increments from the previous EAS value
- Bundle identifier is `com.senthil.shotday`
- Credentials are ready
- The project compresses, uploads, and receives a build URL

After the build finishes, confirm that build is attached to version `1.1.0` in App Store Connect. `--auto-submit` uploads the build. It does **not** send the version to App Review by itself.

On a phone that installed this build, Settings → About reads `Version 1.1.0 · Build #<the remote number>`.

## 9. TestFlight smoke (before App Review)

- [ ] Fresh install: onboarding → Home → Fuel ⊕ → AI consent → camera or library → review → save (no photo left in journal)
- [ ] Free Snap quota / Pro path behaves; Discard warns free users after estimate
- [ ] Core logging (Shot / Fuel / Symptoms) works without Pro
- [ ] Restore purchases / Sandbox trial if testing IAP
- [ ] **Upgrade:** install **1.0.3** with data + trial or Pro → update to **1.1.0** → journal + Pro/trial still present (no wipe)
- [ ] Safe areas: titles not under Dynamic Island; tab bar / Log injection / sheets clear the home indicator

## 10. When the command fails

**503 Service Unavailable, after "Uploaded to EAS".** Expo accepted the archive and then failed to create the build. The app config is not the cause. Check https://status.expo.dev, upgrade `eas-cli` if it is behind, and run the same command again. Expect the remote build number to have moved ahead by one.

**Failure before upload.** Read the error. Usual causes are a version mismatch, a TypeScript or test error, an Apple login problem, or a credentials problem. Fix that and repeat from step 6. Do not bump the marketing version just to retry.

**Build number already used.** Leave the project without a local `ios.buildNumber`. EAS will pick the next remote number.

**DeviceCheck / picker missing in binary.** Confirm `shotday-device-check` is linked and `expo-image-picker` is in plugins; rebuild production — do not try to OTA native modules onto 1.0.3.
