import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { CompositeNavigationProp, RouteProp } from '@react-navigation/native';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useBottomSafePad } from '../../hooks/useBottomSafePad';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FoodSnapAIConsentModal } from '../../components/FoodSnapAIConsentModal';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { DateTimePickerSheet } from '../../components/DateTimePickerSheet';
import { padKeyboardProps, textKeyboardProps } from '../../components/KeyboardDoneBar';
import { NOT_MEDICAL_ADVICE_SHORT } from '../../copy/disclaimers';
import {
  PRIVACY_URL,
  SUBSCRIPTION_DISCLOSURE_SHORT,
  TERMS_URL,
} from '../../copy/subscription';
import { isOffLadder } from '../../domain/dose';
import { refillStatus } from '../../domain/refill';
import { computeEntitlement } from '../../domain/entitlement';
import { buildCsv, buildJson } from '../../domain/export';
import { buildDataExportHtml, dataExportBaseName } from '../../domain/exportPdf';
import { parseDailyCalorieGoal } from '../../domain/foodCalories';
import { parseDailyFiberGoal } from '../../domain/foodFiber';
import { shareHtmlAsPdf } from '../../utils/sharePdf';
import { shareTextFile } from '../../utils/shareTextFile';
import { proteinTargetGrams } from '../../domain/protein';
import { isInQuietHours } from '../../notifications/schedule';
import { restorePurchases } from '../../iap/iap';
import { useSubscriptionPricing } from '../../iap/useSubscriptionPricing';
import {
  cancelAllShotdayNotifications,
  ensureNotificationPermission,
  permissionClearlyDenied,
  permissionAllows,
} from '../../notifications/scheduler';
import { deferPresentation } from '../../utils/deferPresentation';
import { openExternalUrl, openSystemSettings } from '../../utils/openExternalUrl';
import { parseLocaleNumber } from '../../utils/parseLocaleNumber';
import { useProAccess } from '../../hooks/useProAccess';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { useTheme } from '../../theme/ThemeProvider';
import type {
  DayOfWeek,
  DrugFamily,
  ThemePreference,
  WeightUnit,
} from '../../types/domain';
import type { AppStackParamList } from '../../navigation/AppNavigator';
import type { MainTabsParamList } from '../../navigation/MainTabs';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabsParamList, 'Settings'>,
  NativeStackNavigationProp<AppStackParamList>
>;

type SettingsRoute = RouteProp<MainTabsParamList, 'Settings'>;

const DAYS: { value: DayOfWeek; label: string }[] = [
  { value: 'MONDAY', label: 'Mon' },
  { value: 'TUESDAY', label: 'Tue' },
  { value: 'WEDNESDAY', label: 'Wed' },
  { value: 'THURSDAY', label: 'Thu' },
  { value: 'FRIDAY', label: 'Fri' },
  { value: 'SATURDAY', label: 'Sat' },
  { value: 'SUNDAY', label: 'Sun' },
];

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'AUTO', label: 'Auto' },
  { value: 'LIGHT', label: 'Light' },
  { value: 'DARK', label: 'Dark' },
];

const DRUG_OPTIONS: { value: DrugFamily; label: string }[] = [
  { value: 'OZEMPIC', label: 'Ozempic' },
  { value: 'WEGOVY', label: 'Wegovy' },
  { value: 'MOUNJARO', label: 'Mounjaro' },
  { value: 'ZEPBOUND', label: 'Zepbound' },
  { value: 'OTHER', label: 'Something else' },
];

type HourField =
  | 'shotReminderHour'
  | 'sideEffectPromptHour'
  | 'refillReminderHour'
  | 'quietHoursStart'
  | 'quietHoursEnd';

function resolveAppVersion(): string {
  return (
    Application.nativeApplicationVersion ??
    Constants.nativeApplicationVersion ??
    Constants.expoConfig?.version ??
    '1.1.1'
  );
}

/** iOS CFBundleVersion / Android versionCode — EAS remote build # is not in app.json. */
function resolveAppBuild(): string {
  const fromNative =
    Application.nativeBuildVersion ??
    Constants.nativeBuildVersion ??
    null;
  if (fromNative && String(fromNative).trim().length > 0) {
    return String(fromNative);
  }
  const iosBuild = (
    Constants.expoConfig as { ios?: { buildNumber?: string } } | null
  )?.ios?.buildNumber;
  if (iosBuild && String(iosBuild).trim().length > 0) {
    return String(iosBuild);
  }
  const androidCode = (
    Constants.expoConfig as { android?: { versionCode?: number } } | null
  )?.android?.versionCode;
  if (androidCode != null) return String(androidCode);
  // Expo Go / missing native build metadata — avoid a bare dash that looks broken.
  return 'dev';
}

