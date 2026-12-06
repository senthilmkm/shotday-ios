import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { Plus } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddWeightSheet } from '../../components/AddWeightSheet';
import { Button } from '../../components/Button';
import { FoodSnapAIConsentModal } from '../../components/FoodSnapAIConsentModal';
import { caloriesForDay } from '../../domain/foodCalories';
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
  /** Tier from last successful estimate — used to warn free users before Discard. */
  const [reviewTier, setReviewTier] = useState<'free' | 'trial' | 'pro' | null>(null);
  const [reviewName, setReviewName] = useState('');
  const [reviewCalories, setReviewCalories] = useState('');
  const [reviewProtein, setReviewProtein] = useState('');
  const [reviewCarbs, setReviewCarbs] = useState('');
  const [reviewFat, setReviewFat] = useState('');
  const [reviewFiber, setReviewFiber] = useState('');

  const stackNav = useNavigation<NativeStackNavigationProp<AppStackParamList>>();

  useEffect(() => {
    if (route.params?.initialTab) {
      setActiveTab(route.params.initialTab);
    }
  }, [route.params?.initialTab]);

  useEffect(() => {
    if (!route.params?.openSnap) return;
    navigation.setParams({ openSnap: undefined });
    openFoodSnap();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open once per param
  }, [route.params?.openSnap]);

  useEffect(() => {
    setFoodSnapFlowActive(consentOpen || chooserOpen || picking || analyzing || reviewOpen);
    return () => setFoodSnapFlowActive(false);
  }, [consentOpen, chooserOpen, picking, analyzing, reviewOpen]);

  const todayKcal = useMemo(() => caloriesForDay(db.foods, now), [db.foods, now]);

  const openFoodSnap = (): void => {
    if (analyzing || picking || reviewOpen || savingSnap) return;
    if (db.profile.hasConsentedAiMealAnalysis !== true) {
      setConsentOpen(true);
      return;
    }
    showSnapChooser();
  };

  const showPermissionHelp = (kind: 'camera' | 'library'): void => {
    Alert.alert(
      kind === 'camera' ? 'Camera access needed' : 'Photo access needed',
      kind === 'camera'
        ? 'Turn on camera access in iPhone Settings to snap a meal — or choose a photo from your library.'
        : 'Turn on photo access in iPhone Settings to choose a meal photo — or use the camera.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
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
        await runAnalyze(prepared.base64);
      } catch {
        Alert.alert('Couldn’t open camera', 'Try again or log protein by hand.');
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
      Alert.alert('Food Snap', 'Estimate calories from a meal photo', [
        { text: 'Cancel', style: 'cancel', onPress: () => setChooserOpen(false) },
        { text: 'Take photo', onPress: () => void pick(true) },
        { text: 'Choose from library', onPress: () => void pick(false) },
      ]);
    }
  };

  const runAnalyze = async (imageBase64: string): Promise<void> => {
    if (analyzing) return;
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
      const result = await analyzeFoodSnap({
        imageBase64,
        deviceCheckToken,
        rcAppUserId,
        snapUserId,
        appVersion: Constants.expoConfig?.version ?? '1.1.0',
      });
      if (!result.ok) {
        if (result.code === 'QUOTA_EXCEEDED' || result.upgrade) {
          Alert.alert('Free Food Snap used', result.message, [
            { text: 'Not now', style: 'cancel' },
            {
              text: 'See Pro',
              onPress: () => stackNav.navigate('Paywall'),
            },
          ]);
          return;
        }
        if (result.code === 'ABUSE_LIMIT') {
          Alert.alert('Daily limit reached', result.message);
          return;
        }
        if (result.code === 'DEVICE_CHECK_FAILED') {
          Alert.alert(
            'Couldn’t verify this iPhone',
            'Food Snap needs a real iPhone (not Simulator). Try again on your phone, or log protein by hand.',
          );
          return;
        }
        Alert.alert('Couldn’t estimate', friendlySnapError(result.message));
        return;
      }
      const fields = reviewFieldsFromSnap(result.data);
      setReviewTier(result.tier);
      setReviewName(fields.name);
      setReviewCalories(fields.calories);
      setReviewProtein(fields.protein);
      setReviewCarbs(fields.carbs);
      setReviewFat(fields.fat);
      setReviewFiber(fields.fiber);
      setReviewOpen(true);
    } finally {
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
        Alert.alert('Check protein', mapped.error);
        return;
      }
      updateDb((prev) => ({ ...prev, foods: [...prev.foods, mapped] }));
      setReviewOpen(false);
      setReviewTier(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      queueComfortToast('Meal saved to Fuel');
    } finally {
      setSavingSnap(false);
    }
  };

  const discardSnapReview = (): void => {
    if (savingSnap) return;
    const close = (): void => {
      setReviewOpen(false);
      setReviewTier(null);
    };
    if (reviewTier === 'free') {
      Alert.alert(
        'Discard this estimate?',
        'Your free Food Snap was already used to create this estimate. Discarding won’t get another free Snap.',
        [
          { text: 'Keep editing', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: close },
        ],
      );
      return;
    }
    close();
  };

  // Protein state & logic
  const [customProteinOpen, setCustomProteinOpen] = useState(false);
  const [customProteinName, setCustomProteinName] = useState('');
  const [customProteinGrams, setCustomProteinGrams] = useState('');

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
    const grams = parseFloat(customProteinGrams);
    if (!Number.isFinite(grams) || grams <= 0) {
      Alert.alert('Enter protein grams', 'A positive number is required.');
      return;
    }
    try {
      const entry = buildCustomEntry(customProteinName, grams, new Date());
      updateDb((prev) => ({ ...prev, foods: [entry, ...prev.foods] }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setCustomProteinOpen(false);
      setCustomProteinName('');
      setCustomProteinGrams('');
      setJustLogged('PROTEIN');
    } catch {
      Alert.alert('Invalid', 'Enter a positive protein gram count.');
    }
  };

  const removeFoodEntry = (entry: FoodEntry): void => {
    Alert.alert('Remove entry?', `${entry.name} (+${entry.proteinGrams} g)`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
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
    const label = isMetric ? `${preset.name} (${preset.amountMl} ml)` : `${preset.name} (${preset.amountOz} oz)`;
    const entry = buildWaterEntry(preset.amountOz, label, new Date());
    updateDb((prev) => ({
      ...prev,
      waterEntries: [entry, ...(prev.waterEntries ?? [])],
    }));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setJustLogged('WATER');
  };

  const onSaveCustomWater = (): void => {
    const rawVal = parseFloat(customWaterAmount);
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      Alert.alert('Enter water amount', 'A positive number is required.');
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
      setJustLogged('WATER');
    } catch {
      Alert.alert('Invalid', 'Enter a positive water amount.');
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
        keyboardDismissMode="on-drag"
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
              Protein first. Snap a meal when you want calorie estimates.
            </Text>
          </View>
          <Pressable
            onPress={openFoodSnap}
            accessibilityRole="button"
            accessibilityLabel="Add meal snap"
            hitSlop={8}
            style={({ pressed }) => [
              styles.plusBtn,
              {
                backgroundColor: theme.colors.primary,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Plus size={22} color="#fff" strokeWidth={2.4} />
          </Pressable>
        </View>
        <Text
          style={[
            theme.typography.captionMedium,
            { color: theme.colors.textMuted, marginTop: 10, marginBottom: 16 },
          ]}
        >
          Today · {todayKcal > 0 ? `${Math.round(todayKcal)} kcal · ` : ''}
          {Math.round(totalProteinForDay(db.foods, now))} g protein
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
              🥩 Protein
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
              💧 Water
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

            {/* ─── Protein Preset Grid ──────────────────────── */}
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
                onPress={() => setCustomProteinOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Add custom food entry"
                accessibilityHint="Opens a sheet to enter a name and protein grams"
                style={({ pressed }) => [
                  styles.tile,
                  styles.customTile,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.lg,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={[theme.typography.hero, { color: theme.colors.primary }]}>+</Text>
                <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted, marginTop: 2 }]}>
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
                  onLongPress={() => removeFoodEntry(e)}
                  delayLongPress={350}
                  accessibilityRole="button"
                  accessibilityLabel={`${e.name}, ${e.proteinGrams} grams of protein, logged at ${timeOf(e.loggedAt)}`}
                  accessibilityHint="Long press to remove this entry"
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
                      {e.calories != null && Number.isFinite(e.calories)
                        ? ` · ${Math.round(e.calories)} kcal`
                        : ''}
                      {e.source !== 'SNAP' && !e.preset ? ' · custom' : ''}
                    </Text>
                  </View>
                  <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
                    +{e.proteinGrams} g
                  </Text>
                </Pressable>
              ))
            )}
            {todayFoodEntries.length > 0 ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginTop: 12, textAlign: 'center' },
                ]}
              >
                Long-press an entry to remove it.
              </Text>
            ) : null}
          </>
        ) : (
          <>
            {/* ─── Water Section ─────────────────────────────── */}
            <Text style={[theme.typography.heading, { color: theme.colors.text, marginTop: 18 }]}>
              Today's hydration
            </Text>

            {/* ─── Water Gauge ──────────────────────────────── */}
            <View style={[styles.gaugeRow, { marginTop: 12 }]}>
              <Text style={[theme.typography.hero, { color: theme.colors.text }]}>
                {isMetric ? todayWaterTotal.ml.toLocaleString() : todayWaterTotal.oz}
              </Text>
              <Text
                style={[theme.typography.body, { color: theme.colors.textMuted, marginLeft: 6, marginBottom: 6 }]}
              >
                / {isMetric ? targetWaterMl.toLocaleString() : targetWaterOz} {isMetric ? 'ml' : 'oz'}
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
                { color: waterPct >= 1 ? theme.colors.success : theme.colors.textMuted, marginTop: 8 },
              ]}
            >
              {waterPct >= 1
                ? 'Target hit. Optimal hydration for GLP-1.'
                : 'GLP-1 blunts thirst signals. Staying hydrated prevents constipation and headaches.'}
            </Text>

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
                onPress={() => setCustomWaterOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Add custom water amount"
                accessibilityHint="Opens a sheet to enter a custom water amount"
                style={({ pressed }) => [
                  styles.tile,
                  styles.customTile,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.lg,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={[theme.typography.hero, { color: theme.colors.primary }]}>+</Text>
                <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted, marginTop: 2 }]}>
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
                    onLongPress={() => removeWaterEntry(e)}
                    delayLongPress={350}
                    accessibilityRole="button"
                    accessibilityLabel={`${e.label ?? 'Water'}, ${amountDisplay}, logged at ${timeOf(e.loggedAt)}`}
                    accessibilityHint="Long press to remove this entry"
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
                    <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
                      +{amountDisplay}
                    </Text>
                  </Pressable>
                );
              })
            )}
            {todayWaterEntries.length > 0 ? (
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginTop: 12, textAlign: 'center' },
                ]}
              >
                Long-press an entry to remove it.
              </Text>
            ) : null}
          </>
        )}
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
          showSnapChooser();
        }}
      />

      <Modal visible={analyzing} transparent animationType="fade">
        <View style={[styles.modalRoot, { justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.lg,
                marginHorizontal: 32,
                alignItems: 'center',
              },
            ]}
          >
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>
              Estimating…
            </Text>
            <Text
              style={[
                theme.typography.caption,
                { color: theme.colors.textMuted, marginTop: 8, textAlign: 'center' },
              ]}
            >
              Looking at your meal photo
            </Text>
          </View>
        </View>
      </Modal>

      <Modal
        visible={reviewOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={discardSnapReview}
      >
        <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
          <ScrollView contentContainerStyle={{ padding: theme.spacing.lg }}>
            <Text style={[theme.typography.title, { color: theme.colors.text }]}>Review estimate</Text>
            <Text
              style={[
                theme.typography.caption,
                { color: theme.colors.textMuted, marginTop: 6, marginBottom: 16, lineHeight: 18 },
              ]}
            >
              Edit anything before saving. Estimates aren’t medical advice.
            </Text>
            {(
              [
                ['Meal name', reviewName, setReviewName, 'default'],
                ['Calories', reviewCalories, setReviewCalories, 'decimal-pad'],
                ['Protein (g)', reviewProtein, setReviewProtein, 'decimal-pad'],
                ['Carbs (g)', reviewCarbs, setReviewCarbs, 'decimal-pad'],
                ['Fat (g)', reviewFat, setReviewFat, 'decimal-pad'],
                ['Fiber (g)', reviewFiber, setReviewFiber, 'decimal-pad'],
              ] as const
            ).map(([label, value, setter, keyboard]) => (
              <View key={label} style={{ marginBottom: 12 }}>
                <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
                  {label}
                </Text>
                <TextInput
                  value={value}
                  onChangeText={setter}
                  keyboardType={keyboard === 'decimal-pad' ? 'decimal-pad' : 'default'}
                  placeholderTextColor={theme.colors.textMuted}
                  style={[
                    styles.modalInput,
                    theme.typography.body,
                    {
                      color: theme.colors.text,
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                      borderRadius: theme.radii.md,
                    },
                  ]}
                />
              </View>
            ))}
            <Button
              label={savingSnap ? 'Saving…' : 'Save to Fuel'}
              fullWidth
              size="lg"
              disabled={savingSnap}
              onPress={saveSnapReview}
            />
            <Button
              label="Discard"
              variant="ghost"
              fullWidth
              size="lg"
              haptic={false}
              disabled={savingSnap}
              onPress={discardSnapReview}
              style={{ marginTop: 8 }}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ─── Custom Protein Modal ─────────────────────── */}
      <Modal
        animationType="slide"
        transparent
        visible={customProteinOpen}
        onRequestClose={() => setCustomProteinOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setCustomProteinOpen(false)}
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
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>Custom protein entry</Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Food name + protein grams.
            </Text>
            <TextInput
              value={customProteinName}
              onChangeText={setCustomProteinName}
              placeholder="e.g. Smoothie"
              placeholderTextColor={theme.colors.textMuted}
              accessibilityLabel="Food name"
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
              onChangeText={setCustomProteinGrams}
              placeholder="protein grams"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Protein in grams"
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
            <Button label="Save" fullWidth size="lg" onPress={onSaveCustomProtein} />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => setCustomProteinOpen(false)}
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
        onRequestClose={() => setCustomWaterOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setCustomWaterOpen(false)}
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
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>Custom water entry</Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Enter amount in {isMetric ? 'milliliters (ml)' : 'fluid ounces (oz)'}.
            </Text>
            <TextInput
              value={customWaterAmount}
              onChangeText={setCustomWaterAmount}
              placeholder={isMetric ? 'e.g. 350' : 'e.g. 12'}
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Water amount"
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
              value={customWaterLabel}
              onChangeText={setCustomWaterLabel}
              placeholder="Label (optional, e.g. Tea, Tumbler)"
              placeholderTextColor={theme.colors.textMuted}
              accessibilityLabel="Optional container label"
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
            <Button label="Save" fullWidth size="lg" onPress={onSaveCustomWater} />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => setCustomWaterOpen(false)}
              style={{ marginTop: 8 }}
            />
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
          borderRadius: theme.radii.lg,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <Text style={[theme.typography.heading, { color: theme.colors.primary }]}>+{preset.proteinGrams}g</Text>
      <Text style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 4 }]}>
        {preset.name}
      </Text>
      <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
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
          borderRadius: theme.radii.lg,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <Text style={{ fontSize: 24, marginBottom: 2 }}>{preset.icon}</Text>
      <Text style={[theme.typography.heading, { color: theme.colors.primary }]}>{displayAmount}</Text>
      <Text style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 4 }]}>
        {preset.name}
      </Text>
    </Pressable>
  );
}

/** Soften proxy / network messages for people who aren’t engineers. */
function friendlySnapError(message: string): string {
  const m = message.trim();
  if (!m) return 'Try again or log protein by hand.';
  if (/device.?check|missing required|duplicate request|unauthorized|upstream/i.test(m)) {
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
  plusBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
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
    gap: 10,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 14,
  },
  customTile: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 110,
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
});
