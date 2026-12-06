import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import type { CompositeNavigationProp, RouteProp } from '@react-navigation/native';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bell, Calendar, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddWeightSheet } from '../../components/AddWeightSheet';
import { Card } from '../../components/Card';
import { FirstShotTrialSheet } from '../../components/FirstShotTrialSheet';
import { ShareableProgressCard } from '../../components/ShareableProgressCard';
import { ShotReminderSheet } from '../../components/ShotReminderSheet';
import { SoftReviewPromptSheet } from '../../components/SoftReviewPromptSheet';
import { SmartAlertsSheet } from '../../components/SmartAlertsSheet';
import { TroughDayRing } from '../../components/TroughDayRing';
import { TroughDayShareCard } from '../../components/TroughDayShareCard';
import { QuickLogMicroBar } from '../../components/QuickLogMicroBar';
import { buildCsv, buildJson } from '../../domain/export';
import { buildDataExportHtml, dataExportBaseName } from '../../domain/exportPdf';
import { shareHtmlAsPdf } from '../../utils/sharePdf';
import { shareTextFile } from '../../utils/shareTextFile';
import { shouldShowFirstShotTrialPrompt } from '../../domain/firstShotTrialPrompt';
import { caloriesForDay, dayHasLoggedCalories } from '../../domain/foodCalories';
import { totalProteinForDay } from '../../domain/food';
import {
  buildHomeComfortInsight,
  shouldShowShotReminderPrompt,
} from '../../domain/homeComfort';
import { buildHomeNextStep } from '../../domain/homeNextStep';
import { isFoodSnapFlowActive } from '../../foodSnap/foodSnapFlowSession';
import { summarizeActiveLevel } from '../../domain/medicationLevel';
import { buildTroughDayState } from '../../domain/troughDay';
import { proteinProgress, proteinTargetGrams } from '../../domain/protein';
import type { DayOfWeek, FoodEntry, WaterEntry } from '../../types/domain';
import {
  APP_STORE_REVIEW_URL,
  APP_STORE_REVIEW_WEB_URL,
  shouldShowSoftReviewPrompt,
} from '../../domain/reviewPrompt';
import {
  buildSmartAlerts,
  markSmartAlertsSeen,
  unreadSmartAlertCount,
  type SmartAlertAction,
} from '../../domain/smartAlerts';
import { weightMilestoneSummary } from '../../domain/weight';
import { summarizeWeeklyProgress } from '../../domain/weeklyProgress';
import {
  totalWaterForDay,
  waterProgress,
  waterTargetMl,
  waterTargetOz,
} from '../../domain/water';
import { useProAccess } from '../../hooks/useProAccess';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { PRO_PRICE_SUMMARY } from '../../iap/pricing';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppStackParamList } from '../../navigation/AppNavigator';
import type { MainTabsParamList } from '../../navigation/MainTabs';
import { consumeComfortToast } from '../../utils/comfortToast';
import { deferPresentation } from '../../utils/deferPresentation';
import { openExternalUrl, openSystemSettings } from '../../utils/openExternalUrl';

const SHOT_DAY_FULL: Record<DayOfWeek, string> = {
  SUNDAY: 'Sunday',
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
};

/**
 * Home is hosted inside `MainTabs`, which itself is hosted inside the
 * root native stack. We compose both navigation prop types so callers
 * can `navigate('Shot')` (a tab) or `navigate('DoseLadder')` (a modal
 * on the parent stack) without TypeScript complaining.
 *
 * Layout goal: one next action, then dose/weight, then fuel — no wall
 * of competing cycle cards.
 */
type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabsParamList, 'Home'>,
  NativeStackNavigationProp<AppStackParamList>
>;

type HomeRoute = RouteProp<MainTabsParamList, 'Home'>;