export function SettingsScreen(): React.ReactElement {
  const theme = useTheme();
  const navigation = useNavigation<Nav>();
  const route = useRoute<SettingsRoute>();
  const tabBarHeight = useBottomTabBarHeight();
  const sheetBottomPad = useBottomSafePad(20);
  const { db, updateDb, resetDb } = useShotdayDb();
  const { openPaywall } = useProAccess();
  const { priceSummary, trialLabel } = useSubscriptionPricing();
  const profile = db.profile;
  const appVersionLabel = resolveAppVersion();
  const appBuildLabel = resolveAppBuild();

  const ent = computeEntitlement(profile, new Date());
  const refill = useMemo(() => refillStatus(db.refill, db.injections, new Date()), [db.refill, db.injections]);

  const proteinTarget = (() => {
    if (profile.weight <= 0) return 0;
    try {
      return proteinTargetGrams(profile.weight, profile.weightUnit);
    } catch {
      return 0;
    }
  })();

  const [editingHour, setEditingHour] = useState<HourField | null>(null);
  const [scheduleExpanded, setScheduleExpanded] = useState(false);
  const [aiConsentOpen, setAiConsentOpen] = useState(false);
  const [restoringPurchases, setRestoringPurchases] = useState(false);
  const [drugSheetOpen, setDrugSheetOpen] = useState(false);
  const [draftDrug, setDraftDrug] = useState<DrugFamily>(profile.drug);
  const [draftCustomDrug, setDraftCustomDrug] = useState<string>(profile.customDrugName ?? '');
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [draftWeight, setDraftWeight] = useState<string>(String(profile.weight ?? ''));
  const [draftUnit, setDraftUnit] = useState<WeightUnit>(profile.weightUnit);
  const [calorieGoalSheetOpen, setCalorieGoalSheetOpen] = useState(false);
  const [draftCalorieGoal, setDraftCalorieGoal] = useState(
    profile.dailyCalorieGoalKcal != null && profile.dailyCalorieGoalKcal > 0
      ? String(profile.dailyCalorieGoalKcal)
      : '',
  );
  const [calorieGoalError, setCalorieGoalError] = useState<string | null>(null);
  const [fiberGoalSheetOpen, setFiberGoalSheetOpen] = useState(false);
  const [draftFiberGoal, setDraftFiberGoal] = useState(
    profile.dailyFiberGoalG != null && profile.dailyFiberGoalG > 0
      ? String(profile.dailyFiberGoalG)
      : '',
  );
  const [fiberGoalError, setFiberGoalError] = useState<string | null>(null);
  const [weightSheetError, setWeightSheetError] = useState<string | null>(null);
  const [drugSheetError, setDrugSheetError] = useState<string | null>(null);

  // Deep links from Home / Fuel / Weekly Progress — defer sheet open until
  // the tab transition finishes (same iOS race as Fuel openSnap).
  // Clear params inside the deferred callback — clearing first re-runs the
  // effect and cancels the sheet open (dead "set goal" taps).
  useEffect(() => {
    if (!route.params?.openCalorieGoal) return;
    setDraftCalorieGoal(
      profile.dailyCalorieGoalKcal != null && profile.dailyCalorieGoalKcal > 0
        ? String(profile.dailyCalorieGoalKcal)
        : '',
    );
    setCalorieGoalError(null);
    return deferPresentation(() => {
      navigation.setParams({ openCalorieGoal: undefined });
      setCalorieGoalSheetOpen(true);
    });
  }, [route.params?.openCalorieGoal, navigation, profile.dailyCalorieGoalKcal]);

  useEffect(() => {
    if (!route.params?.openFiberGoal) return;
    setDraftFiberGoal(
      profile.dailyFiberGoalG != null && profile.dailyFiberGoalG > 0
        ? String(profile.dailyFiberGoalG)
        : '',
    );
    setFiberGoalError(null);
    return deferPresentation(() => {
      navigation.setParams({ openFiberGoal: undefined });
      setFiberGoalSheetOpen(true);
    });
  }, [route.params?.openFiberGoal, navigation, profile.dailyFiberGoalG]);

  // Quiet-hours overlap warnings — if the user accidentally schedules
  // their shot reminder at 11 PM with quiet hours 10 PM → 7 AM, iOS
  // silently delays the notification and they'll think it's broken.
  const shotReminderInQuiet = useMemo(
    () => isInQuietHours(profile.shotReminderHour, profile),
    [profile],
  );
  const sideEffectInQuiet = useMemo(
    () => isInQuietHours(profile.sideEffectPromptHour, profile),
    [profile],
  );
  const refillInQuiet = useMemo(
    () => isInQuietHours(profile.refillReminderHour, profile),
    [profile],
  );

  const setHourValue = (field: HourField, hour: number): void => {
    Haptics.selectionAsync().catch(() => {});
    updateDb((prev) => ({ ...prev, profile: { ...prev.profile, [field]: hour } }));
  };

  const openWeightEditor = (): void => {
    setDraftWeight(profile.weight > 0 ? String(profile.weight) : '');
    setDraftUnit(profile.weightUnit);
    setWeightSheetError(null);
    setWeightSheetOpen(true);
  };

  const onSaveWeight = (): void => {
    const w = parseLocaleNumber(draftWeight);
    if (!Number.isFinite(w) || w <= 0) {
      setWeightSheetError(
        'Enter a positive weight so protein/water targets and your doctor report stay accurate.',
      );
      return;
    }
    const nowIso = new Date().toISOString();
    setWeightSheetError(null);
    updateDb((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        weight: w,
        weightUnit: draftUnit,
        weightUpdatedAt: nowIso,
      },
      weightEntries: [
        ...prev.weightEntries,
        {
          id: `weight-${Date.now()}`,
          loggedAt: nowIso,
          weight: w,
          unit: draftUnit,
        },
      ],
    }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setWeightSheetOpen(false);
  };

  const openDrugEditor = (): void => {
    setDraftDrug(profile.drug);
    setDraftCustomDrug(profile.customDrugName ?? '');
    setDrugSheetError(null);
    setDrugSheetOpen(true);
  };

  const onSaveDrug = (): void => {
    if (draftDrug === 'OTHER' && draftCustomDrug.trim().length === 0) {
      setDrugSheetError(
        'Enter a name when choosing “Something else” so shot logs and doctor reports stay accurate.',
      );
      return;
    }
    setDrugSheetError(null);
    // If the user's current dose is not a rung on the new drug's
    // ladder, clear it so the dose ladder screen can re-enroll them.
    // Without this, an Ozempic 0.5 mg user who switches to Mounjaro
    // ends up "stranded" at 0.5 mg with no `Next ←` and no `Next →`
    // — the entire ladder UI breaks. Past entries (`doseHistory`,
    // `injections[].doseMg`) are preserved unchanged.
    const stranded = isOffLadder(draftDrug, profile.currentDoseMg);
    updateDb((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        drug: draftDrug,
        customDrugName: draftDrug === 'OTHER' ? draftCustomDrug.trim() : undefined,
        currentDoseMg: stranded ? 0 : prev.profile.currentDoseMg,
        currentDoseLabel: stranded ? '' : prev.profile.currentDoseLabel,
      },
    }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setDrugSheetOpen(false);
    if (stranded) {
      // Defer the alert so the modal close animation doesn't fight with it.
      deferPresentation(() => {
        Alert.alert(
          'Pick your new starting dose',
          `${prettyDrug(draftDrug)} uses different rung values. Past entries are kept, but pick your new dose so future shots are logged correctly.`,
          [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Open dose ladder',
              onPress: () =>
                deferPresentation(() => {
                  navigation.navigate('DoseLadder');
                }),
            },
          ],
        );
      });
    }
  };

  const onToggleNotifications = async (next: boolean): Promise<void> => {
    if (next) {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        Alert.alert(
          'Notifications are off in system Settings',
          'To get reminders you need to allow notifications for Shotday in system Settings.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => openSystemSettings() },
          ],
        );
        return;
      }
    }
    updateDb((prev) => ({
      ...prev,
      profile: { ...prev.profile, notificationsEnabled: next },
    }));
    Haptics.selectionAsync().catch(() => {});
  };

  // If the user clearly revoked Shotday notifications in system Settings,
  // don't leave the in-app switch looking "on". Never force-off on probe
  // failure or provisional/undetermined — that falsely disables reminders.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        if (!profile.notificationsEnabled) return;
        const status = await Notifications.getPermissionsAsync().catch(() => null);
        if (cancelled) return;
        if (!status) return;
        if (permissionAllows(status)) return;
        if (!permissionClearlyDenied(status)) return;
        updateDb((prev) => {
          if (!prev.profile.notificationsEnabled) return prev;
          return {
            ...prev,
            profile: { ...prev.profile, notificationsEnabled: false },
          };
        });
      })();
      return () => {
        cancelled = true;
      };
    }, [profile.notificationsEnabled, updateDb]),
  );

  const onToggleAiMealAnalysis = (next: boolean): void => {
    if (!next) {
      updateDb((prev) => ({
        ...prev,
        profile: { ...prev.profile, hasConsentedAiMealAnalysis: false },
      }));
      Haptics.selectionAsync().catch(() => {});
      return;
    }
    // Turning ON must show the same disclosure as first Food Snap use.
    setAiConsentOpen(true);
  };

  const onExport = (): void => {
    const baseName = dataExportBaseName();
    Alert.alert(
      'Export your data',
      'PDF is a readable summary. CSV is for spreadsheets. JSON is a full backup. Each option creates a real file you can save.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'PDF (readable)',
          onPress: () => {
            deferPresentation(() => {
              void (async () => {
                try {
                  await shareHtmlAsPdf(buildDataExportHtml(db), baseName);
                } catch {
                  Alert.alert(
                    'PDF export failed',
                    'Try again in a moment. PDF export needs an App Store / TestFlight build of Shotday.',
                  );
                }
              })();
            });
          },
        },
        {
          text: 'CSV (spreadsheet)',
          onPress: () => {
            deferPresentation(() => {
              void (async () => {
                try {
                  await shareTextFile(buildCsv(db), `${baseName}.csv`, 'text/csv');
                } catch {
                  Alert.alert('Export failed', 'Could not create the CSV file. Try again.');
                }
              })();
            });
          },
        },
        {
          text: 'JSON (full backup)',
          onPress: () => {
            deferPresentation(() => {
              void (async () => {
                try {
                  await shareTextFile(buildJson(db), `${baseName}.json`, 'application/json');
                } catch {
                  Alert.alert('Export failed', 'Could not create the JSON file. Try again.');
                }
              })();
            });
          },
        },
      ],
    );
  };

  const onResetAll = (): void => {
    Alert.alert(
      'Reset all data?',
      'This wipes onboarding, injections, side effects, foods, dose history, and refill data. Cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            await cancelAllShotdayNotifications().catch(() => {});
            await resetDb();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: tabBarHeight + theme.spacing.lg }}
      >
        <Text style={[theme.typography.title, { color: theme.colors.text }]}>Settings</Text>

        {/* ─── Subscription ───────────────────────────────── */}
        <Section title="SUBSCRIPTION" theme={theme}>
          <Pressable
            onPress={() => navigation.navigate('Paywall')}
            accessibilityRole="button"
            accessibilityLabel={`Subscription: ${labelForEntitlement(ent)}`}
            accessibilityHint="Opens the subscription screen"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                {labelForEntitlement(ent)}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                {sublabelForEntitlement(ent, priceSummary, trialLabel)}
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
              {ent === 'PRO' ? 'Manage' : 'Subscribe \u203a'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (restoringPurchases) return;
              Haptics.selectionAsync().catch(() => {});
              setRestoringPurchases(true);
              void (async () => {
                try {
                  const result = await restorePurchases();
                  if (result.success && result.proUntil) {
                    updateDb((prev) => ({
                      ...prev,
                      profile: { ...prev.profile, proUntil: result.proUntil },
                    }));
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                      () => {},
                    );
                    Alert.alert('Restored', 'Your subscription has been restored.');
                    return;
                  }
                  if (result.error === 'unavailable') {
                    Alert.alert(
                      'Unavailable here',
                      'Restore needs an App Store or TestFlight install of Shotday.',
                    );
                    return;
                  }
                  Alert.alert(
                    'No active subscription',
                    'We didn’t find an active subscription on this Apple ID.',
                  );
                } catch {
                  Alert.alert('Restore failed', 'Try again in a moment.');
                } finally {
                  setRestoringPurchases(false);
                }
              })();
            }}
            disabled={restoringPurchases}
            accessibilityRole="button"
            accessibilityState={{ busy: restoringPurchases, disabled: restoringPurchases }}
            accessibilityLabel={restoringPurchases ? 'Restoring purchases' : 'Restore purchases'}
            accessibilityHint="Looks up an existing Shotday Pro subscription on this Apple ID"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                marginTop: 8,
                opacity: restoringPurchases ? 0.7 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                {restoringPurchases ? 'Restoring…' : 'Restore purchases'}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                {restoringPurchases
                  ? 'Checking this Apple ID for Shotday Pro…'
                  : 'Reinstall or new phone? Restore Pro here.'}
              </Text>
            </View>
            {restoringPurchases ? (
              <ActivityIndicator color={theme.colors.primary} />
            ) : (
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>›</Text>
            )}
          </Pressable>
          <Text
            style={[
              theme.typography.caption,
              { color: theme.colors.textMuted, marginTop: 8, lineHeight: 18 },
            ]}
          >
            {SUBSCRIPTION_DISCLOSURE_SHORT}
          </Text>
        </Section>

        {/* ─── Profile ───────────────────────────────────── */}
        <Section title="MEDICATION & REFILLS" theme={theme}>
          <Pressable
            onPress={openDrugEditor}
            accessibilityRole="button"
            accessibilityLabel={`Drug: ${profile.drug === 'OTHER' && profile.customDrugName ? profile.customDrugName : prettyDrug(profile.drug)}. Tap to change.`}
            accessibilityHint="Opens a sheet to change which medication you're tracking"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                MEDICATION
              </Text>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 2 }]}>
                {profile.drug === 'OTHER' && profile.customDrugName
                  ? profile.customDrugName
                  : prettyDrug(profile.drug)}
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>Edit</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              navigation.navigate('DoseLadder');
            }}
            accessibilityRole="button"
            accessibilityLabel={`Current dose: ${profile.currentDoseLabel || 'not set'}. Opens dose ladder.`}
            accessibilityHint="Opens the dose ladder screen"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
                marginTop: 8,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                CURRENT DOSE
              </Text>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 2 }]}>
                {profile.currentDoseLabel || 'Not set'}
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>›</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              navigation.navigate('Refill');
            }}
            accessibilityRole="button"
            accessibilityLabel={
              refill.unconfigured
                ? 'Refill tracking: not set. Tap to configure.'
                : `Refill: ${refill.dosesRemaining} of ${refill.dosesPerPen} doses left.`
            }
            accessibilityHint="Opens refill tracking screen"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
                marginTop: 8,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                REFILL STATUS
              </Text>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 2 }]}>
                {refill.unconfigured
                  ? 'Set up refill tracking'
                  : refill.alertLevel === 'EMPTY'
                    ? 'No doses left — tap to update'
                    : refill.alertLevel === 'URGENT'
                      ? `${refill.dosesRemaining} / ${refill.dosesPerPen} left · refill soon`
                      : `${refill.dosesRemaining} / ${refill.dosesPerPen} doses left`}
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>›</Text>
          </Pressable>
        </Section>

        <Section title="WEIGHT + PROTEIN TARGET" theme={theme}>
          <Pressable
            onPress={openWeightEditor}
            accessibilityRole="button"
            accessibilityLabel={
              profile.weight > 0
                ? `Weight: ${profile.weight} ${profile.weightUnit.toLowerCase()}, protein target ${proteinTarget} grams. Tap to edit.`
                : 'Weight not set. Tap to add it.'
            }
            accessibilityHint="Opens a sheet to set your weight"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                {profile.weight > 0
                  ? `${profile.weight} ${profile.weightUnit.toLowerCase()}`
                  : 'Add your weight'}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                {proteinTarget > 0 ? `${proteinTarget} g protein/day` : 'No protein target yet'}
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
              {profile.weight > 0 ? 'Edit' : 'Set'}
            </Text>
          </Pressable>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 8, lineHeight: 17 }]}>
            Recommended: Update your weight once a week on shot day morning before eating to avoid natural daily water fluctuations.
          </Text>
        </Section>

        {/* ─── Calories (optional guide) ─────────────────── */}
        <Section title="CALORIES" theme={theme}>
          <Pressable
            onPress={() => {
              setDraftCalorieGoal(
                profile.dailyCalorieGoalKcal != null && profile.dailyCalorieGoalKcal > 0
                  ? String(profile.dailyCalorieGoalKcal)
                  : '',
              );
              setCalorieGoalSheetOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Daily calorie goal"
            accessibilityHint="Optional soft guide shown on Fuel. Never blocks logging."
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                Daily calorie goal
              </Text>
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginTop: 2, lineHeight: 18 },
                ]}
              >
                Optional guide on Fuel. Logging stays free.
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
              {profile.dailyCalorieGoalKcal != null && profile.dailyCalorieGoalKcal > 0
                ? `${Math.round(profile.dailyCalorieGoalKcal).toLocaleString()} ›`
                : 'Off ›'}
            </Text>
          </Pressable>
        </Section>

        {/* ─── Fiber (optional guide) ────────────────────── */}
        <Section title="FIBER" theme={theme}>
          <Pressable
            onPress={() => {
              setDraftFiberGoal(
                profile.dailyFiberGoalG != null && profile.dailyFiberGoalG > 0
                  ? String(profile.dailyFiberGoalG)
                  : '',
              );
              setFiberGoalSheetOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Daily fiber goal"
            accessibilityHint="Optional soft guide shown on Fuel. Never blocks logging."
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                Daily fiber goal
              </Text>
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginTop: 2, lineHeight: 18 },
                ]}
              >
                Optional guide on Fuel. Log from Food Snap or by hand.
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
              {profile.dailyFiberGoalG != null && profile.dailyFiberGoalG > 0
                ? `${Math.round(profile.dailyFiberGoalG)} g ›`
                : 'Off ›'}
            </Text>
          </Pressable>
        </Section>

        {/* ─── Shot day ───────────────────────────────────── */}
        <Section title="SHOT DAY" theme={theme}>
          <View style={styles.dayRow}>
            {DAYS.map((d) => (
              <View key={d.value} style={styles.dayCell}>
                <Chip
                  label={d.label}
                  selected={profile.shotDay === d.value}
                  onPress={() =>
                    updateDb((prev) => ({ ...prev, profile: { ...prev.profile, shotDay: d.value } }))
                  }
                />
              </View>
            ))}
          </View>
        </Section>

        {/* ─── Theme ──────────────────────────────────────── */}
        <Section title="APPEARANCE" theme={theme}>
          <View style={styles.themeRow}>
            {THEME_OPTIONS.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={profile.themePreference === opt.value}
                onPress={() =>
                  updateDb((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, themePreference: opt.value },
                  }))
                }
                large
              />
            ))}
          </View>
        </Section>

        {/* ─── Notifications (+ collapsed schedule) ───────── */}
        <Section title="NOTIFICATIONS" theme={theme}>
          <View
            style={[
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                Send reminders
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                Shot day, side-effect check, refill nudge
              </Text>
            </View>
            <Switch
              value={profile.notificationsEnabled}
              onValueChange={(next) => {
                onToggleNotifications(next).catch(() => {
                  Alert.alert(
                    'Couldn’t update reminders',
                    'Try again in a moment. If this keeps happening, check system notification permissions.',
                  );
                });
              }}
              trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
              accessibilityLabel="Send reminders"
            />
          </View>
          <Pressable
            onPress={() => openSystemSettings()}
            accessibilityRole="button"
            accessibilityLabel="Open system Settings"
            accessibilityHint="Opens system Settings to manage notification permissions"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
                marginTop: 8,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                System permissions
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                Granular control in system Settings
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>›</Text>
          </Pressable>
          <Pressable
            onPress={() => setScheduleExpanded((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: scheduleExpanded }}
            accessibilityLabel="Notification schedule"
            accessibilityHint="Shows reminder times and quiet hours"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
                marginTop: 8,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                Notification schedule
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                Reminder times and quiet hours
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
              {scheduleExpanded ? '▾' : '›'}
            </Text>
          </Pressable>
          {scheduleExpanded ? (
            <View style={{ marginTop: 8 }}>
              <HourRow
                label="Shot day"
                sublabel="Weekly reminder on shot day"
                value={profile.shotReminderHour}
                warn={shotReminderInQuiet}
                onPress={() => setEditingHour('shotReminderHour')}
                theme={theme}
              />
              <HourRow
                label="Side-effect check"
                sublabel="Day after shot day"
                value={profile.sideEffectPromptHour}
                warn={sideEffectInQuiet}
                onPress={() => setEditingHour('sideEffectPromptHour')}
                theme={theme}
              />
              <HourRow
                label="Refill nudge"
                sublabel="Fires when running low"
                value={profile.refillReminderHour}
                warn={refillInQuiet}
                onPress={() => setEditingHour('refillReminderHour')}
                theme={theme}
              />
              <HourRow
                label="Quiet hours start"
                sublabel="No notifications after this hour"
                value={profile.quietHoursStart}
                onPress={() => setEditingHour('quietHoursStart')}
                theme={theme}
              />
              <HourRow
                label="Quiet hours end"
                sublabel="Notifications resume at this hour"
                value={profile.quietHoursEnd}
                onPress={() => setEditingHour('quietHoursEnd')}
                theme={theme}
              />
              {(shotReminderInQuiet || sideEffectInQuiet || refillInQuiet) && (
                <Text
                  style={[
                    theme.typography.caption,
                    {
                      color: theme.colors.warning,
                      marginTop: 4,
                      marginHorizontal: 4,
                      lineHeight: 18,
                    },
                  ]}
                >
                  ⚠ One or more reminder times fall inside your quiet hours — Shotday skips those alerts instead of delaying them. Move the time outside quiet hours.
                </Text>
              )}
            </View>
          ) : null}
        </Section>

        {/* ─── Food Snap AI ──────────────────────────────── */}
        <Section title="FOOD SNAP" theme={theme}>
          <View
            style={[
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                AI meal analysis
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2, lineHeight: 18 }]}>
                Lets Food Snap estimate calories, protein, carbs, fat, and fiber from a meal photo you choose. Turn off anytime; meals you already saved stay on this phone.
              </Text>
            </View>
            <Switch
              value={aiConsentOpen || profile.hasConsentedAiMealAnalysis === true}
              onValueChange={onToggleAiMealAnalysis}
              trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
              accessibilityLabel="AI meal analysis"
            />
          </View>
        </Section>

        {/* ─── Data export ───────────────────────────────── */}
        <Section title="YOUR DATA" theme={theme}>
          <Pressable
            onPress={() => {
              if (ent === 'PRO') {
                navigation.navigate('DoctorReport');
                return;
              }
              Alert.alert(
                'Doctor visit report',
                'A doctor-ready progress summary is included with Shotday Pro. Logging shots, food, and symptoms stays free.',
                [
                  { text: 'Not now', style: 'cancel' },
                  {
                    text: 'See Pro plans',
                    onPress: () => deferPresentation(() => openPaywall()),
                  },
                ],
              );
            }}
            accessibilityRole="button"
            accessibilityLabel="Doctor visit report"
            accessibilityHint={
              ent === 'PRO'
                ? 'Opens the doctor report screen to customize and share your progress summary'
                : 'Requires Shotday Pro. Tap to see plans.'
            }
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                Doctor visit report
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                {ent === 'PRO'
                  ? 'Create and share a progress summary for your doctor visit'
                  : 'Requires Pro — tap to see plans'}
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>›</Text>
          </Pressable>

          <Pressable
            onPress={onExport}
            accessibilityRole="button"
            accessibilityLabel="Export your data"
            accessibilityHint="Opens the share sheet with a CSV or JSON export of your Shotday log"
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
                marginTop: 8,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                Export data
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                PDF, CSV, or JSON — includes calories & fiber when logged
              </Text>
            </View>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>›</Text>
          </Pressable>
        </Section>

        {/* ─── Dev tools (compile-time __DEV__ for DCE) ─── */}
        {__DEV__ ? (
          <Section title="DEV TOOLS" theme={theme}>
            <View
              style={[
                styles.row,
                {
                  backgroundColor: theme.colors.surface,
                  borderRadius: theme.radii.md,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                  Force Pro entitlement
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                  Bypasses paywall in Expo Go for testing
                </Text>
              </View>
              <Switch
                value={profile.devProOverride}
                onValueChange={(next) =>
                  updateDb((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, devProOverride: next },
                  }))
                }
                trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
                accessibilityLabel="Force Pro entitlement"
              />
            </View>
            <Button
              label="Grant Pro (30 days)"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                const until = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
                updateDb((prev) => ({
                  ...prev,
                  profile: {
                    ...prev.profile,
                    proUntil: until.toISOString(),
                    devProOverride: false,
                  },
                }));
              }}
              style={{ marginTop: 8 }}
            />
            <Button
              label="Clear Pro"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                updateDb((prev) => ({
                  ...prev,
                  profile: {
                    ...prev.profile,
                    proUntil: null,
                    devProOverride: false,
                  },
                }));
              }}
              style={{ marginTop: 8 }}
            />
          </Section>
        ) : null}

        {/* ─── About ──────────────────────────────────────── */}
        <Section title="ABOUT" theme={theme}>
          <View style={styles.aboutBlock} accessibilityRole="text">
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
              Shotday
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Version {appVersionLabel} · Build {appBuildLabel}
            </Text>
          </View>
          <Text
            style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 8, lineHeight: 18 }]}
          >
            {NOT_MEDICAL_ADVICE_SHORT}
          </Text>

          <View style={styles.legalRow}>
            <Pressable
              onPress={() => openExternalUrl(PRIVACY_URL, { label: 'Privacy Policy' })}
              accessibilityRole="link"
              accessibilityLabel="Open Privacy Policy in your browser"
              hitSlop={8}
              style={({ pressed }) => [{ opacity: pressed ? 0.5 : 1 }]}
            >
              <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                Privacy Policy
              </Text>
            </Pressable>
            <Text
              style={[
                theme.typography.caption,
                { color: theme.colors.textMuted, marginHorizontal: 8 },
              ]}
            >
              ·
            </Text>
            <Pressable
              onPress={() => openExternalUrl(TERMS_URL, { label: 'Terms of Use' })}
              accessibilityRole="link"
              accessibilityLabel="Open Terms of Use in your browser"
              hitSlop={8}
              style={({ pressed }) => [{ opacity: pressed ? 0.5 : 1 }]}
            >
              <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                Terms of Use
              </Text>
            </Pressable>
          </View>
        </Section>

        {/* ─── Reset (destructive) ─────────────────────── */}
        <Button
          label="Reset all data"
          variant="ghost"
          fullWidth
          haptic={false}
          onPress={onResetAll}
          style={{ marginTop: 16 }}
        />
      </ScrollView>

      {/* ─── Hour-picker sheet ──────────────────────────── */}
      {editingHour && (
        <DateTimePickerSheet
          mode="time"
          visible={editingHour !== null}
          onClose={() => setEditingHour(null)}
          title={titleForHourField(editingHour)}
          initialDate={dateAtHour(profile[editingHour])}
          onConfirm={(d) => setHourValue(editingHour, d.getHours())}
        />
      )}

      {/* ─── Drug-edit sheet ─────────────────────────────── */}
      <Modal
        animationType="slide"
        transparent
        visible={drugSheetOpen}
        onRequestClose={() => setDrugSheetOpen(false)}
      >
        <GestureHandlerRootView style={styles.flex}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setDrugSheetOpen(false)} />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderTopLeftRadius: theme.radii.xl,
                borderTopRightRadius: theme.radii.xl,
                paddingBottom: sheetBottomPad,
              },
            ]}
          >
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>
              Change medication
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Past entries are preserved. The dose ladder may differ.
            </Text>
            <View style={[styles.themeRow, { marginTop: 16 }]}>
              {DRUG_OPTIONS.map((opt) => (
                <Chip
                  key={opt.value}
                  label={opt.label}
                  selected={draftDrug === opt.value}
                  onPress={() => {
                    setDraftDrug(opt.value);
                    setDrugSheetError(null);
                  }}
                  large
                />
              ))}
            </View>
            {draftDrug === 'OTHER' && (
              <TextInput
                value={draftCustomDrug}
                onChangeText={(t) => {
                  setDraftCustomDrug(t);
                  setDrugSheetError(null);
                }}
                placeholder="Medication name"
                placeholderTextColor={theme.colors.textMuted}
                accessibilityLabel="Custom medication name"
                autoCapitalize="words"
                autoCorrect={false}
                {...textKeyboardProps()}
                style={[
                  styles.modalInput,
                  theme.typography.body,
                  {
                    color: theme.colors.text,
                    borderColor: drugSheetError ? theme.colors.warning : theme.colors.border,
                    borderRadius: theme.radii.md,
                  },
                ]}
              />
            )}
            {drugSheetError ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.warning, marginTop: 8, lineHeight: 18 },
                ]}
              >
                {drugSheetError}
              </Text>
            ) : null}
            <Button
              label="Save"
              fullWidth
              size="lg"
              onPress={() => {
                Keyboard.dismiss();
                onSaveDrug();
              }}
              style={{ marginTop: 16 }}
            />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                setDrugSheetError(null);
                setDrugSheetOpen(false);
              }}
              style={{ marginTop: 8 }}
            />
          </View>
        </KeyboardAvoidingView>
        </GestureHandlerRootView>
      </Modal>

      {/* ─── Weight-edit sheet ──────────────────────────── */}
      <Modal
        animationType="slide"
        transparent
        visible={weightSheetOpen}
        onRequestClose={() => setWeightSheetOpen(false)}
      >
        <GestureHandlerRootView style={styles.flex}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setWeightSheetOpen(false)} />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderTopLeftRadius: theme.radii.xl,
                borderTopRightRadius: theme.radii.xl,
                paddingBottom: sheetBottomPad,
              },
            ]}
          >
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>Your weight</Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Used for protein/water targets and doctor-report trends.
            </Text>
            <View style={[styles.weightRow, { marginTop: 16 }]}>
              <TextInput
                value={draftWeight}
                onChangeText={(t) => {
                  setDraftWeight(t);
                  setWeightSheetError(null);
                }}
                placeholder="0"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="decimal-pad"
                accessibilityLabel="Body weight"
                maxLength={6}
                {...padKeyboardProps()}
                style={[
                  styles.weightInput,
                  theme.typography.title,
                  {
                    color: theme.colors.text,
                    borderColor:
                      weightSheetError ||
                      (draftWeight.length > 0 &&
                        !(
                          Number.isFinite(parseLocaleNumber(draftWeight)) &&
                          parseLocaleNumber(draftWeight) > 0
                        ))
                        ? theme.colors.warning
                        : theme.colors.border,
                    borderRadius: theme.radii.md,
                  },
                ]}
              />
              <View style={{ width: 12 }} />
              <Chip label="lb" selected={draftUnit === 'LB'} onPress={() => setDraftUnit('LB')} large />
              <View style={{ width: 8 }} />
              <Chip label="kg" selected={draftUnit === 'KG'} onPress={() => setDraftUnit('KG')} large />
            </View>
            <Text
              style={[
                theme.typography.caption,
                {
                  color: weightSheetError ? theme.colors.warning : theme.colors.primary,
                  marginTop: 10,
                  lineHeight: 18,
                },
              ]}
            >
              {weightSheetError ??
                'Required · Enter a positive weight to keep Fuel goals and doctor reports accurate.'}
            </Text>
            <Button
              label="Save"
              fullWidth
              size="lg"
              onPress={() => {
                Keyboard.dismiss();
                onSaveWeight();
              }}
              style={{ marginTop: 16 }}
            />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                setWeightSheetError(null);
                setWeightSheetOpen(false);
              }}
              style={{ marginTop: 8 }}
            />
          </View>
        </KeyboardAvoidingView>
        </GestureHandlerRootView>
      </Modal>

      {/* ─── Daily calorie goal sheet ───────────────────── */}
      <Modal
        animationType="slide"
        transparent
        visible={calorieGoalSheetOpen}
        onRequestClose={() => setCalorieGoalSheetOpen(false)}
      >
        <GestureHandlerRootView style={styles.flex}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setCalorieGoalSheetOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss calorie goal sheet"
          />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderTopLeftRadius: theme.radii.xl,
                borderTopRightRadius: theme.radii.xl,
                paddingBottom: sheetBottomPad,
              },
            ]}
          >
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>
              Daily calorie goal
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4, lineHeight: 18 }]}>
              Optional guide on Fuel. Leave blank to turn it off. Not medical advice — use a number from your doctor if you have one.
            </Text>
            <TextInput
              value={draftCalorieGoal}
              onChangeText={(t) => {
                setDraftCalorieGoal(t);
                setCalorieGoalError(null);
              }}
              placeholder="1800"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="number-pad"
              accessibilityLabel="Daily calorie goal in calories"
              maxLength={5}
              {...padKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.title,
                {
                  color: theme.colors.text,
                  borderColor: calorieGoalError ? theme.colors.warning : theme.colors.border,
                  borderRadius: theme.radii.md,
                  marginTop: 16,
                  textAlign: 'center',
                },
              ]}
            />
            {calorieGoalError ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.warning, marginTop: 8, lineHeight: 18 },
                ]}
              >
                {calorieGoalError}
              </Text>
            ) : (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginTop: 10, lineHeight: 18 },
                ]}
              >
                Shown as “left vs goal” on Fuel. Protein still comes first.
              </Text>
            )}
            <Button
              label="Save goal"
              fullWidth
              size="lg"
              onPress={() => {
                Keyboard.dismiss();
                const parsed = parseDailyCalorieGoal(draftCalorieGoal);
                if (draftCalorieGoal.trim().length > 0 && parsed == null) {
                  setCalorieGoalError(
                    'Use a whole number like 1800, or clear the field and tap Turn off.',
                  );
                  return;
                }
                setCalorieGoalError(null);
                updateDb((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, dailyCalorieGoalKcal: parsed },
                }));
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                setCalorieGoalSheetOpen(false);
              }}
              style={{ marginTop: 16 }}
            />
            <Button
              label="Turn off"
              variant="secondary"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                setCalorieGoalError(null);
                updateDb((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, dailyCalorieGoalKcal: null },
                }));
                setDraftCalorieGoal('');
                setCalorieGoalSheetOpen(false);
              }}
              style={{ marginTop: 8 }}
            />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                setCalorieGoalError(null);
                setCalorieGoalSheetOpen(false);
              }}
              style={{ marginTop: 4 }}
            />
          </View>
        </KeyboardAvoidingView>
        </GestureHandlerRootView>
      </Modal>

      {/* ─── Daily fiber goal sheet ─────────────────────── */}
      <Modal
        animationType="slide"
        transparent
        visible={fiberGoalSheetOpen}
        onRequestClose={() => setFiberGoalSheetOpen(false)}
      >
        <GestureHandlerRootView style={styles.flex}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setFiberGoalSheetOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss fiber goal sheet"
          />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderTopLeftRadius: theme.radii.xl,
                borderTopRightRadius: theme.radii.xl,
                paddingBottom: sheetBottomPad,
              },
            ]}
          >
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>
              Daily fiber goal
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4, lineHeight: 18 }]}>
              Optional guide on Fuel. Leave blank to turn it off. Not medical advice — use a number from your doctor if you have one.
            </Text>
            <TextInput
              value={draftFiberGoal}
              onChangeText={(t) => {
                setDraftFiberGoal(t);
                setFiberGoalError(null);
              }}
              placeholder="25"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="number-pad"
              accessibilityLabel="Daily fiber goal in grams"
              maxLength={3}
              {...padKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.title,
                {
                  color: theme.colors.text,
                  borderColor: fiberGoalError ? theme.colors.warning : theme.colors.border,
                  borderRadius: theme.radii.md,
                  marginTop: 16,
                  textAlign: 'center',
                },
              ]}
            />
            {fiberGoalError ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.warning, marginTop: 8, lineHeight: 18 },
                ]}
              >
                {fiberGoalError}
              </Text>
            ) : (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginTop: 10, lineHeight: 18 },
                ]}
              >
                Counts Food Snap estimates and fiber you enter by hand. Protein still comes first.
              </Text>
            )}
            <Button
              label="Save goal"
              fullWidth
              size="lg"
              onPress={() => {
                Keyboard.dismiss();
                const parsed = parseDailyFiberGoal(draftFiberGoal);
                if (draftFiberGoal.trim().length > 0 && parsed == null) {
                  setFiberGoalError(
                    'Use a whole number like 25, or clear the field and tap Turn off.',
                  );
                  return;
                }
                setFiberGoalError(null);
                updateDb((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, dailyFiberGoalG: parsed },
                }));
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                setFiberGoalSheetOpen(false);
              }}
              style={{ marginTop: 16 }}
            />
            <Button
              label="Turn off"
              variant="secondary"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                setFiberGoalError(null);
                updateDb((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, dailyFiberGoalG: null },
                }));
                setDraftFiberGoal('');
                setFiberGoalSheetOpen(false);
              }}
              style={{ marginTop: 8 }}
            />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                setFiberGoalError(null);
                setFiberGoalSheetOpen(false);
              }}
              style={{ marginTop: 4 }}
            />
          </View>
        </KeyboardAvoidingView>
        </GestureHandlerRootView>
      </Modal>

      <FoodSnapAIConsentModal
        visible={aiConsentOpen}
        onAllow={() => {
          setAiConsentOpen(false);
          updateDb((prev) => ({
            ...prev,
            profile: { ...prev.profile, hasConsentedAiMealAnalysis: true },
          }));
          Haptics.selectionAsync().catch(() => {});
        }}
        onDecline={() => {
          setAiConsentOpen(false);
        }}
      />
    </SafeAreaView>
  );
}

