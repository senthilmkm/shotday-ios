import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { FieldGuide } from '../../components/FieldGuide';
import { IntensityRow } from '../../components/IntensityRow';
import { textKeyboardProps } from '../../components/KeyboardDoneBar';
import { SIDE_EFFECT_DISCLAIMER } from '../../copy/disclaimers';
import { dayAfterShot, dayAfterShotClamped, mostRecentInjection } from '../../domain/dateMath';
import {
  buildAdHocEntry,
  buildPostShotEntry,
  defaultMetrics,
} from '../../domain/sideEffects';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { useTheme } from '../../theme/ThemeProvider';
import {
  SIDE_EFFECT_CHIPS,
  SIDE_EFFECT_METRICS,
  type SideEffectChip,
  type SideEffectMetric,
} from '../../types/domain';
import type { AppStackParamList } from '../../navigation/AppNavigator';
import type { MainTabsParamList } from '../../navigation/MainTabs';
import { queueComfortToast } from '../../utils/comfortToast';


const METRIC_LABELS: Record<SideEffectMetric, string> = {
  NAUSEA: 'Nausea',
  FATIGUE: 'Fatigue',
  CONSTIPATION: 'Constipation',
  APPETITE_SUPPRESSION: 'Appetite suppression',
  MOOD: 'Low mood',
  ANXIETY: 'Anxiety',
};

const CHIP_LABELS: Record<SideEffectChip, string> = {
  HEADACHE: 'Headache',
  HEARTBURN: 'Heartburn',
  SULFUR_BURPS: 'Sulfur burps',
  DIZZINESS: 'Dizziness',
  DIARRHEA: 'Diarrhea',
};

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabsParamList, 'Symptoms'>,
  NativeStackNavigationProp<AppStackParamList>
>;