export function HomeScreen(): React.ReactElement {
  const theme = useTheme();
  const navigation = useNavigation<Nav>();
  const route = useRoute<HomeRoute>();
  const isFocused = useIsFocused();
  const tabBarHeight = useBottomTabBarHeight();
  const { db, updateDb } = useShotdayDb();
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [troughShareOpen, setTroughShareOpen] = useState(false);
  const [reviewPromptOpen, setReviewPromptOpen] = useState(false);
  const [reviewPromptShownThisSession, setReviewPromptShownThisSession] = useState(false);
  const [firstShotTrialOpen, setFirstShotTrialOpen] = useState(false);
  const [firstShotTrialHandledThisSession, setFirstShotTrialHandledThisSession] = useState(false);
  const [shotReminderOpen, setShotReminderOpen] = useState(false);
  const [shotReminderHandledThisSession, setShotReminderHandledThisSession] = useState(false);
  const [comfortToast, setComfortToast] = useState<string | null>(null);

  const [today, setToday] = useState(() => new Date());
  const { hasProAccess, requireProAccess } = useProAccess(today);

  useEffect(() => {
    const refresh = (): void => setToday(new Date());
    const timer = setInterval(refresh, 60 * 1000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  // Active GLP-1 blood level and cycle phase
  const activeLevel = useMemo(
    () => summarizeActiveLevel(db.injections, db.profile.drug, today),
    [db.injections, db.profile.drug, today],
  );

  // Free Trough Day hero (named cycle day — no mg)
  const troughDay = useMemo(() => buildTroughDayState(db, today), [db, today]);

  const weeklyProgress = useMemo(
    () => summarizeWeeklyProgress(db, today),
    [db, today],
  );
  const weightMilestone = useMemo(
    () => weightMilestoneSummary(db, today),
    [db, today],
  );
  const smartAlerts = useMemo(
    () => buildSmartAlerts(db, today),
    [db, today],
  );
  const unreadAlerts = hasProAccess ? unreadSmartAlertCount(smartAlerts) : 0;

  const openAlerts = (): void => {
    if (!requireProAccess()) return;
    setAlertsOpen(true);
    if (smartAlerts.length === 0 || unreadAlerts === 0) return;
    updateDb((prev) => ({
      ...prev,
      smartAlerts: markSmartAlertsSeen(prev.smartAlerts, smartAlerts, new Date()),
    }));
  };

  const openMedicationLevels = (): void => {
    if (requireProAccess()) navigation.navigate('MedicationLevels');
  };

  const openDoseLadder = (): void => {
    navigation.navigate('DoseLadder');
  };

  const openShotLog = (): void => {
    navigation.navigate('Shot');
  };

  const openWeightSheet = (): void => {
    setWeightSheetOpen(true);
  };

  // Doctor Report weight gaps deep-link here with openWeight=true.
  // Defer until the Doctor Report modal (or other UI) finishes dismissing.
  useEffect(() => {
    if (!route.params?.openWeight) return;
    navigation.setParams({ openWeight: undefined });
    return deferPresentation(() => {
      openWeightSheet();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open once per param
  }, [route.params?.openWeight]);

  const openSymptomsLog = (): void => {
    navigation.navigate('Symptoms');
  };

  const openFoodLog = (
    initialTab: 'PROTEIN' | 'WATER' = 'PROTEIN',
    opts?: { openSnap?: boolean },
  ): void => {
    navigation.navigate('Food', {
      initialTab,
      ...(opts?.openSnap ? { openSnap: true } : {}),
    });
  };

  const markFoodSnapHomeTipSeen = (): void => {
    updateDb((prev) => ({
      ...prev,
      profile: { ...prev.profile, hasSeenFoodSnapHomeTip: true },
    }));
  };

  const openRefill = (): void => {
    navigation.navigate('Refill');
  };

  const openWeeklyProgress = (): void => {
    if (requireProAccess()) navigation.navigate('WeeklyProgress');
  };

  const openDoctorReport = (): void => {
    if (requireProAccess()) navigation.navigate('DoctorReport');
  };

  const onAlertAction = (action: SmartAlertAction): void => {
    setAlertsOpen(false);
    updateDb((prev) => ({
      ...prev,
      smartAlerts: markSmartAlertsSeen(prev.smartAlerts, smartAlerts, new Date()),
    }));
    // Defer next Modal/route until SmartAlertsSheet finishes dismissing (iOS).
    deferPresentation(() => {
      switch (action) {
        case 'DOSE':
          openDoseLadder();
          return;
        case 'SHOT':
          openShotLog();
          return;
        case 'WEIGHT':
          openWeightSheet();
          return;
        case 'SYMPTOMS':
          openSymptomsLog();
          return;
        case 'FOOD':
          openFoodLog();
          return;
        case 'REFILL':
          openRefill();
          return;
        case 'WEEKLY_PROGRESS':
          openWeeklyProgress();
          return;
        case 'DOCTOR_REPORT':
          openDoctorReport();
          return;
        case 'SETTINGS_EXPORT':
          openExportDialog();
      }
    });
  };

  const openExportDialog = (): void => {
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

  const handleAddQuickWater = (oz: number): void => {
    const newEntry: WaterEntry = {
      id: `w-${Date.now()}`,
      amountOz: oz,
      loggedAt: new Date().toISOString(),
      label: `${oz} oz quick log`,
    };
    updateDb((prev) => ({
      ...prev,
      waterEntries: [...(prev.waterEntries ?? []), newEntry],
    }));
  };

  const handleAddQuickProtein = (grams: number): void => {
    const newEntry: FoodEntry = {
      id: `f-${Date.now()}`,
      name: 'Quick Protein',
      proteinGrams: grams,
      preset: false,
      loggedAt: new Date().toISOString(),
    };
    updateDb((prev) => ({
      ...prev,
      foods: [...prev.foods, newEntry],
    }));
  };

  // Protein
  const proteinTarget = useMemo(() => {
    if (db.profile.weight <= 0) return 0;
    try {
      return proteinTargetGrams(db.profile.weight, db.profile.weightUnit);
    } catch {
      return 0;
    }
  }, [db.profile.weight, db.profile.weightUnit]);

  const proteinTodayG = useMemo(
    () => totalProteinForDay(db.foods, today),
    [db.foods, today],
  );
  const proteinPct = proteinProgress(proteinTodayG, proteinTarget);
  const todayHasKcal = useMemo(() => dayHasLoggedCalories(db.foods, today), [db.foods, today]);
  const caloriesToday = useMemo(
    () => caloriesForDay(db.foods, today),
    [db.foods, today],
  );

  // Water / Hydration
  const isMetric = db.profile.weightUnit === 'KG';
  const targetWaterOz = useMemo(
    () => waterTargetOz(db.profile.weight, db.profile.weightUnit),
    [db.profile.weight, db.profile.weightUnit],
  );
  const targetWaterMl = useMemo(
    () => waterTargetMl(db.profile.weight, db.profile.weightUnit),
    [db.profile.weight, db.profile.weightUnit],
  );
  const waterToday = useMemo(
    () => totalWaterForDay(db.waterEntries ?? [], today),
    [db.waterEntries, today],
  );
  const waterPct = waterProgress(waterToday.oz, targetWaterOz);

  // Apple-trial-only: Pro unlocks via subscription (incl. Apple intro).
  // Free users get a single next-step card — no local Pro trial banners.
  const nextStep = useMemo(() => buildHomeNextStep(db, today), [db, today]);
  // At most one comfort insight under next-step (never stacks).
  const comfortInsight = useMemo(
    () => buildHomeComfortInsight(db, today, hasProAccess),
    [db, today, hasProAccess],
  );

  const medName =
    db.profile.drug === 'OTHER' && db.profile.customDrugName
      ? db.profile.customDrugName
      : prettyDrug(db.profile.drug);
  const doseChip =
    db.profile.currentDoseLabel?.trim() ||
    (db.profile.currentDoseMg > 0 ? `${db.profile.currentDoseMg} mg` : 'Set dose');
  const weightChip =
    db.profile.weight > 0
      ? `${db.profile.weight} ${db.profile.weightUnit === 'KG' ? 'kg' : 'lb'}`
      : 'Add weight';
  const showTroughShare =
    troughDay.isTroughDay || troughDay.phase === 'SHOT_DAY' || troughDay.phase === 'PEAK';

  // Post-log micro-reassurance from Shot / Symptoms / Food.
  useEffect(() => {
    if (!isFocused) return;
    const msg = consumeComfortToast();
    if (!msg) return;
    setComfortToast(msg);
    const timer = setTimeout(() => setComfortToast(null), 2200);
    return () => clearTimeout(timer);
  }, [
    isFocused,
    db.injections.length,
    db.sideEffects.length,
    db.foods.length,
    (db.waterEntries ?? []).length,
  ]);

  // One-time soft Apple-trial invite after first shot only.
  // Marks seen when shown so it never nags. Never blocks logging.
  useEffect(() => {
    if (!isFocused) return;
    if (firstShotTrialHandledThisSession || firstShotTrialOpen) return;
    if (isFoodSnapFlowActive()) return;
    if (
      weightSheetOpen ||
      alertsOpen ||
      shareCardOpen ||
      troughShareOpen ||
      reviewPromptOpen ||
      shotReminderOpen
    ) {
      return;
    }
    if (!shouldShowFirstShotTrialPrompt(db, hasProAccess)) return;

    const timer = setTimeout(() => {
      setFirstShotTrialHandledThisSession(true);
      setFirstShotTrialOpen(true);
      updateDb((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          hasSeenFirstShotTrialPrompt: true,
        },
      }));
    }, 1400);
    return () => clearTimeout(timer);
  }, [
    alertsOpen,
    db,
    firstShotTrialHandledThisSession,
    firstShotTrialOpen,
    hasProAccess,
    isFocused,
    reviewPromptOpen,
    shareCardOpen,
    shotReminderOpen,
    troughShareOpen,
    updateDb,
    weightSheetOpen,
  ]);

  // One-time soft shot-reminder check — after trial sheet is resolved.
  useEffect(() => {
    if (!isFocused) return;
    if (shotReminderHandledThisSession || shotReminderOpen) return;
    if (firstShotTrialOpen) return;
    if (isFoodSnapFlowActive()) return;
    // Don't compete with an eligible (not-yet-shown) first-shot trial.
    if (shouldShowFirstShotTrialPrompt(db, hasProAccess)) return;
    if (weightSheetOpen || alertsOpen || shareCardOpen || troughShareOpen || reviewPromptOpen) {
      return;
    }
    if (!shouldShowShotReminderPrompt(db, hasProAccess)) return;

    const timer = setTimeout(() => {
      setShotReminderHandledThisSession(true);
      setShotReminderOpen(true);
      updateDb((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          hasSeenShotReminderPrompt: true,
        },
      }));
    }, 1600);
    return () => clearTimeout(timer);
  }, [
    alertsOpen,
    db,
    firstShotTrialOpen,
    hasProAccess,
    isFocused,
    reviewPromptOpen,
    shareCardOpen,
    shotReminderHandledThisSession,
    shotReminderOpen,
    troughShareOpen,
    updateDb,
    weightSheetOpen,
  ]);

  useEffect(() => {
    if (!isFocused) return;
    if (firstShotTrialOpen || shotReminderOpen) return;
    if (isFoodSnapFlowActive()) return;
    if (reviewPromptShownThisSession || reviewPromptOpen) return;
    if (weightSheetOpen || alertsOpen || shareCardOpen || troughShareOpen) return;
    if (!shouldShowSoftReviewPrompt(db, today)) return;
    const timer = setTimeout(() => {
      const nowIso = new Date().toISOString();
      setReviewPromptShownThisSession(true);
      setReviewPromptOpen(true);
      updateDb((prev) => ({
        ...prev,
        reviewPrompt: {
          ...prev.reviewPrompt,
          lastShownAt: nowIso,
        },
      }));
    }, 900);
    return () => clearTimeout(timer);
  }, [
    alertsOpen,
    db,
    firstShotTrialOpen,
    isFocused,
    reviewPromptOpen,
    reviewPromptShownThisSession,
    shareCardOpen,
    shotReminderOpen,
    today,
    troughShareOpen,
    updateDb,
    weightSheetOpen,
  ]);

  const dismissFirstShotTrial = (): void => {
    setFirstShotTrialOpen(false);
  };

  const startFirstShotTrial = (): void => {
    setFirstShotTrialOpen(false);
    // Wait for sheet dismiss before presenting Paywall modal (iOS).
    deferPresentation(() => {
      navigation.navigate('Paywall');
    });
  };

  const dismissShotReminder = (): void => {
    setShotReminderOpen(false);
  };

  const confirmShotReminder = (): void => {
    setShotReminderOpen(false);
    // Wait for sheet dismiss before system permission UI / Alert (iOS).
    deferPresentation(() => {
      void (async () => {
        const status = await Notifications.getPermissionsAsync().catch(() => null);
        if (!status || status.status !== 'granted') {
          const req = await Notifications.requestPermissionsAsync().catch(() => null);
          if (!req || req.status !== 'granted') {
            Alert.alert(
              'Notifications are off in iOS Settings',
              'To get reminders, allow notifications for Shotday in the iOS Settings app.',
              [
                { text: 'Not now', style: 'cancel' },
                { text: 'Open Settings', onPress: () => openSystemSettings() },
              ],
            );
            return;
          }
        }
        updateDb((prev) => ({
          ...prev,
          profile: { ...prev.profile, notificationsEnabled: true },
        }));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setComfortToast('Shot-day reminder ready');
        setTimeout(() => setComfortToast(null), 2200);
      })();
    });
  };

  const dismissComfortInsight = (): void => {
    if (!comfortInsight) return;
    if (comfortInsight.kind === 'FIRST_WEEK') {
      updateDb((prev) => ({
        ...prev,
        profile: { ...prev.profile, hasDismissedFirstWeekCalm: true },
      }));
      return;
    }
    if (comfortInsight.kind === 'FOOD_SNAP') {
      markFoodSnapHomeTipSeen();
      return;
    }
    if (comfortInsight.kind === 'FREE_FOREVER') {
      updateDb((prev) => ({
        ...prev,
        profile: { ...prev.profile, hasSeenFreeForeverTip: true },
      }));
    }
  };

  const tryFoodSnapFromHomeTip = (): void => {
    markFoodSnapHomeTipSeen();
    openFoodLog('PROTEIN', { openSnap: true });
  };

  const closeReviewPrompt = (): void => {
    const nowIso = new Date().toISOString();
    setReviewPromptOpen(false);
    updateDb((prev) => ({
      ...prev,
      reviewPrompt: {
        ...prev.reviewPrompt,
        lastDismissedAt: nowIso,
      },
    }));
  };

  const openReview = (): void => {
    const nowIso = new Date().toISOString();
    setReviewPromptOpen(false);
    updateDb((prev) => ({
      ...prev,
      reviewPrompt: {
        ...prev.reviewPrompt,
        reviewedAt: nowIso,
      },
    }));
    // Wait for soft-prompt dismiss before leaving the app (iOS modal race).
    deferPresentation(() => {
      Linking.openURL(APP_STORE_REVIEW_URL).catch(() => {
        openExternalUrl(APP_STORE_REVIEW_WEB_URL, {
          label: 'App Store review',
          fallbackHint: 'Open the App Store, find Shotday, then tap Write a Review.',
        });
      }).catch(() => {});
    });
  };

  // Weight re-ask nudge — protein target drifts as users on GLP-1 lose
  // weight, and most never re-open Settings to update it. After 60
  // days we surface a one-line banner so the target stays calibrated.
  const showWeightNudge = useMemo(() => {
    if (db.profile.weight <= 0) return false;
    if (!db.profile.weightUpdatedAt) return false;
    const updated = new Date(db.profile.weightUpdatedAt).getTime();
    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
    return today.getTime() - updated > sixtyDaysMs;
  }, [db.profile.weight, db.profile.weightUpdatedAt, today]);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top']}>
      {comfortToast ? (
        <View
          pointerEvents="none"
          style={[
            styles.comfortToast,
            {
              backgroundColor: theme.colors.primary,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Text style={[theme.typography.captionMedium, { color: '#FFFFFF', fontSize: 12 }]}>
            {comfortToast}
          </Text>
        </View>
      ) : null}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: tabBarHeight + theme.spacing.lg }}
      >
        <View style={styles.headerRow}>
          <Text style={[theme.typography.title, { color: theme.colors.text }]}>
            {greeting(today)}
          </Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => navigation.navigate('History')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="View history and calendar"
              accessibilityHint="Opens the calendar timeline and progress charts"
              style={({ pressed }) => [
                styles.headerIconButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderRadius: 999,
                  opacity: pressed ? 0.6 : 1,
                  marginRight: hasProAccess ? 8 : 0,
                },
              ]}
            >
              <Calendar size={18} color={theme.colors.text} strokeWidth={2} />
            </Pressable>
            {hasProAccess ? (
              <>
                <Pressable
                  onPress={() => setShareCardOpen(true)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Share progress card"
                  style={({ pressed }) => [
                    styles.headerIconButton,
                    {
                      backgroundColor: theme.colors.surface,
                      borderRadius: 999,
                      opacity: pressed ? 0.6 : 1,
                      marginRight: 8,
                    },
                  ]}
                >
                  <Share2 size={18} color={theme.colors.primary} strokeWidth={2} />
                </Pressable>
                <Pressable
                  onPress={openAlerts}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={
                    unreadAlerts > 0
                      ? `Open smart alerts. ${unreadAlerts} unread.`
                      : 'Open smart alerts'
                  }
                  style={({ pressed }) => [
                    styles.headerIconButton,
                    {
                      backgroundColor: theme.colors.surface,
                      borderRadius: 999,
                      opacity: pressed ? 0.6 : 1,
                    },
                  ]}
                >
                  <Bell size={18} color={theme.colors.text} strokeWidth={2} />
                  {unreadAlerts > 0 && (
                    <View
                      style={[
                        styles.alertBadge,
                        {
                          backgroundColor: theme.colors.danger,
                          borderColor: theme.colors.surface,
                        },
                      ]}
                    >
                      <Text style={styles.alertBadgeText}>
                        {unreadAlerts > 9 ? '9+' : unreadAlerts}
                      </Text>
                    </View>
                  )}
                </Pressable>
              </>
            ) : null}
          </View>
        </View>

        {showWeightNudge && (
          <Pressable
            onPress={openWeightSheet}
            accessibilityRole="button"
            accessibilityLabel="Has your weight changed? Tap to update it."
            accessibilityHint="Opens a sheet to log your current weight"
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.banner,
                  {
                    backgroundColor: theme.colors.surface,
                    borderRadius: theme.radii.md,
                    borderColor: theme.colors.border,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                    QUICK CHECK
                  </Text>
                  <Text style={[theme.typography.caption, { color: theme.colors.text, marginTop: 2 }]}>
                    Has your weight changed? Protein target depends on it.
                  </Text>
                </View>
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
                  Update {'\u203a'}
                </Text>
              </View>
            )}
          </Pressable>
        )}

        {/* ─── Cycle hero (free) ──────────────────────────────── */}
        <TroughDayRing
          state={troughDay}
          onShare={showTroughShare ? () => setTroughShareOpen(true) : undefined}
          onPress={
            troughDay.phase === 'NO_DATA'
              ? openShotLog
              : troughDay.phase === 'OVERDUE' || troughDay.phase === 'PRE_SHOT'
                ? openShotLog
                : hasProAccess
                  ? openMedicationLevels
                  : undefined
          }
        />

        {/* ─── One clear next step (everyone) ────────────────── */}
        {nextStep.action !== 'NONE' ? (
          <View style={{ marginBottom: theme.spacing.md }}>
            <Card
              accent
              onPress={() => {
                if (nextStep.action === 'SHOT') openShotLog();
                else if (nextStep.action === 'SYMPTOMS') openSymptomsLog();
                else if (nextStep.action === 'WEIGHT') openWeightSheet();
                else openFoodLog(nextStep.foodTab ?? 'PROTEIN');
              }}
              accessibilityLabel={`${nextStep.badge}. ${nextStep.headline}. ${nextStep.detail}`}
              accessibilityHint={nextStep.cta}
            >
              <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                {nextStep.badge}
              </Text>
              <Text style={[theme.typography.heading, { color: theme.colors.text, marginTop: 4 }]}>
                {nextStep.headline}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 6, lineHeight: 18 }]}>
                {nextStep.detail}
              </Text>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary, marginTop: 12 }]}>
                {nextStep.cta}
              </Text>
            </Card>
            {nextStep.action === 'FOOD' ? (
              <Pressable
                onPress={() => openFoodLog(nextStep.foodTab ?? 'PROTEIN', { openSnap: true })}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Or snap a meal on Fuel"
                style={({ pressed }) => [
                  {
                    marginTop: 10,
                    paddingVertical: 8,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  Or snap a meal on Fuel ›
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : db.injections.length > 0 ? (
          <Card style={{ marginBottom: theme.spacing.md }}>
            <Text style={[theme.typography.captionMedium, { color: theme.colors.success }]}>
              {nextStep.badge}
            </Text>
            <Text style={[theme.typography.heading, { color: theme.colors.text, marginTop: 4 }]}>
              {nextStep.headline}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 6, lineHeight: 18 }]}>
              {nextStep.detail}
            </Text>
          </Card>
        ) : null}

        {/* ─── One calm comfort insight (never stacks) ───────── */}
        {comfortInsight ? (
          <Card style={{ marginBottom: theme.spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                  {comfortInsight.badge}
                </Text>
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 4 }]}>
                  {comfortInsight.headline}
                </Text>
                <Text
                  style={[
                    theme.typography.caption,
                    { color: theme.colors.textMuted, marginTop: 6, lineHeight: 18 },
                  ]}
                >
                  {comfortInsight.detail}
                </Text>
                {comfortInsight.kind === 'FOOD_SNAP' && comfortInsight.cta ? (
                  <Pressable
                    onPress={tryFoodSnapFromHomeTip}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={comfortInsight.cta}
                    style={({ pressed }) => [{ marginTop: 10, opacity: pressed ? 0.6 : 1 }]}
                  >
                    <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                      {comfortInsight.cta}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {comfortInsight.dismissible ? (
                <Pressable
                  onPress={dismissComfortInsight}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss tip"
                  style={({ pressed }) => [{ marginLeft: 8, opacity: pressed ? 0.5 : 1 }]}
                >
                  <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                    Got it
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </Card>
        ) : null}

        {/* ─── Dose + weight (always 1 tap) ───────────────────── */}
        <View style={styles.treatmentStrip}>
          <Pressable
            onPress={openDoseLadder}
            accessibilityRole="button"
            accessibilityLabel={`Current dose: ${medName} ${doseChip}. Opens dose screen.`}
            style={({ pressed }) => [
              styles.treatmentChip,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
                marginRight: 8,
              },
            ]}
          >
            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
              DOSE
            </Text>
            <Text
              style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 2 }]}
              numberOfLines={1}
            >
              {medName} · {doseChip}
            </Text>
          </Pressable>
          <Pressable
            onPress={openWeightSheet}
            accessibilityRole="button"
            accessibilityLabel={`Weight: ${weightChip}. Tap to update.`}
            style={({ pressed }) => [
              styles.treatmentChip,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
              WEIGHT
            </Text>
            <Text
              style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 2 }]}
              numberOfLines={1}
            >
              {weightChip}
            </Text>
          </Pressable>
        </View>

        {/* ─── Pro: one compact insights strip (levels via trough) ─── */}
        {hasProAccess && db.injections.length > 0 ? (
          <View
            style={[
              styles.insightsStrip,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radii.md,
                marginBottom: theme.spacing.md,
              },
            ]}
          >
            <Pressable
              onPress={openMedicationLevels}
              accessibilityRole="button"
              accessibilityLabel={`Active level: ${activeLevel.currentActiveMg} mg. ${activeLevel.headline}.`}
              accessibilityHint="Opens the active level curve"
              style={({ pressed }) => [styles.insightsHalf, { opacity: pressed ? 0.75 : 1 }]}
            >
              <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                ACTIVE
              </Text>
              <Text
                style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 2 }]}
                numberOfLines={1}
              >
                {activeLevel.currentActiveMg > 0
                  ? `${activeLevel.currentActiveMg} mg ›`
                  : 'View curve ›'}
              </Text>
            </Pressable>
            <View style={[styles.insightsDivider, { backgroundColor: theme.colors.border }]} />
            <Pressable
              onPress={openWeeklyProgress}
              accessibilityRole="button"
              accessibilityLabel={`Weekly progress. ${weeklyProgress.takeaway}`}
              accessibilityHint="Opens the weekly progress screen"
              style={({ pressed }) => [styles.insightsHalf, { opacity: pressed ? 0.75 : 1 }]}
            >
              <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                WEEKLY
              </Text>
              <Text
                style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 2 }]}
                numberOfLines={1}
              >
                {weightMilestone.status === 'ACTIVE'
                  ? `−${weightMilestone.totalLost} ${weightMilestone.unit} ›`
                  : 'Progress ›'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* ─── Fuel gauges + 1-tap adds ───────────────────────── */}
        <Card
          style={{ marginBottom: theme.spacing.md }}
          accessibilityLabel={`Daily fuel. Protein: ${Math.round(proteinTodayG)} of ${proteinTarget} grams. Water: ${isMetric ? waterToday.ml.toLocaleString() : waterToday.oz} of ${isMetric ? targetWaterMl.toLocaleString() : targetWaterOz} ${isMetric ? 'ml' : 'oz'}.`}
        >
          <Text style={[theme.typography.captionMedium, { color: theme.colors.primary, marginBottom: 4 }]}>
            PROTEIN & WATER
          </Text>
          <Text
            style={[
              theme.typography.caption,
              { color: theme.colors.textMuted, marginBottom: 12, lineHeight: 18 },
            ]}
          >
            {todayHasKcal
              ? `Today · ${Math.round(caloriesToday).toLocaleString()} calories · ${Math.round(proteinTodayG)}g protein`
              : db.profile.hasSeenFoodSnapHomeTip
                ? `Today · ${Math.round(proteinTodayG)}g protein`
                : `Today · ${Math.round(proteinTodayG)}g protein — Snap a meal on Fuel for calorie estimates`}
          </Text>

          <Pressable
            onPress={() => {
              if (proteinTarget > 0) openFoodLog('PROTEIN');
              else openWeightSheet();
            }}
            style={{ marginBottom: 14 }}
            accessibilityRole="button"
            accessibilityLabel={
              proteinTarget > 0
                ? `Protein today: ${Math.round(proteinTodayG)} of ${proteinTarget} grams.`
                : 'Protein log. No target set yet. Tap to set weight.'
            }
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                Protein
              </Text>
              {proteinTarget > 0 ? (
                <Text style={[theme.typography.captionMedium, { color: theme.colors.text }]}>
                  {Math.round(proteinTodayG)} / {proteinTarget} g
                </Text>
              ) : (
                <Text style={[theme.typography.caption, { color: theme.colors.primary }]}>
                  Set target ›
                </Text>
              )}
            </View>
            {proteinTarget > 0 ? (
              <View style={[styles.gaugeBar, { backgroundColor: theme.colors.surfaceMuted, marginTop: 6 }]}>
                <View
                  style={{
                    width: `${Math.min(100, proteinPct * 100)}%`,
                    height: '100%',
                    backgroundColor: proteinPct >= 1 ? theme.colors.success : theme.colors.primary,
                    borderRadius: 4,
                  }}
                />
              </View>
            ) : (
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                Add weight to calculate your daily target.
              </Text>
            )}
          </Pressable>

          <Pressable
            onPress={() => openFoodLog('WATER')}
            accessibilityRole="button"
            accessibilityLabel={`Water today: ${isMetric ? waterToday.ml.toLocaleString() : waterToday.oz} of ${isMetric ? targetWaterMl.toLocaleString() : targetWaterOz} ${isMetric ? 'ml' : 'oz'}.`}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                Water
              </Text>
              <Text style={[theme.typography.captionMedium, { color: theme.colors.text }]}>
                {isMetric ? waterToday.ml.toLocaleString() : waterToday.oz} / {isMetric ? targetWaterMl.toLocaleString() : targetWaterOz}{' '}
                {isMetric ? 'ml' : 'oz'}
              </Text>
            </View>
            <View style={[styles.gaugeBar, { backgroundColor: theme.colors.surfaceMuted, marginTop: 6 }]}>
              <View
                style={{
                  width: `${Math.min(100, waterPct * 100)}%`,
                  height: '100%',
                  backgroundColor: waterPct >= 1 ? theme.colors.success : theme.colors.primary,
                  borderRadius: 4,
                }}
              />
            </View>
          </Pressable>

          <View style={{ marginTop: 14 }}>
            <QuickLogMicroBar
              onAddWaterOz={handleAddQuickWater}
              onAddProteinGrams={handleAddQuickProtein}
              onOpenSymptoms={openSymptomsLog}
              isMetric={isMetric}
              showSymptoms={false}
              onToast={(msg) => {
                setComfortToast(msg);
                setTimeout(() => setComfortToast(null), 2200);
              }}
            />
          </View>
        </Card>

        {/* ─── Optional Pro — after core logging, never first ─── */}
        {!hasProAccess && db.injections.length > 0 ? (
          <Card
            style={{ marginBottom: theme.spacing.md }}
            onPress={() => navigation.navigate('Paywall')}
            accessibilityLabel={`Optional Shotday Pro. 7-day free trial, then ${PRO_PRICE_SUMMARY} via Apple.`}
          >
            <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
              OPTIONAL · PRO
            </Text>
            <Text style={[theme.typography.heading, { color: theme.colors.text, marginTop: 4 }]}>
              Want weekly insights & unlimited Food Snap?
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 6, lineHeight: 18 }]}>
              7-day free trial, then {PRO_PRICE_SUMMARY} via Apple. Logging stays free.
            </Text>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary, marginTop: 12 }]}>
              Start 7-day free trial ›
            </Text>
          </Card>
        ) : null}

        <View style={styles.disclaimerBox}>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, textAlign: 'center', fontSize: 10, lineHeight: 15 }]}>
            For educational and habit-tracking reference only. Not medical advice — follow your clinician.
          </Text>
        </View>
      </ScrollView>
      <AddWeightSheet
        visible={weightSheetOpen}
        initialWeight={db.profile.weight}
        initialUnit={db.profile.weightUnit}
        onClose={() => setWeightSheetOpen(false)}
        onSave={(weight, unit, note) => {
          const nowIso = new Date().toISOString();
          updateDb((prev) => ({
            ...prev,
            profile: {
              ...prev.profile,
              weight,
              weightUnit: unit,
              weightUpdatedAt: nowIso,
            },
            weightEntries: [
              ...prev.weightEntries,
              {
                id: `weight-${Date.now()}`,
                loggedAt: nowIso,
                weight,
                unit,
                note: note ?? 'Weekly check-in',
              },
            ],
          }));
          setWeightSheetOpen(false);
        }}
      />
      <SmartAlertsSheet
        visible={alertsOpen}
        alerts={smartAlerts}
        onClose={() => setAlertsOpen(false)}
        onAction={onAlertAction}
      />
      <ShareableProgressCard
        visible={shareCardOpen}
        db={db}
        onClose={() => setShareCardOpen(false)}
      />
      <TroughDayShareCard
        visible={troughShareOpen}
        state={troughDay}
        onClose={() => setTroughShareOpen(false)}
      />
      <SoftReviewPromptSheet
        visible={reviewPromptOpen}
        onLater={closeReviewPrompt}
        onReview={openReview}
      />
      <FirstShotTrialSheet
        visible={firstShotTrialOpen}
        onNotNow={dismissFirstShotTrial}
        onStartTrial={startFirstShotTrial}
      />
      <ShotReminderSheet
        visible={shotReminderOpen}
        shotDayLabel={SHOT_DAY_FULL[db.profile.shotDay] ?? 'shot day'}
        notificationsEnabled={db.profile.notificationsEnabled}
        onNotNow={dismissShotReminder}
        onConfirm={confirmShotReminder}
      />
    </SafeAreaView>
  );
}

function greeting(now: Date): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function prettyDrug(d: string): string {
  switch (d) {
    case 'OZEMPIC':
      return 'Ozempic';
    case 'WEGOVY':
      return 'Wegovy';
    case 'MOUNJARO':
      return 'Mounjaro';
    case 'ZEPBOUND':
      return 'Zepbound';
    case 'OTHER':
      return 'Medication';
    default:
      return d;
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  comfortToast: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    zIndex: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: '90%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  alertBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 11,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  treatmentStrip: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  treatmentChip: {
    flex: 1,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  insightsStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  insightsHalf: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  insightsDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  gaugeBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  disclaimerBox: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 4,
    marginBottom: 16,
  },
});