function titleForHourField(field: HourField): string {
  switch (field) {
    case 'shotReminderHour':
      return 'Shot-day reminder time';
    case 'sideEffectPromptHour':
      return 'Side-effect check time';
    case 'refillReminderHour':
      return 'Refill reminder time';
    case 'quietHoursStart':
      return 'Quiet hours start';
    case 'quietHoursEnd':
      return 'Quiet hours end';
  }
}

function dateAtHour(hour: number): Date {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  return d;
}

interface SectionProps {
  title: string;
  children: React.ReactNode;
  theme: ReturnType<typeof useTheme>;
}

function Section({ title, children, theme }: SectionProps): React.ReactElement {
  return (
    <View style={{ marginTop: 24 }}>
      <Text
        style={[
          theme.typography.captionMedium,
          { color: theme.colors.textMuted, marginBottom: 8 },
        ]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

interface HourRowProps {
  label: string;
  sublabel?: string;
  value: number;
  /**
   * When true, the row gets a warning border + tint to flag that this
   * hour is inside the user's quiet hours and may be suppressed by iOS.
   */
  warn?: boolean;
  onPress: () => void;
  theme: ReturnType<typeof useTheme>;
}

function HourRow({ label, sublabel, value, warn, onPress, theme }: HourRowProps): React.ReactElement {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, currently ${formatHour(value)}${warn ? ', inside quiet hours' : ''}`}
      accessibilityHint="Opens a time picker"
      style={({ pressed }) => [
        styles.hourRow,
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radii.md,
          borderColor: warn ? theme.colors.warning : 'transparent',
          borderWidth: warn ? 1 : 0,
          marginBottom: 8,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>{label}</Text>
        {sublabel && (
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
            {sublabel}
          </Text>
        )}
      </View>
      <Text style={[theme.typography.heading, { color: warn ? theme.colors.warning : theme.colors.primary }]}>
        {formatHour(value)}
      </Text>
    </Pressable>
  );
}

function formatHour(h: number): string {
  const ampm = h >= 12 ? 'PM' : 'AM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display} ${ampm}`;
}

function prettyDrug(d: string): string {
  return d.charAt(0) + d.slice(1).toLowerCase();
}

function labelForEntitlement(ent: string): string {
  return ent === 'PRO' ? 'Shotday Pro' : 'Free logging';
}

function sublabelForEntitlement(
  ent: string,
  priceSummary: string,
  trialLabel: string,
): string {
  return ent === 'PRO'
    ? 'Insights, alerts, reports, and unlimited Food Snap are active'
    : `Logging, 1 Food Snap, and calorie/fiber goals stay free. Pro adds levels, alerts, Weekly Progress, doctor PDF, and unlimited Food Snap — ${trialLabel}, then ${priceSummary}`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  aboutBlock: {
    paddingVertical: 4,
  },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayCell: { flexBasis: '30%', flexGrow: 1 },
  themeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  legalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    marginTop: 12,
  },
  hourRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  modalCard: { padding: 24 },
  modalInput: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginTop: 12,
    minHeight: 48,
  },
  weightRow: { flexDirection: 'row', alignItems: 'center' },
  weightInput: {
    flex: 1,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    textAlign: 'center',
  },
});
