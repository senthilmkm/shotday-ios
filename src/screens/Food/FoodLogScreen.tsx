import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Trash2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddWeightSheet } from '../../components/AddWeightSheet';
import { Button } from '../../components/Button';
import { CalorieWeekBars } from '../../components/CalorieWeekBars';
import { FieldGuide } from '../../components/FieldGuide';
import { FoodSnapAIConsentModal } from '../../components/FoodSnapAIConsentModal';
import { FoodSnapAnalyzingModal } from '../../components/FoodSnapAnalyzingModal';
import { padKeyboardProps, textKeyboardProps } from '../../components/KeyboardDoneBar';
import { NOT_MEDICAL_ADVICE_SHORT } from '../../copy/disclaimers';
import {
  avgCaloriesOnLoggedDays,
  calorieGoalProgress,
  calorieSeriesLastDays,
  caloriesForDay,
  dayHasLoggedCalories,
} from '../../domain/foodCalories';
import {
  avgFiberOnLoggedDays,
  buildFiberOnlyEntry,
  dayHasLoggedFiber,
  fiberForDay,
  fiberGoalProgress,
  fiberSeriesLastDays,
} from '../../domain/foodFiber';
import {
  buildCustomEntry,
  buildPresetEntry,
  entriesForDay,
  FOOD_PRESETS,
  totalProteinForDay,
  type FoodPreset,
} from '../../domain/food';
import { proteinTargetGrams } from '../../domain/protein';
import {
  buildWaterEntry,
  entriesForDay as waterEntriesForDay,
  mlToOz,
  ozToMl,
  totalWaterForDay,
  WATER_PRESETS,
  waterProgress,
  waterTargetMl,
  waterTargetOz,
  type WaterPreset,
} from '../../domain/water';
import { useBottomSafePad } from '../../hooks/useBottomSafePad';
import { getDeviceCheckToken } from '../../foodSnap/deviceCheckToken';
import { analyzeFoodSnap } from '../../foodSnap/foodSnapAnalyzeClient';
import { setFoodSnapFlowActive } from '../../foodSnap/foodSnapFlowSession';
import { getRcAppUserId } from '../../foodSnap/getRcAppUserId';
import {
  foodEntryFromSnapReview,
  reviewFieldsFromSnap,
} from '../../foodSnap/mapFoodSnapResult';
import { prepareSnapImage } from '../../foodSnap/prepareSnapImage';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { useTheme } from '../../theme/ThemeProvider';
import type { MainTabsParamList } from '../../navigation/MainTabs';
import type { FoodEntry, WaterEntry } from '../../types/domain';
import { deferPresentation } from '../../utils/deferPresentation';
import { parseLocaleNumber } from '../../utils/parseLocaleNumber';
import { openSystemSettings } from '../../utils/openExternalUrl';
import { queueComfortToast } from '../../utils/comfortToast';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../../navigation/AppNavigator';

type FoodLogRouteProp = RouteProp<MainTabsParamList, 'Food'>;
type FoodNav = BottomTabNavigationProp<MainTabsParamList, 'Food'>;