export function SideEffectLogScreen(): React.ReactElement {
  const theme = useTheme();
  const navigation = useNavigation<Nav>();
  const isFocused = useIsFocused();
  const tabBarHeight = useBottomTabBarHeight();
  const { db, updateDb } = useShotdayDb();

  const [metrics, setMetrics] = useState(() => defaultMetrics());
  const [chips, setChips] = useState<SideEffectChip[]>([]);
  const [customDraft, setCustomDraft] = useState('');
  const [customs, setCustoms] = useState<string[]>([]);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!isFocused) return;
    setNow(new Date());
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => sub.remove();
  }, [isFocused]);

  const day = dayAfterShot(db.injections, now);
  const last = mostRecentInjection(db.injections);
  const inWindow = day !== null;

  const setMetric = (m: SideEffectMetric, v: number): void => {
    setMetrics((prev) => ({ ...prev, [m]: v }));
  };

  const toggleChip = (c: SideEffectChip): void => {
    setChips((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const addCustom = (): void => {
    const v = customDraft.trim();
    if (!v) return;
    setCustoms((prev) => [...prev, v]);
    setCustomDraft('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const removeCustom = (idx: number): void => {
    setCustoms((prev) => prev.filter((_, i) => i !== idx));
  };

  const resetForm = (): void => {
    setMetrics(defaultMetrics());
    setChips([]);
    setCustomDraft('');
    setCustoms([]);
  };

  const mergedCustoms = (): string[] => {
    const draft = customDraft.trim();
    return draft ? [...customs, draft] : customs;
  };

  const onSave = (): void => {
    const fresh = new Date();
    const customSymptoms = mergedCustoms();
    // Recompute window at save time — tab can stay mounted past day 7.
    const liveDay = dayAfterShot(db.injections, fresh);
    const realDay = dayAfterShotClamped(db.injections, fresh);
    const postShot = liveDay !== null
      ? buildPostShotEntry({
          metrics,
          chips,
          customSymptoms,
          injections: db.injections,
          now: fresh,
        })
      : null;
    const entry =
      postShot ??
      buildAdHocEntry({
        metrics,
        chips,
        customSymptoms,
        doseMg: last?.doseMg ?? db.profile.currentDoseMg,
        dayAfterShot: realDay ?? 1,
        now: fresh,
      });
    if (!entry) {
      Alert.alert('Could not save', 'Try again in a moment.');
      return;
    }
    updateDb((prev) => ({ ...prev, sideEffects: [entry, ...prev.sideEffects] }));
    resetForm();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    queueComfortToast('Symptoms logged — you’re on track');
    // Go straight to Home — next-step card shows what to do next (no blocking alert).
    navigation.navigate('Home');
  };

  const onFeelingGreat = (): void => {
    const fresh = new Date();
    const zeroMetrics = defaultMetrics();
    const liveDay = dayAfterShot(db.injections, fresh);
    const realDay = dayAfterShotClamped(db.injections, fresh);
    const postShot = liveDay !== null
      ? buildPostShotEntry({
          metrics: zeroMetrics,
          chips: [],
          customSymptoms: [],
          injections: db.injections,
          now: fresh,
        })
      : null;
    const entry =
      postShot ??
      buildAdHocEntry({
        metrics: zeroMetrics,
        chips: [],
        customSymptoms: [],
        doseMg: last?.doseMg ?? db.profile.currentDoseMg,
        dayAfterShot: realDay ?? 1,
        now: fresh,
      });
    if (!entry) {
      Alert.alert('Could not save', 'Try again in a moment.');
      return;
    }
    updateDb((prev) => ({ ...prev, sideEffects: [entry, ...prev.sideEffects] }));
    resetForm();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    queueComfortToast('Feeling great logged — nice');
    navigation.navigate('Home');
  };

  // The "in window" subtitle reads naturally for days 1–7. For the
  // "out of window" case we only fall through when a logged shot
  // exists but is more than a week old — at that point the entry is
  // a follow-up rather than a tracked post-shot check-in. Phrase it
  // honestly so the user knows what's being saved.
  const subtitle = inWindow
    ? `Day ${day} after your ${last?.doseMg ?? '?'} mg shot — a 20-second check-in is enough.`
    : last
      ? 'More than a week since your last shot — saving as a follow-up.'
      : 'No shot yet — you can still check in, or log your first shot on the Shot tab.';

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: tabBarHeight + theme.spacing.lg }}
      >
        <Text style={[theme.typography.title, { color: theme.colors.text }]}>How are you feeling?</Text>
        <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
          {subtitle}
        </Text>
        {!last ? (
          <FieldGuide
            message="Tip: log a shot first when you can — symptom check-ins then line up with your dose week for doctor reports."
            style={{ marginTop: 8, marginBottom: 4 }}
          />
        ) : (
          <FieldGuide
            message="Even a quick “Feeling Great” helps your clinician see the week — optional but useful."
            style={{ marginTop: 8, marginBottom: 4 }}
          />
        )}

        {/* ─── 1-Tap "Feeling Great" Fast Action ────────── */}
        <Pressable
          onPress={() => {
            Keyboard.dismiss();
            onFeelingGreat();
          }}
          accessibilityRole="button"
          accessibilityLabel="Feeling great today, all clear. Fast-logs zero symptoms."
          style={({ pressed }) => [
            styles.feelingGreatButton,
            {
              backgroundColor: theme.colors.success + '15',
              borderColor: theme.colors.success + '40',
              borderRadius: theme.radii.lg,
              opacity: pressed ? 0.8 : 1,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            },
          ]}
        >
          <Text style={{ fontSize: 20 }}>✨</Text>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.success, fontWeight: '700' }]}>
              Feeling Great Today (All Clear)
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
              1-tap to log 0 symptoms for today.
            </Text>
          </View>
          <Text style={[theme.typography.captionMedium, { color: theme.colors.success }]}>
            Log ›
          </Text>
        </Pressable>

        {/* ─── Intensity rows ─────────────────────────── */}
        <Text
          style={[
            theme.typography.captionMedium,
            { color: theme.colors.textMuted, marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm },
          ]}
        >
          OR RATE SPECIFIC SYMPTOMS
        </Text>
        <View style={[styles.section, { backgroundColor: theme.colors.surface, borderRadius: theme.radii.lg }]}>
          {SIDE_EFFECT_METRICS.map((m, idx) => (
            <View
              key={m}
              style={[
                idx > 0 && { borderTopWidth: 1, borderTopColor: theme.colors.border },
              ]}
            >
              <View style={{ paddingHorizontal: theme.spacing.lg }}>
                <IntensityRow
                  label={METRIC_LABELS[m]}
                  value={metrics[m]}
                  onChange={(v) => setMetric(m, v)}
                />
              </View>
            </View>
          ))}
        </View>

        {/* ─── Quick chips ───────────────────────────── */}
        <Text
          style={[
            theme.typography.captionMedium,
            { color: theme.colors.textMuted, marginTop: theme.spacing.xl, marginBottom: theme.spacing.sm },
          ]}
        >
          ANYTHING ELSE?
        </Text>
        <View style={styles.chipRow}>
          {SIDE_EFFECT_CHIPS.map((c) => (
            <Chip
              key={c}
              label={CHIP_LABELS[c]}
              selected={chips.includes(c)}
              onPress={() => toggleChip(c)}
            />
          ))}
        </View>

        {/* ─── Custom symptoms ───────────────────────── */}
        <Text
          style={[
            theme.typography.captionMedium,
            { color: theme.colors.textMuted, marginTop: theme.spacing.xl, marginBottom: theme.spacing.sm },
          ]}
        >
          SOMETHING NOT LISTED?
        </Text>
        <View style={[styles.customRow]}>
          <TextInput
            value={customDraft}
            onChangeText={setCustomDraft}
            placeholder="e.g. cold sweats"
            placeholderTextColor={theme.colors.textMuted}
            accessibilityLabel="Custom symptom name"
            {...textKeyboardProps(addCustom)}
            style={[
              styles.input,
              theme.typography.body,
              {
                color: theme.colors.text,
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radii.md,
              },
            ]}
          />
          <Button
            label="Add"
            variant="secondary"
            haptic={false}
            onPress={() => {
              Keyboard.dismiss();
              addCustom();
            }}
            disabled={customDraft.trim().length === 0}
            style={{ marginLeft: 8, minWidth: 64 }}
          />
        </View>
        {customs.length > 0 && (
          <View style={[styles.customList]}>
            {customs.map((c, i) => (
              <Pressable
                key={`${c}-${i}`}
                onPress={() => removeCustom(i)}
                accessibilityRole="button"
                accessibilityLabel={`Remove custom symptom: ${c}`}
                style={({ pressed }) => [
                  styles.customPill,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={[theme.typography.caption, { color: theme.colors.text }]}>{c}</Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginLeft: 6 }]}>×</Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text
          style={[
            theme.typography.caption,
            {
              color: theme.colors.textMuted,
              marginTop: 24,
              lineHeight: 18,
              textAlign: 'center',
            },
          ]}
        >
          {SIDE_EFFECT_DISCLAIMER}
        </Text>

        <View style={{ height: 16 }} />
        <Button
          label="Save"
          fullWidth
          size="lg"
          onPress={() => {
            Keyboard.dismiss();
            onSave();
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: {
    marginTop: 24,
    paddingVertical: 4,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  customRow: { flexDirection: 'row', alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
  },
  customList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  customPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  feelingGreatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    marginTop: 16,
  },
});