export function FoodLogScreen(): React.ReactElement {
  const theme = useTheme();
  const route = useRoute<FoodLogRouteProp>();
  const navigation = useNavigation<FoodNav>();
  const tabBarHeight = useBottomTabBarHeight();
  const sheetBottomPad = useBottomSafePad(20);
  const { db, updateDb } = useShotdayDb();
  const now = new Date();

  const [activeTab, setActiveTab] = useState<'PROTEIN' | 'WATER'>('PROTEIN');
  const [justLogged, setJustLogged] = useState<'PROTEIN' | 'WATER' | null>(null);
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [savingSnap, setSavingSnap] = useState(false);
  /** Session-only meal photo for Review (never persisted). */
  const [reviewImageUri, setReviewImageUri] = useState<string | null>(null);
  /** Shown behind Estimating… while analyze runs. */
  const [pendingSnapUri, setPendingSnapUri] = useState<string | null>(null);
  /** Tier from last successful estimate — used to warn free users before Discard. */
  const [reviewTier, setReviewTier] = useState<'free' | 'trial' | 'pro' | null>(null);
  const [reviewName, setReviewName] = useState('');
  const [reviewCalories, setReviewCalories] = useState('');
  const [reviewProtein, setReviewProtein] = useState('');
  const [reviewCarbs, setReviewCarbs] = useState('');
  const [reviewFat, setReviewFat] = useState('');
  const [reviewFiber, setReviewFiber] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [confirmDiscardSnap, setConfirmDiscardSnap] = useState(false);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  /** Cancel handle for deferred consent → ActionSheet / analyzing → review handoffs. */
  const cancelDeferredPresentationRef = useRef<(() => void) | null>(null);

  const stackNav = useNavigation<NativeStackNavigationProp<AppStackParamList>>();

  useEffect(() => {
    if (!route.params?.initialTab) return;
    setActiveTab(route.params.initialTab);
    // Clear so a later Home tap with the same tab re-fires (e.g. Water → Protein).
    navigation.setParams({ initialTab: undefined });
  }, [route.params?.initialTab, navigation]);

  useEffect(() => {
    if (!route.params?.openSnap) return;
    // Clear param inside deferred open — clearing first cancels via effect cleanup.
    return deferPresentation(() => {
      navigation.setParams({ openSnap: undefined });
      openFoodSnap();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open once per param
  }, [route.params?.openSnap]);

  useEffect(() => {
    setFoodSnapFlowActive(consentOpen || chooserOpen || picking || analyzing || reviewOpen);
    return () => setFoodSnapFlowActive(false);
  }, [consentOpen, chooserOpen, picking, analyzing, reviewOpen]);

  useEffect(() => {
    return () => {
      cancelDeferredPresentationRef.current?.();
      cancelDeferredPresentationRef.current = null;
    };
  }, []);

  const todayKcal = useMemo(() => caloriesForDay(db.foods, now), [db.foods, now]);
  const todayHasKcal = useMemo(() => dayHasLoggedCalories(db.foods, now), [db.foods, now]);
  const calorieGoal = db.profile.dailyCalorieGoalKcal ?? null;
  const calorieProgress = useMemo(
    () => (todayHasKcal ? calorieGoalProgress(todayKcal, calorieGoal) : calorieGoalProgress(0, calorieGoal)),
    [todayHasKcal, todayKcal, calorieGoal],
  );
  const todayFiberG = useMemo(() => fiberForDay(db.foods, now), [db.foods, now]);
  const todayHasFiber = useMemo(() => dayHasLoggedFiber(db.foods, now), [db.foods, now]);
  const fiberGoal = db.profile.dailyFiberGoalG ?? null;
  const fiberProgress = useMemo(
    () =>
      todayHasFiber
        ? fiberGoalProgress(todayFiberG, fiberGoal)
        : fiberGoalProgress(0, fiberGoal),
    [todayHasFiber, todayFiberG, fiberGoal],
  );
  const weekSeries = useMemo(() => calorieSeriesLastDays(db.foods, now, 7), [db.foods, now]);
  const weekAvg = useMemo(() => avgCaloriesOnLoggedDays(db.foods, now, 7), [db.foods, now]);
  const weekAvgLabel =
    weekAvg != null ? `Avg ${Math.round(weekAvg)} on logged days` : null;
  const weekFiberSeries = useMemo(() => fiberSeriesLastDays(db.foods, now, 7), [db.foods, now]);
  const weekFiberAvg = useMemo(() => avgFiberOnLoggedDays(db.foods, now, 7), [db.foods, now]);
  const weekFiberAvgLabel =
    weekFiberAvg != null ? `Avg ${Math.round(weekFiberAvg)} g on logged days` : null;
  const hasAnyWeekKcal = weekSeries.some((p) => p.hasKcal);
  const hasAnyWeekFiber = weekFiberSeries.some((p) => p.hasFiber);
  const hasAnyRecentFiber = useMemo(
    () => fiberSeriesLastDays(db.foods, now, 14).some((p) => p.hasFiber),
    [db.foods, now],
  );
  const showWeekBars = hasAnyWeekKcal || hasAnyWeekFiber;
  const showFuelChartsLink = hasAnyWeekKcal || hasAnyRecentFiber;

  const openFoodSnap = (): void => {
    // Soft-reset stuck chooser / deferred handoff so Snap never stays dead
    // after a missed ActionSheet callback.
    if (chooserOpen) setChooserOpen(false);
    if (cancelDeferredPresentationRef.current) {
      cancelDeferredPresentationRef.current();
      cancelDeferredPresentationRef.current = null;
    }
    if (analyzing || picking || reviewOpen || savingSnap || consentOpen) {
      return;
    }
    if (db.profile.hasConsentedAiMealAnalysis !== true) {
      setConsentOpen(true);
      return;
    }
    showSnapChooser();
  };

  const scheduleAfterModal = (fn: () => void): void => {
    cancelDeferredPresentationRef.current?.();
    cancelDeferredPresentationRef.current = deferPresentation(() => {
      cancelDeferredPresentationRef.current = null;
      fn();
    });
  };

  const showPermissionHelp = (kind: 'camera' | 'library'): void => {
    Alert.alert(
      kind === 'camera' ? 'Camera access needed' : 'Photo access needed',
      kind === 'camera'
        ? 'Turn on camera access in iPhone Settings to snap a meal — or choose a photo from your library.'
        : 'Turn on photo access in iPhone Settings to choose a meal photo — or use the camera.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => openSystemSettings() },
      ],
    );
  };

  const showSnapChooser = (): void => {
    setChooserOpen(true);
    const pick = async (fromCamera: boolean): Promise<void> => {
      setChooserOpen(false);
      setPicking(true);
      try {
        if (fromCamera) {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            showPermissionHelp('camera');
            return;
          }
        } else {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            showPermissionHelp('library');
            return;
          }
        }
        const result = fromCamera
          ? await ImagePicker.launchCameraAsync({
              quality: 0.7,
              base64: true,
              exif: false,
            })
          : await ImagePicker.launchImageLibraryAsync({
              quality: 0.7,
              base64: true,
              exif: false,
              mediaTypes: ['images'],
            });
        if (result.canceled || !result.assets?.[0]) return;
        const asset = result.assets[0];
        const prepared = await prepareSnapImage({
          uri: asset.uri,
          base64: asset.base64,
          width: asset.width,
          height: asset.height,
        });
        if (!prepared.ok) {
          Alert.alert(
            prepared.reason === 'TOO_LARGE' ? 'Photo too large' : 'Couldn’t read photo',
            prepared.reason === 'TOO_LARGE'
              ? 'Try again closer or with a smaller photo — or log protein by hand.'
              : 'Try another photo or log protein by hand.',
          );
          return;
        }
        setPendingSnapUri(asset.uri);
        await runAnalyze(prepared.base64, asset.uri);
      } catch {
        Alert.alert(
          fromCamera ? 'Couldn’t open camera' : 'Couldn’t open photo library',
          'Try again or log protein by hand.',
        );
      } finally {
        setPicking(false);
      }
    };

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Take photo', 'Choose from library'],
          cancelButtonIndex: 0,
        },
        (idx) => {
          if (idx === 1) void pick(true);
          else if (idx === 2) void pick(false);
          else setChooserOpen(false);
        },
      );
    } else {
      Alert.alert('Food Snap', 'Estimate calories, protein, carbs, fat, and fiber from a meal photo', [
        { text: 'Cancel', style: 'cancel', onPress: () => setChooserOpen(false) },
        { text: 'Take photo', onPress: () => void pick(true) },
        { text: 'Choose from library', onPress: () => void pick(false) },
      ]);
    }
  };

  const clearSnapReviewDraft = (): void => {
    setReviewOpen(false);
    setReviewTier(null);
    setReviewImageUri(null);
    setPendingSnapUri(null);
    setReviewError(null);
    setConfirmDiscardSnap(false);
  };

  const cancelAnalyze = (): void => {
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    cancelDeferredPresentationRef.current?.();
    cancelDeferredPresentationRef.current = null;
    setAnalyzing(false);
    setPendingSnapUri(null);
  };

  const runAnalyze = async (imageBase64: string, imageUri: string): Promise<void> => {
    if (analyzing) return;
    analyzeAbortRef.current?.abort();
    const abort = new AbortController();
    analyzeAbortRef.current = abort;
    setAnalyzing(true);
    try {
      let snapUserId = db.profile.snapUserId ?? null;
      if (!snapUserId) {
        snapUserId = `snap-${Date.now().toString(36)}`;
        updateDb((prev) => ({
          ...prev,
          profile: { ...prev.profile, snapUserId },
        }));
      }
      const [deviceCheckToken, rcAppUserId] = await Promise.all([
        getDeviceCheckToken(),
        getRcAppUserId(snapUserId),
      ]);
      if (abort.signal.aborted) return;
      const result = await analyzeFoodSnap({
        imageBase64,
        deviceCheckToken,
        rcAppUserId,
        snapUserId,
        appVersion: Constants.expoConfig?.version ?? '1.1.0',
        signal: abort.signal,
      });
      if (abort.signal.aborted) return;
      if (!result.ok) {
        setPendingSnapUri(null);
        // User Cancel — quiet exit, no error alert.
        if (
          result.code === 'NETWORK' &&
          result.message.toLowerCase().includes('cancelled')
        ) {
          return;
        }
        // Close Analyzing first (finally), then alert — Modal+Alert same tick drops on iOS.
        if (result.code === 'QUOTA_EXCEEDED' || result.upgrade) {
          scheduleAfterModal(() => {
            Alert.alert('Free Food Snap used', result.message, [
              { text: 'Not now', style: 'cancel' },
              {
                text: 'See Pro',
                onPress: () =>
                  deferPresentation(() => {
                    stackNav.navigate('Paywall');
                  }),
              },
            ]);
          });
          return;
        }
        if (result.code === 'ABUSE_LIMIT') {
          scheduleAfterModal(() => {
            Alert.alert('Daily limit reached', result.message);
          });
          return;
        }
        if (result.code === 'DEVICE_CHECK_FAILED') {
          scheduleAfterModal(() => {
            Alert.alert(
              'Couldn’t verify this iPhone',
              __DEV__
                ? 'Food Snap needs a real iPhone with a TestFlight / App Store build (not Simulator or Expo Go). Try again on your phone, or log protein by hand.'
                : 'We couldn’t verify this iPhone for Food Snap. Try again, or log protein by hand.',
            );
          });
          return;
        }
        if (result.code === 'TEMP_UNAVAILABLE') {
          scheduleAfterModal(() => {
            Alert.alert(
              'Food Snap unavailable',
              friendlySnapError(result.message) ||
                'Try again in a moment, or log protein by hand.',
            );
          });
          return;
        }
        if (result.code === 'NETWORK') {
          scheduleAfterModal(() => {
            const timedOut = result.message.toLowerCase().includes('too long');
            Alert.alert(
              timedOut ? 'Timed out' : 'No connection',
              friendlySnapError(result.message),
            );
          });
          return;
        }
        if (result.code === 'IMAGE_TOO_LARGE') {
          scheduleAfterModal(() => {
            Alert.alert(
              'Photo too large',
              friendlySnapError(result.message) ||
                'Try a closer photo, or log protein by hand.',
            );
          });
          return;
        }
        if (__DEV__) {
          console.warn('[FoodSnap] estimate failed', result.code, result.message, result.request_id);
        }
        scheduleAfterModal(() => {
          Alert.alert(
            'Couldn’t estimate',
            friendlySnapError(result.message) ||
              'Try again or log protein by hand.',
          );
        });
        return;
      }
      const fields = reviewFieldsFromSnap(result.data);
      setReviewTier(result.tier);
      setReviewImageUri(imageUri);
      setPendingSnapUri(null);
      setReviewName(fields.name);
      setReviewCalories(fields.calories);
      setReviewProtein(fields.protein);
      setReviewCarbs(fields.carbs);
      setReviewFat(fields.fat);
      setReviewFiber(fields.fiber);
      setReviewError(null);
      setConfirmDiscardSnap(false);
      // Wait for Analyzing fade to finish before opening Review pageSheet.
      scheduleAfterModal(() => {
        setReviewOpen(true);
      });
    } finally {
      if (analyzeAbortRef.current === abort) {
        analyzeAbortRef.current = null;
      }
      setAnalyzing(false);
    }
  };

  const saveSnapReview = (): void => {
    if (savingSnap) return;
    setSavingSnap(true);
    try {
      const mapped = foodEntryFromSnapReview({
        id: `snap-${Date.now()}`,
        loggedAt: new Date().toISOString(),
        name: reviewName,
        calories: reviewCalories,
        protein: reviewProtein,
        carbs: reviewCarbs,
        fat: reviewFat,
        fiber: reviewFiber,
      });
      if ('error' in mapped) {
        setReviewError(mapped.error);
        setConfirmDiscardSnap(false);
        return;
      }
      setReviewError(null);
      updateDb((prev) => ({ ...prev, foods: [...prev.foods, mapped] }));
      clearSnapReviewDraft();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      queueComfortToast('Meal saved to Fuel');
    } finally {
      setSavingSnap(false);
    }
  };

  const discardSnapReview = (): void => {
    if (savingSnap) return;
    if (reviewTier === 'free' && !confirmDiscardSnap) {
      setConfirmDiscardSnap(true);
      setReviewError(null);
      return;
    }
    clearSnapReviewDraft();
  };

  // Protein state & logic
  const [customProteinOpen, setCustomProteinOpen] = useState(false);
  const [customProteinName, setCustomProteinName] = useState('');
  const [customProteinGrams, setCustomProteinGrams] = useState('');
  const [customProteinFiber, setCustomProteinFiber] = useState('');
  const [customProteinError, setCustomProteinError] = useState<string | null>(null);
  const [fiberLogOpen, setFiberLogOpen] = useState(false);
  const [fiberLogGrams, setFiberLogGrams] = useState('');
  const [fiberLogError, setFiberLogError] = useState<string | null>(null);
  const [customWaterError, setCustomWaterError] = useState<string | null>(null);

  const proteinTarget = useMemo(() => {
    if (db.profile.weight <= 0) return 0;
    try {
      return proteinTargetGrams(db.profile.weight, db.profile.weightUnit);
    } catch {
      return 0;
    }
  }, [db.profile.weight, db.profile.weightUnit]);

  const todayFoodEntries = useMemo(() => entriesForDay(db.foods, now), [db.foods, now]);
  const todayProteinTotal = useMemo(() => totalProteinForDay(db.foods, now), [db.foods, now]);
  const proteinPct = proteinTarget > 0 ? Math.min(1, todayProteinTotal / proteinTarget) : 0;

  // Water state & logic
  const [customWaterOpen, setCustomWaterOpen] = useState(false);
  const [customWaterAmount, setCustomWaterAmount] = useState('');
  const [customWaterLabel, setCustomWaterLabel] = useState('');

  const isMetric = db.profile.weightUnit === 'KG';
  const targetWaterOz = useMemo(
    () => waterTargetOz(db.profile.weight, db.profile.weightUnit),
    [db.profile.weight, db.profile.weightUnit],
  );
  const targetWaterMl = useMemo(
    () => waterTargetMl(db.profile.weight, db.profile.weightUnit),
    [db.profile.weight, db.profile.weightUnit],
  );

  const todayWaterEntries = useMemo(
    () => waterEntriesForDay(db.waterEntries ?? [], now),
    [db.waterEntries, now],
  );
  const todayWaterTotal = useMemo(
    () => totalWaterForDay(db.waterEntries ?? [], now),
    [db.waterEntries, now],
  );
  const waterPct = Math.min(1, waterProgress(todayWaterTotal.oz, targetWaterOz));

  // Protein handlers
  const onProteinPreset = (preset: FoodPreset): void => {
    const entry = buildPresetEntry(preset, new Date());
    updateDb((prev) => ({ ...prev, foods: [entry, ...prev.foods] }));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setJustLogged('PROTEIN');
  };

  const onSaveCustomProtein = (): void => {
    const grams = parseLocaleNumber(customProteinGrams);
    if (!Number.isFinite(grams) || grams <= 0) {
      setCustomProteinError('Enter a positive protein amount so Fuel can track today’s total.');
      return;
    }
    const fiberRaw = customProteinFiber.trim();
    let fiberGrams: number | null = null;
    if (fiberRaw.length > 0) {
      const f = parseLocaleNumber(fiberRaw);
      if (!Number.isFinite(f) || f < 0) {
        setCustomProteinError('Fiber must be 0 or more, or leave it blank.');
        return;
      }
      fiberGrams = f;
    }
    try {
      const entry = buildCustomEntry(customProteinName, grams, new Date(), { fiberGrams });
      updateDb((prev) => ({ ...prev, foods: [entry, ...prev.foods] }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setCustomProteinOpen(false);
      setCustomProteinName('');
      setCustomProteinGrams('');
      setCustomProteinFiber('');
      setCustomProteinError(null);
      setJustLogged('PROTEIN');
    } catch {
      setCustomProteinError('Enter a positive protein gram count.');
    }
  };

  const onSaveFiberOnly = (): void => {
    const grams = parseLocaleNumber(fiberLogGrams);
    if (!Number.isFinite(grams) || grams <= 0) {
      setFiberLogError('Enter a positive fiber amount in grams.');
      return;
    }
    try {
      const entry = buildFiberOnlyEntry(grams, new Date());
      updateDb((prev) => ({ ...prev, foods: [entry, ...prev.foods] }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setFiberLogOpen(false);
      setFiberLogGrams('');
      setFiberLogError(null);
      queueComfortToast('Fiber logged');
    } catch {
      setFiberLogError('Enter a positive fiber amount in grams.');
    }
  };

  const removeFoodEntry = (entry: FoodEntry): void => {
    const detailParts: string[] = [];
    if (entry.proteinGrams > 0) detailParts.push(`+${entry.proteinGrams} g protein`);
    if (entry.fiberGrams != null && Number.isFinite(entry.fiberGrams)) {
      detailParts.push(`+${Math.round(entry.fiberGrams)} g fiber`);
    }
    if (entry.calories != null && Number.isFinite(entry.calories)) {
      detailParts.push(`+${Math.round(entry.calories)} kcal`);
    }
    const detail =
      detailParts.length > 0 ? `${entry.name} (${detailParts.join(' · ')})` : entry.name;
    Alert.alert('Delete entry?', detail, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          updateDb((prev) => ({ ...prev, foods: prev.foods.filter((f) => f.id !== entry.id) }));
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        },
      },
    ]);
  };

  // Water handlers
  const onWaterPreset = (preset: WaterPreset): void => {
    // Metric UI shows amountMl — persist the matching ml volume (not the oz twin).
    const amountOz = isMetric ? mlToOz(preset.amountMl) : preset.amountOz;
    const label = isMetric ? `${preset.name} (${preset.amountMl} ml)` : `${preset.name} (${preset.amountOz} oz)`;
    const entry = buildWaterEntry(amountOz, label, new Date());
    updateDb((prev) => ({
      ...prev,
      waterEntries: [entry, ...(prev.waterEntries ?? [])],
    }));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setJustLogged('WATER');
  };

  const onSaveCustomWater = (): void => {
    const rawVal = parseLocaleNumber(customWaterAmount);
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      setCustomWaterError(
        `Enter a positive ${isMetric ? 'ml' : 'oz'} amount so hydration tracking stays accurate.`,
      );
      return;
    }
    const amountOz = isMetric ? mlToOz(rawVal) : rawVal;
    try {
      const displayLabel = customWaterLabel.trim()
        ? customWaterLabel.trim()
        : isMetric
          ? `Custom (${Math.round(rawVal)} ml)`
          : `Custom (${Math.round(rawVal * 10) / 10} oz)`;

      const entry = buildWaterEntry(amountOz, displayLabel, new Date());
      updateDb((prev) => ({
        ...prev,
        waterEntries: [entry, ...(prev.waterEntries ?? [])],
      }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setCustomWaterOpen(false);
      setCustomWaterAmount('');
      setCustomWaterLabel('');
      setCustomWaterError(null);
      setJustLogged('WATER');
    } catch {
      setCustomWaterError('Enter a positive water amount.');
    }
  };

  const nextAfterLog =
    justLogged === 'PROTEIN' && todayWaterEntries.length === 0
      ? {
          label: 'Protein logged — you’re on track. Next: water ›',
          go: () => {
            setActiveTab('WATER');
            setJustLogged(null);
          },
        }
      : justLogged === 'WATER' && todayFoodEntries.length === 0
        ? {
            label: 'Water logged — nice. Next: protein ›',
            go: () => {
              setActiveTab('PROTEIN');
              setJustLogged(null);
            },
          }
        : justLogged
          ? {
              label: 'Fuel logged — back to Home ›',
              go: () => {
                setJustLogged(null);
                queueComfortToast('Fuel logged — you’re on track for today');
                navigation.navigate('Home');
              },
            }
          : null;

  const removeWaterEntry = (entry: WaterEntry): void => {
    const displayAmount = isMetric ? `${ozToMl(entry.amountOz)} ml` : `${entry.amountOz} oz`;
    Alert.alert('Remove water entry?', `${entry.label ?? 'Water'} (+${displayAmount})`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          updateDb((prev) => ({
            ...prev,
            waterEntries: (prev.waterEntries ?? []).filter((w) => w.id !== entry.id),
          }));
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: tabBarHeight + theme.spacing.lg }}
      >
        {/* ─── Screen Title Header ────────────────────── */}
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[theme.typography.title, { color: theme.colors.text }]}>Daily Fuel</Text>
            <Text
              style={[
                theme.typography.caption,
                { color: theme.colors.textMuted, marginTop: 4 },
              ]}
            >
              Protein first. Calories and fiber stay in view when you log them.
            </Text>
          </View>
          <Pressable
            onPress={openFoodSnap}
            accessibilityRole="button"
            accessibilityLabel="Snap a meal photo"
            accessibilityHint="Estimates calories, protein, carbs, fat, and fiber from a meal photo"
            hitSlop={8}
            style={({ pressed }) => [
              styles.snapBtn,
              {
                backgroundColor: theme.colors.primary,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Camera size={16} color="#fff" strokeWidth={2.4} />
            <Text style={[theme.typography.captionMedium, { color: '#fff', marginLeft: 6 }]}>
              Snap
            </Text>
          </Pressable>
        </View>
        <Text
          style={[
            theme.typography.captionMedium,
            { color: theme.colors.textMuted, marginTop: 10, marginBottom: 16 },
          ]}
        >
          {[
            `${Math.round(totalProteinForDay(db.foods, now))} g protein`,
            todayHasKcal ? `${Math.round(todayKcal).toLocaleString()} kcal` : null,
            todayHasFiber ? `${Math.round(todayFiberG)} g fiber` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>

        {/* ─── Segmented Switcher (Comfortable Position) ── */}
        <View style={[styles.segmentedWrapper, { backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radii.lg }]}>
          <Pressable
            onPress={() => {
              setActiveTab('PROTEIN');
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === 'PROTEIN' }}
            accessibilityLabel="Protein tracker tab"
            style={[
              styles.segmentButton,
              activeTab === 'PROTEIN' && [
                styles.segmentButtonActive,
                { backgroundColor: theme.colors.surface, shadowColor: '#000' },
              ],
            ]}
          >
            <Text
              style={[
                theme.typography.captionMedium,
                {
                  color: activeTab === 'PROTEIN' ? theme.colors.text : theme.colors.textMuted,
                  fontWeight: activeTab === 'PROTEIN' ? '700' : '500',
                },
              ]}
            >
              Protein
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setActiveTab('WATER');
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === 'WATER' }}
            accessibilityLabel="Water hydration tracker tab"
            style={[
              styles.segmentButton,
              activeTab === 'WATER' && [
                styles.segmentButtonActive,
                { backgroundColor: theme.colors.surface, shadowColor: '#000' },
              ],
            ]}
          >
            <Text
              style={[
                theme.typography.captionMedium,
                {
                  color: activeTab === 'WATER' ? theme.colors.primary : theme.colors.textMuted,
                  fontWeight: activeTab === 'WATER' ? '700' : '500',
                },
              ]}
            >
              Water
            </Text>
          </Pressable>
        </View>

        {nextAfterLog ? (
          <Pressable
            onPress={nextAfterLog.go}
            accessibilityRole="button"
            accessibilityLabel={nextAfterLog.label}
            style={({ pressed }) => [
              styles.nextBanner,
              {
                backgroundColor: theme.colors.primary + '14',
                borderColor: theme.colors.primary + '40',
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
              {nextAfterLog.label}
            </Text>
          </Pressable>
        ) : null}

        {activeTab === 'PROTEIN' ? (
          <>
            {/* ─── Protein Section ───────────────────────────── */}
            <Text style={[theme.typography.heading, { color: theme.colors.text, marginTop: 18 }]}>
              Today's protein
            </Text>

            {proteinTarget > 0 ? (
              <>
                <View style={[styles.gaugeRow, { marginTop: 12 }]}>
                  <Text style={[theme.typography.hero, { color: theme.colors.text }]}>{todayProteinTotal}</Text>
                  <Text
                    style={[theme.typography.body, { color: theme.colors.textMuted, marginLeft: 6, marginBottom: 6 }]}
                  >
                    / {proteinTarget} g
                  </Text>
                </View>
                <View style={[styles.bar, { backgroundColor: theme.colors.surfaceMuted }]}>
                  <View
                    style={{
                      width: `${proteinPct * 100}%`,
                      height: '100%',
                      backgroundColor: proteinPct >= 1 ? theme.colors.success : theme.colors.primary,
                      borderRadius: 4,
                    }}
                  />
                </View>
                {todayProteinTotal >= proteinTarget && (
                  <Text
                    style={[
                      theme.typography.captionMedium,
                      { color: theme.colors.success, marginTop: 8 },
                    ]}
                  >
                    Target hit. Muscle stays.
                  </Text>
                )}
              </>
            ) : (
              <Pressable
                onPress={() => setWeightSheetOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Add weight to set protein target"
                style={({ pressed }) => [
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderRadius: theme.radii.md,
                    padding: 14,
                    marginTop: 12,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                  No protein target yet
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4, lineHeight: 18 }]}>
                  Tap to add your weight — then you get a daily protein goal. You can still log below.
                </Text>
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary, marginTop: 8 }]}>
                  Add weight ›
                </Text>
              </Pressable>
            )}

            {/* ─── Protein Preset Grid (logging first) ─────── */}
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 28, marginBottom: 12 },
              ]}
            >
              QUICK ADD PROTEIN
            </Text>
            <View style={styles.grid}>
              {FOOD_PRESETS.map((p) => (
                <PresetTile key={p.id} preset={p} onPress={() => onProteinPreset(p)} />
              ))}
              <Pressable
                onPress={() => {
                  setCustomProteinError(null);
                  setCustomProteinOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Add custom food entry"
                accessibilityHint="Opens a sheet to enter a name and protein grams"
                style={({ pressed }) => [
                  styles.tile,
                  styles.customTile,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.md,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={[theme.typography.heading, { color: theme.colors.primary, fontSize: 22 }]}>+</Text>
                <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                  Custom
                </Text>
              </Pressable>
            </View>

            {/* ─── Today's Food Entries ─────────────────────── */}
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 28, marginBottom: 12 },
              ]}
            >
              TODAY ({todayFoodEntries.length})
            </Text>
            {todayFoodEntries.length === 0 ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, fontStyle: 'italic', paddingVertical: 8 },
                ]}
              >
                Nothing yet today — tap a protein tile above (same next step as Home).
              </Text>
            ) : (
              todayFoodEntries.map((e) => (
                <Pressable
                  key={e.id}
                  onPress={() => removeFoodEntry(e)}
                  accessibilityRole="button"
                  accessibilityLabel={`${e.name}${e.proteinGrams > 0 ? `, ${e.proteinGrams} grams of protein` : ''}${e.fiberGrams != null && Number.isFinite(e.fiberGrams) ? `, ${Math.round(e.fiberGrams)} grams of fiber` : ''}${e.calories != null && Number.isFinite(e.calories) ? `, ${Math.round(e.calories)} calories` : ''}, logged at ${timeOf(e.loggedAt)}`}
                  accessibilityHint="Tap to delete this entry"
                  style={({ pressed }) => [
                    styles.entryRow,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                      borderRadius: theme.radii.md,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[theme.typography.bodyMedium, { color: theme.colors.text, flexShrink: 1 }]}>
                        {e.name}
                      </Text>
                      {e.source === 'SNAP' ? (
                        <View
                          style={{
                            backgroundColor: theme.colors.primary + '18',
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 4,
                          }}
                        >
                          <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                            SNAP
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                      {timeOf(e.loggedAt)}
                      {e.proteinGrams > 0 ? ` · ${e.proteinGrams}g protein` : ''}
                      {e.fiberGrams != null && Number.isFinite(e.fiberGrams)
                        ? ` · ${Math.round(e.fiberGrams)}g fiber`
                        : ''}
                      {e.calories != null && Number.isFinite(e.calories)
                        ? ` · ${Math.round(e.calories)} kcal`
                        : ''}
                      {e.source !== 'SNAP' && !e.preset ? ' · custom' : ''}
                    </Text>
                  </View>
                  <Trash2
                    size={18}
                    color={theme.colors.danger}
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                  />
                </Pressable>
              ))
            )}

            {/* ─── Optional calories + fiber (one card) ───── */}
            <View
              style={[
                styles.calorieCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.lg,
                  marginTop: 28,
                },
              ]}
            >
              <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                OPTIONAL GUIDES
              </Text>
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginTop: 4, marginBottom: 12, lineHeight: 16 },
                ]}
              >
                Soft targets from Settings. Empty days stay blank — not zero.
              </Text>

              <Pressable
                onPress={() => navigation.navigate('Settings', { openCalorieGoal: true })}
                accessibilityRole="button"
                accessibilityLabel={
                  calorieGoal
                    ? `Calories today ${todayHasKcal ? Math.round(todayKcal) : 'none'}. Guide ${Math.round(calorieGoal)}.`
                    : 'Set optional calorie goal in Settings'
                }
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                    Calories
                  </Text>
                  <Text style={[theme.typography.captionMedium, { color: theme.colors.text }]}>
                    {todayHasKcal ? Math.round(todayKcal).toLocaleString() : '—'}
                    {calorieGoal ? ` / ${Math.round(calorieGoal).toLocaleString()}` : ''}
                    {calorieGoal ? '' : ' · set ›'}
                  </Text>
                </View>
                {calorieGoal && calorieProgress ? (
                  <View
                    style={[styles.bar, { backgroundColor: theme.colors.surfaceMuted, marginTop: 6 }]}
                  >
                    <View
                      style={{
                        width: `${todayHasKcal ? calorieProgress.progress * 100 : 0}%`,
                        height: '100%',
                        backgroundColor: theme.colors.primary + 'CC',
                        borderRadius: 4,
                      }}
                    />
                  </View>
                ) : null}
              </Pressable>

              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: theme.colors.border,
                  marginVertical: 14,
                }}
              />

              <Pressable
                onPress={() => navigation.navigate('Settings', { openFiberGoal: true })}
                accessibilityRole="button"
                accessibilityLabel={
                  fiberGoal
                    ? `Fiber today ${todayHasFiber ? Math.round(todayFiberG) : 'none'} grams. Guide ${Math.round(fiberGoal)} grams.`
                    : 'Set optional fiber goal in Settings'
                }
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                    Fiber
                  </Text>
                  <Text style={[theme.typography.captionMedium, { color: theme.colors.text }]}>
                    {todayHasFiber ? `${Math.round(todayFiberG)} g` : '—'}
                    {fiberGoal ? ` / ${Math.round(fiberGoal)} g` : ''}
                    {fiberGoal ? '' : ' · set ›'}
                  </Text>
                </View>
                {fiberGoal && fiberProgress ? (
                  <View
                    style={[styles.bar, { backgroundColor: theme.colors.surfaceMuted, marginTop: 6 }]}
                  >
                    <View
                      style={{
                        width: `${todayHasFiber ? fiberProgress.progress * 100 : 0}%`,
                        height: '100%',
                        backgroundColor: theme.colors.primary + 'CC',
                        borderRadius: 4,
                      }}
                    />
                  </View>
                ) : null}
              </Pressable>

              <Button
                label="Log fiber"
                variant="secondary"
                fullWidth
                size="md"
                haptic={false}
                onPress={() => {
                  setFiberLogGrams('');
                  setFiberLogError(null);
                  setFiberLogOpen(true);
                }}
                style={{ marginTop: 14 }}
              />
            </View>

            {showWeekBars ? (
              <CalorieWeekBars
                series={weekSeries}
                goalKcal={calorieGoal}
                avgLabel={weekAvgLabel}
                fiberSeries={weekFiberSeries}
                goalFiberG={fiberGoal}
                fiberAvgLabel={weekFiberAvgLabel}
              />
            ) : null}
            {showFuelChartsLink ? (
              <Pressable
                onPress={() => stackNav.navigate('History', { initialMode: 'charts' })}
                accessibilityRole="button"
                accessibilityLabel="Open History charts for calorie and fiber trends"
                hitSlop={8}
                style={({ pressed }) => [
                  { marginTop: showWeekBars ? 10 : 14, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  See 14-day calorie & fiber charts ›
                </Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            {/* ─── Water Section ─────────────────────────────── */}
            <Text style={[theme.typography.heading, { color: theme.colors.text, marginTop: 18 }]}>
              Today's hydration
            </Text>

            {db.profile.weight <= 0 ? (
              <Pressable
                onPress={() => setWeightSheetOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Add weight to personalize water target"
                style={({ pressed }) => [
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderRadius: theme.radii.md,
                    padding: 14,
                    marginTop: 12,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                  Using a default water target
                </Text>
                <Text
                  style={[
                    theme.typography.caption,
                    { color: theme.colors.textMuted, marginTop: 4, lineHeight: 18 },
                  ]}
                >
                  Add your weight for a personal hydration goal. You can still log water below.
                </Text>
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary, marginTop: 8 }]}>
                  Add weight ›
                </Text>
              </Pressable>
            ) : (
              <>
                <View style={[styles.gaugeRow, { marginTop: 12 }]}>
                  <Text style={[theme.typography.hero, { color: theme.colors.text }]}>
                    {isMetric ? todayWaterTotal.ml.toLocaleString() : todayWaterTotal.oz}
                  </Text>
                  <Text
                    style={[
                      theme.typography.body,
                      { color: theme.colors.textMuted, marginLeft: 6, marginBottom: 6 },
                    ]}
                  >
                    / {isMetric ? targetWaterMl.toLocaleString() : targetWaterOz}{' '}
                    {isMetric ? 'ml' : 'oz'}
                  </Text>
                </View>
                <View style={[styles.bar, { backgroundColor: theme.colors.surfaceMuted }]}>
                  <View
                    style={{
                      width: `${waterPct * 100}%`,
                      height: '100%',
                      backgroundColor: waterPct >= 1 ? theme.colors.success : theme.colors.primary,
                      borderRadius: 4,
                    }}
                  />
                </View>
                <Text
                  style={[
                    theme.typography.captionMedium,
                    {
                      color: waterPct >= 1 ? theme.colors.success : theme.colors.textMuted,
                      marginTop: 8,
                    },
                  ]}
                >
                  {waterPct >= 1
                    ? 'Target hit. Nice work staying hydrated.'
                    : 'Thirst can be quiet on shot weeks. A sip now helps comfort later.'}
                </Text>
              </>
            )}

            {/* ─── Water Preset Grid ────────────────────────── */}
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 28, marginBottom: 12 },
              ]}
            >
              QUICK ADD WATER
            </Text>
            <View style={styles.grid}>
              {WATER_PRESETS.map((p) => (
                <WaterPresetTile
                  key={p.id}
                  preset={p}
                  isMetric={isMetric}
                  onPress={() => onWaterPreset(p)}
                />
              ))}
              <Pressable
                onPress={() => {
                  setCustomWaterError(null);
                  setCustomWaterOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Add custom water amount"
                accessibilityHint="Opens a sheet to enter a custom water amount"
                style={({ pressed }) => [
                  styles.tile,
                  styles.customTile,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.md,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={[theme.typography.heading, { color: theme.colors.primary, fontSize: 22 }]}>+</Text>
                <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                  Custom
                </Text>
              </Pressable>
            </View>

            {/* ─── Today's Water Entries ────────────────────── */}
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 28, marginBottom: 12 },
              ]}
            >
              TODAY'S LOGS ({todayWaterEntries.length})
            </Text>
            {todayWaterEntries.length === 0 ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, fontStyle: 'italic', paddingVertical: 8 },
                ]}
              >
                No water yet — tap a container above when you’re ready.
              </Text>
            ) : (
              todayWaterEntries.map((e) => {
                const amountDisplay = isMetric ? `${ozToMl(e.amountOz)} ml` : `${e.amountOz} oz`;
                return (
                  <Pressable
                    key={e.id}
                    onPress={() => removeWaterEntry(e)}
                    accessibilityRole="button"
                    accessibilityLabel={`${e.label ?? 'Water'}, ${amountDisplay}, logged at ${timeOf(e.loggedAt)}`}
                    accessibilityHint="Tap to remove this entry"
                    style={({ pressed }) => [
                      styles.entryRow,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                        borderRadius: theme.radii.md,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                        {e.label ?? 'Water'}
                      </Text>
                      <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                        {timeOf(e.loggedAt)}
                      </Text>
                    </View>
                    <Text style={[theme.typography.captionMedium, { color: theme.colors.danger }]}>
                      Remove
                    </Text>
                  </Pressable>
                );
              })
            )}
          </>
        )}

        <Text
          style={[
            theme.typography.caption,
            {
              color: theme.colors.textMuted,
              textAlign: 'center',
              lineHeight: 18,
              marginTop: 28,
              marginBottom: 8,
              paddingHorizontal: 8,
            },
          ]}
        >
          {NOT_MEDICAL_ADVICE_SHORT}
        </Text>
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
                note: note ?? 'Fuel setup',
              },
            ],
          }));
          setWeightSheetOpen(false);
        }}
      />

      <FoodSnapAIConsentModal
        visible={consentOpen}
        onDecline={() => setConsentOpen(false)}
        onAllow={() => {
          updateDb((prev) => ({
            ...prev,
            profile: { ...prev.profile, hasConsentedAiMealAnalysis: true },
          }));
          setConsentOpen(false);
          scheduleAfterModal(() => {
            showSnapChooser();
          });
        }}
      />

      <FoodSnapAnalyzingModal
        visible={analyzing}
        imageUri={pendingSnapUri}
        onCancel={cancelAnalyze}
      />

      <Modal
        visible={reviewOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={discardSnapReview}
      >
        <GestureHandlerRootView style={styles.flex}>
        <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: theme.spacing.lg }}
          >
            <Text style={[theme.typography.title, { color: theme.colors.text }]}>Review</Text>
            <Text
              style={[
                theme.typography.caption,
                { color: theme.colors.textMuted, marginTop: 6, marginBottom: 14, lineHeight: 18 },
              ]}
            >
              Edit anything before saving. Estimates aren’t medical advice.
            </Text>

            {reviewImageUri ? (
              <View
                style={[
                  styles.reviewPhotoWrap,
                  { backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radii.lg },
                ]}
              >
                <Image
                  source={{ uri: reviewImageUri }}
                  style={styles.reviewPhoto}
                  resizeMode="contain"
                  accessibilityLabel="Meal photo used for this estimate"
                />
                <View
                  style={[
                    styles.reviewMacroOverlay,
                    { backgroundColor: 'rgba(15, 23, 42, 0.55)' },
                  ]}
                >
                  <View style={styles.reviewMacroKcal}>
                    <Text style={styles.reviewMacroKcalValue}>{reviewCalories || '—'}</Text>
                    <Text style={styles.reviewMacroKcalUnit}>kcal</Text>
                  </View>
                  <View style={styles.reviewMacroRow}>
                    {(
                      [
                        [reviewProtein, 'Protein'],
                        [reviewCarbs, 'Carbs'],
                        [reviewFat, 'Fat'],
                      ] as const
                    ).map(([value, label]) => (
                      <View key={label} style={styles.reviewMacroItem}>
                        <Text style={styles.reviewMacroValue}>{value || '—'}</Text>
                        <Text style={styles.reviewMacroLabel}>{label}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            ) : null}

            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 16, marginBottom: 6 },
              ]}
            >
              Adjust if anything looks off
            </Text>

            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
              Meal name
            </Text>
            <TextInput
              value={reviewName}
              onChangeText={(t) => {
                setReviewName(t);
                setReviewError(null);
                setConfirmDiscardSnap(false);
              }}
              placeholder="Meal"
              placeholderTextColor={theme.colors.textMuted}
              {...textKeyboardProps()}
              style={[
                styles.modalInput,
                styles.reviewNameInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  backgroundColor: theme.colors.surface,
                  borderColor: reviewError ? theme.colors.warning : theme.colors.border,
                  borderRadius: theme.radii.md,
                  marginBottom: 10,
                },
              ]}
            />
            <FieldGuide
              required
              message={
                reviewError
                  ? reviewError
                  : confirmDiscardSnap
                    ? 'Your free Food Snap was already used for this estimate. Discarding won’t get another free Snap. Tap Discard again to confirm.'
                    : 'Protein grams are required. Calories, carbs, fat, and fiber are optional — edit anything that looks off.'
              }
              style={{ marginBottom: 10 }}
            />

            <View style={styles.macroEditGrid}>
              {(
                [
                  ['Calories', reviewCalories, setReviewCalories, 'kcal'],
                  ['Protein', reviewProtein, setReviewProtein, 'g'],
                  ['Carbs', reviewCarbs, setReviewCarbs, 'g'],
                  ['Fat', reviewFat, setReviewFat, 'g'],
                  ['Fiber', reviewFiber, setReviewFiber, 'g'],
                ] as const
              ).map(([label, value, setter, unit]) => (
                <View
                  key={label}
                  style={[
                    styles.macroEditTile,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      borderColor: theme.colors.border,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <Text style={[theme.typography.caption, { color: theme.colors.textMuted, fontSize: 11 }]}>
                    {label}
                  </Text>
                  <View style={styles.macroEditRow}>
                    <TextInput
                      value={value}
                      onChangeText={(t) => {
                        setter(t);
                        setReviewError(null);
                        setConfirmDiscardSnap(false);
                      }}
                      keyboardType="decimal-pad"
                      placeholderTextColor={theme.colors.textMuted}
                      {...padKeyboardProps()}
                      style={[
                        theme.typography.bodyMedium,
                        styles.macroEditInput,
                        { color: theme.colors.text, fontWeight: '700' },
                      ]}
                    />
                    <Text style={[theme.typography.caption, { color: theme.colors.textMuted, fontSize: 11 }]}>
                      {unit}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>

          <View
            style={[
              styles.reviewFooter,
              {
                borderTopColor: theme.colors.border,
                backgroundColor: theme.colors.bg,
                paddingHorizontal: theme.spacing.lg,
                paddingTop: theme.spacing.md,
                paddingBottom: theme.spacing.md,
              },
            ]}
          >
            <Button
              label={savingSnap ? 'Saving…' : 'Save to Fuel'}
              fullWidth
              size="lg"
              disabled={savingSnap}
              onPress={() => {
                Keyboard.dismiss();
                setConfirmDiscardSnap(false);
                saveSnapReview();
              }}
            />
            <Button
              label={confirmDiscardSnap ? 'Discard estimate' : 'Discard'}
              variant="ghost"
              fullWidth
              size="lg"
              haptic={false}
              disabled={savingSnap}
              onPress={() => {
                Keyboard.dismiss();
                discardSnapReview();
              }}
              style={{ marginTop: 4 }}
            />
          </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
        </GestureHandlerRootView>
      </Modal>

      {/* ─── Custom Protein Modal ─────────────────────── */}
      <Modal
        animationType="slide"
        transparent
        visible={customProteinOpen}
        onRequestClose={() => {
          setCustomProteinError(null);
          setCustomProteinOpen(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              Keyboard.dismiss();
              setCustomProteinError(null);
              setCustomProteinOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel="Dismiss custom entry sheet"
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
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" bounces={false}>
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>Custom protein entry</Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Name is optional. Protein grams are required. Fiber grams are optional.
            </Text>
            <TextInput
              value={customProteinName}
              onChangeText={(t) => {
                setCustomProteinName(t);
                setCustomProteinError(null);
              }}
              placeholder="e.g. Smoothie (optional)"
              placeholderTextColor={theme.colors.textMuted}
              accessibilityLabel="Food name"
              {...textKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.md,
                },
              ]}
            />
            <TextInput
              value={customProteinGrams}
              onChangeText={(t) => {
                setCustomProteinGrams(t);
                setCustomProteinError(null);
              }}
              placeholder="protein grams"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Protein in grams"
              {...padKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  borderColor:
                    customProteinError ||
                    (customProteinGrams.length > 0 &&
                      !(
                        Number.isFinite(parseLocaleNumber(customProteinGrams)) &&
                        parseLocaleNumber(customProteinGrams) > 0
                      ))
                      ? theme.colors.warning
                      : theme.colors.border,
                  borderRadius: theme.radii.md,
                },
              ]}
            />
            <FieldGuide
              required
              message={
                customProteinError ??
                'Protein grams required — used for today’s Fuel total and doctor-report trends.'
              }
              style={{ marginBottom: 12 }}
            />
            <TextInput
              value={customProteinFiber}
              onChangeText={(t) => {
                setCustomProteinFiber(t);
                setCustomProteinError(null);
              }}
              placeholder="fiber grams (optional)"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Fiber in grams, optional"
              {...padKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.md,
                },
              ]}
            />
            <Button
              label="Save"
              fullWidth
              size="lg"
              onPress={() => {
                Keyboard.dismiss();
                onSaveCustomProtein();
              }}
            />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                setCustomProteinOpen(false);
                setCustomProteinFiber('');
                setCustomProteinError(null);
              }}
              style={{ marginTop: 8 }}
            />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── Manual fiber-only log ─────────────────────── */}
      <Modal
        animationType="slide"
        transparent
        visible={fiberLogOpen}
        onRequestClose={() => {
          setFiberLogError(null);
          setFiberLogOpen(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              Keyboard.dismiss();
              setFiberLogError(null);
              setFiberLogOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel="Dismiss fiber log sheet"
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
              Log fiber
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4, lineHeight: 18 }]}>
              Enter grams from a supplement label or meal you already know. Not medical advice.
            </Text>
            <TextInput
              value={fiberLogGrams}
              onChangeText={(t) => {
                setFiberLogGrams(t);
                setFiberLogError(null);
              }}
              placeholder="fiber grams"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Fiber in grams"
              {...padKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  borderColor: fiberLogError ? theme.colors.warning : theme.colors.border,
                  borderRadius: theme.radii.md,
                  marginTop: 16,
                },
              ]}
            />
            {fiberLogError ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.warning, marginTop: 8, lineHeight: 18 },
                ]}
              >
                {fiberLogError}
              </Text>
            ) : null}
            <Button
              label="Save"
              fullWidth
              size="lg"
              onPress={() => {
                Keyboard.dismiss();
                onSaveFiberOnly();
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
                setFiberLogOpen(false);
                setFiberLogGrams('');
                setFiberLogError(null);
              }}
              style={{ marginTop: 8 }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── Custom Water Modal ───────────────────────── */}
      <Modal
        animationType="slide"
        transparent
        visible={customWaterOpen}
        onRequestClose={() => {
          setCustomWaterError(null);
          setCustomWaterOpen(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              Keyboard.dismiss();
              setCustomWaterError(null);
              setCustomWaterOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel="Dismiss custom water entry sheet"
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
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" bounces={false}>
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>Custom water entry</Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Amount in {isMetric ? 'milliliters (ml)' : 'fluid ounces (oz)'} is required.
            </Text>
            <FieldGuide
              required
              message="Hydration totals feed Fuel and your doctor-report trends."
              style={{ marginBottom: 8 }}
            />
            <TextInput
              value={customWaterAmount}
              onChangeText={(t) => {
                setCustomWaterAmount(t);
                setCustomWaterError(null);
              }}
              placeholder={isMetric ? 'e.g. 350' : 'e.g. 12'}
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Water amount"
              {...padKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  borderColor: customWaterError ? theme.colors.warning : theme.colors.border,
                  borderRadius: theme.radii.md,
                },
              ]}
            />
            {customWaterError ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.warning, marginBottom: 8, lineHeight: 18 },
                ]}
              >
                {customWaterError}
              </Text>
            ) : null}
            <TextInput
              value={customWaterLabel}
              onChangeText={(t) => {
                setCustomWaterLabel(t);
                setCustomWaterError(null);
              }}
              placeholder="Label (optional, e.g. Tea, Tumbler)"
              placeholderTextColor={theme.colors.textMuted}
              accessibilityLabel="Optional container label"
              {...textKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.md,
                },
              ]}
            />
            <Button
              label="Save"
              fullWidth
              size="lg"
              onPress={() => {
                Keyboard.dismiss();
                onSaveCustomWater();
              }}
            />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                setCustomWaterOpen(false);
                setCustomWaterError(null);
              }}
              style={{ marginTop: 8 }}
            />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

interface PresetTileProps {
  preset: FoodPreset;
  onPress: () => void;
}

function PresetTile({ preset, onPress }: PresetTileProps): React.ReactElement {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${preset.name}, ${preset.serving}, ${preset.proteinGrams} grams of protein`}
      accessibilityHint="Adds this preset to your protein log"
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.md,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary, fontWeight: '700' }]}>
        +{preset.proteinGrams}g
      </Text>
      <Text
        style={[theme.typography.captionMedium, { color: theme.colors.text, marginTop: 2 }]}
        numberOfLines={1}
      >
        {preset.name}
      </Text>
      <Text
        style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 1, fontSize: 11 }]}
        numberOfLines={1}
      >
        {preset.serving}
      </Text>
    </Pressable>
  );
}

interface WaterPresetTileProps {
  preset: WaterPreset;
  isMetric: boolean;
  onPress: () => void;
}

function WaterPresetTile({ preset, isMetric, onPress }: WaterPresetTileProps): React.ReactElement {
  const theme = useTheme();
  const displayAmount = isMetric ? `+${preset.amountMl}ml` : `+${preset.amountOz}oz`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${preset.name}, ${displayAmount}`}
      accessibilityHint="Adds this water amount to your daily hydration log"
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.md,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <Text style={{ fontSize: 18, marginBottom: 1 }}>{preset.icon}</Text>
      <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary, fontWeight: '700' }]}>
        {displayAmount}
      </Text>
      <Text
        style={[theme.typography.captionMedium, { color: theme.colors.text, marginTop: 2 }]}
        numberOfLines={1}
      >
        {preset.name}
      </Text>
    </Pressable>
  );
}

/** Soften proxy / network messages for people who aren’t engineers. */
function friendlySnapError(message: string): string {
  const m = message.trim();
  if (!m) return 'Try again or log protein by hand.';
  // Keep clock / size / connection copy — those are actionable.
  if (/clock mismatch|photo is too large|no connection|took too long|isn’t available|briefly unavailable/i.test(m)) {
    return m;
  }
  if (/device.?check|missing required|duplicate request|unauthorized|upstream|invalid/i.test(m)) {
    return 'Something went wrong estimating that meal. Try again or log protein by hand.';
  }
  return m;
}

function timeOf(iso: string): string {
  const d = new Date(iso);
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${m.toString().padStart(2, '0')} ${ampm}`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  snapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    marginTop: 2,
  },
  calorieCard: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
  calorieTop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  segmentedWrapper: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 8,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  segmentButtonActive: {
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  gaugeRow: { flexDirection: 'row', alignItems: 'flex-end' },
  bar: {
    height: 10,
    borderRadius: 5,
    marginTop: 8,
    overflow: 'hidden',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  customTile: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 72,
    borderStyle: 'dashed',
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  nextBanner: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
  },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  modalCard: {
    padding: 24,
  },
  modalInput: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginTop: 12,
    minHeight: 48,
  },
  reviewPhotoWrap: {
    overflow: 'hidden',
    marginBottom: 4,
  },
  reviewPhoto: {
    width: '100%',
    height: 280,
    backgroundColor: '#0F172A',
  },
  reviewMacroOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  reviewMacroKcal: {
    marginRight: 10,
  },
  reviewMacroKcalValue: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 28,
  },
  reviewMacroKcalUnit: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  reviewMacroRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  reviewMacroItem: {
    alignItems: 'center',
    minWidth: 44,
  },
  reviewMacroValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  reviewMacroLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  reviewNameInput: {
    marginTop: 6,
    paddingVertical: 12,
    minHeight: 44,
  },
  reviewFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  macroEditGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  macroEditTile: {
    width: '47%',
    flexGrow: 1,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 10,
    minHeight: 64,
  },
  macroEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  macroEditInput: {
    flex: 1,
    paddingVertical: 4,
    minHeight: 44,
  },
});
