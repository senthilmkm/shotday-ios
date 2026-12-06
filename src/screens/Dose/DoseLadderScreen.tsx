import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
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
import { Button } from '../../components/Button';
import { padKeyboardProps } from '../../components/KeyboardDoneBar';
import { useBottomSafePad } from '../../hooks/useBottomSafePad';
import { DOSE_CHANGE_DISCLAIMER } from '../../copy/disclaimers';
import {
  daysUntilEligibleToBump,
  isOffLadder,
  ladderIdForDrug,
  nextRung,
  rungIndexForMg,
  rungsForDrug,
  STANDARD_ESCALATION_INTERVAL_DAYS,
} from '../../domain/dose';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { useTheme } from '../../theme/ThemeProvider';
import type { DoseRung } from '../../types/domain';
import type { AppStackParamList } from '../../navigation/AppNavigator';
import { parseLocaleNumber } from '../../utils/parseLocaleNumber';
import { safeGoBack } from '../../utils/safeGoBack';

type Nav = NativeStackNavigationProp<AppStackParamList>;

export function DoseLadderScreen(): React.ReactElement {
  const theme = useTheme();
  const sheetBottomPad = useBottomSafePad(20);
  const navigation = useNavigation<Nav>();
  const { db, updateDb } = useShotdayDb();

  const ladder = ladderIdForDrug(db.profile.drug);
  const rungs = rungsForDrug(db.profile.drug);
  const isCustom = rungs.length === 0;
  const currentMg = db.profile.currentDoseMg;
  const currentIdx = rungIndexForMg(db.profile.drug, currentMg);
  const upcoming = nextRung(db.profile.drug, currentMg);
  const stranded = isOffLadder(db.profile.drug, currentMg);

  const lastChange = db.doseHistory[db.doseHistory.length - 1];
  const today = useMemo(() => new Date(), []);
  const daysToBump = lastChange
    ? daysUntilEligibleToBump(new Date(lastChange.startedAt), today)
    : 0;
  const eligible = daysToBump === 0;

  const [customOpen, setCustomOpen] = useState(false);
  const [customUnit, setCustomUnit] = useState<'MG' | 'UNITS'>('MG');
  const [customMg, setCustomMg] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const commit = (label: string, mg: number): void => {
    updateDb((prev) => ({
      ...prev,
      profile: { ...prev.profile, currentDoseMg: mg, currentDoseLabel: label },
      doseHistory: [
        ...prev.doseHistory,
        { id: `dose-${Date.now()}`, startedAt: new Date().toISOString(), label, mg },
      ],
    }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  /**
   * Pick any rung. Must work when dose is unset or off-ladder (currentIdx < 0) —
   * previously those taps were no-ops. Avoid nested Alert.alert (iOS often
   * drops the second sheet, which felt like “can’t select doses”).
   */
  const selectRung = (rung: DoseRung): void => {
    // Same mg + same label → already current. Allow label-only switch
    // (e.g. "25 units" → "0.25 mg") when labels differ.
    if (sameMg(rung.mg, currentMg) && rung.label === (db.profile.currentDoseLabel || '')) return;

    // Unset or off-ladder: any tap sets the dose.
    if (currentIdx < 0 || currentMg <= 0 || stranded) {
      Alert.alert(
        `Set dose to ${rung.label}?`,
        'Future shots will use this dose. Past logs stay as they were.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Set dose', onPress: () => commit(rung.label, rung.mg) },
        ],
      );
      return;
    }

    const goingUp = rung.mg > currentMg;
    if (goingUp && !eligible) {
      Alert.alert(
        `Change to ${rung.label}?`,
        `Standard practice is ${STANDARD_ESCALATION_INTERVAL_DAYS} days per dose. ${daysToBump} day${daysToBump === 1 ? '' : 's'} left on ${db.profile.currentDoseLabel || 'this dose'}. Change only if your clinician directed it.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Change anyway',
            style: 'destructive',
            onPress: () => commit(rung.label, rung.mg),
          },
        ],
      );
      return;
    }

    Alert.alert(
      goingUp ? `Move up to ${rung.label}?` : `Step back to ${rung.label}?`,
      goingUp
        ? 'Future shots will be logged at this dose. Past entries are preserved.'
        : 'Use this if your clinician lowered your dose or side effects became too strong.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: goingUp ? 'default' : 'destructive',
          onPress: () => commit(rung.label, rung.mg),
        },
      ],
    );
  };

  const onSaveCustom = (): void => {
    const val = parseLocaleNumber(customMg);
    if (!Number.isFinite(val) || val <= 0) {
      setCustomError(
        `Enter a positive number of ${customUnit === 'MG' ? 'milligrams' : 'units'}.`,
      );
      return;
    }
    if (customUnit === 'UNITS' && Math.round(val) < 1) {
      setCustomError('Enter at least 1 syringe unit.');
      return;
    }
    const label = customUnit === 'MG' ? `${val} mg` : `${Math.round(val)} units`;
    const mg = customUnit === 'MG' ? val : Math.round(val) / 100;
    setCustomError(null);
    commit(label, mg);
    setCustomMg('');
    setCustomOpen(false);
  };

  return (
    <GestureHandlerRootView style={styles.flex}>
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.headerRow, { paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm }]}>
        <View style={{ flex: 1 }}>
          <Text style={[theme.typography.title, { color: theme.colors.text }]}>Dose ladder</Text>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
            {db.profile.drug === 'OTHER' && db.profile.customDrugName
              ? db.profile.customDrugName
              : prettyDrug(db.profile.drug)}
            {!isCustom && ` · ${ladder === 'SEMAGLUTIDE' ? 'semaglutide' : 'tirzepatide'}`}
          </Text>
        </View>
        <Pressable
          onPress={() => safeGoBack(navigation)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close dose ladder"
          style={({ pressed }) => [
            styles.closeButton,
            {
              backgroundColor: theme.colors.surface,
              borderRadius: 999,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <X size={18} color={theme.colors.text} strokeWidth={2} />
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: theme.spacing.lg, paddingTop: 0, paddingBottom: theme.spacing['2xl'] }}
      >

        {/* ─── Eligibility / off-ladder banner ──────────────── */}
        <View
          style={[
            styles.banner,
            {
              backgroundColor: stranded
                ? theme.colors.surface
                : eligible
                  ? theme.colors.surfaceMuted
                  : theme.colors.surface,
              borderColor: stranded
                ? theme.colors.warning
                : eligible
                  ? theme.colors.primary
                  : theme.colors.border,
              borderRadius: theme.radii.md,
            },
          ]}
        >
          <Text
            style={[
              theme.typography.captionMedium,
              {
                color: stranded
                  ? theme.colors.warning
                  : eligible
                    ? theme.colors.primary
                    : theme.colors.textMuted,
              },
            ]}
          >
            {stranded
              ? 'OFF THE STANDARD LADDER'
              : currentMg <= 0
                ? 'PICK A STARTING DOSE'
                : eligible
                  ? 'WHEN YOU’RE READY'
                  : `${daysToBump} DAY${daysToBump === 1 ? '' : 'S'} LEFT ON THIS DOSE`}
          </Text>
          <Text style={[theme.typography.body, { color: theme.colors.text, marginTop: 4 }]}>
            {stranded
              ? `${db.profile.currentDoseLabel || `${currentMg} mg`} isn\u2019t a standard ${prettyDrug(db.profile.drug).toLowerCase()} dose. Tap any dose below to align, or enter a custom dose if your clinician set this on purpose.`
              : currentMg <= 0
                ? 'Tap a dose below. You can change it anytime.'
                : eligible
                  ? upcoming
                    ? `If ready, tap ${upcoming.label} (or any other) when your clinician agrees — no rush.`
                    : 'You\u2019re at the top of the ladder. Tap a lower dose to step back if your clinician agrees.'
                  : `Tap any dose to change. Clinicians often wait ${STANDARD_ESCALATION_INTERVAL_DAYS} days between increases — stay where you are until then if that feels right.`}
          </Text>
        </View>

        {/* ─── Ladder visualization ─────────────────────────── */}
        {!isCustom ? (
          <View style={{ marginTop: 24 }}>
            {[...rungs].reverse().map((rung) => {
              const isCurrent = sameMg(rung.mg, currentMg);
              const isPast = currentIdx >= 0 && rung.mg < currentMg && !isCurrent;
              const isFuture = currentIdx >= 0 && rung.mg > currentMg && !isCurrent;
              const isNextStep = upcoming != null && sameMg(upcoming.mg, rung.mg);
              return (
                <Pressable
                  key={rung.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isCurrent, disabled: isCurrent }}
                  accessibilityLabel={
                    isCurrent
                      ? `${rung.label}, current dose`
                      : isNextStep
                        ? `${rung.label}, next step if ready`
                        : isPast
                          ? `${rung.label}, previous dose`
                          : `${rung.label}`
                  }
                  accessibilityHint={isCurrent ? undefined : 'Sets this as your current dose'}
                  onPress={() => selectRung(rung)}
                  style={({ pressed }) => [
                    styles.rung,
                    {
                      backgroundColor: isCurrent
                        ? theme.colors.primary
                        : isNextStep
                          ? theme.colors.surfaceMuted
                          : theme.colors.surface,
                      borderColor: isCurrent
                        ? theme.colors.primary
                        : isNextStep
                          ? theme.colors.primary
                          : theme.colors.border,
                      borderRadius: theme.radii.md,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View style={styles.rungLeft}>
                    <Text
                      style={[
                        theme.typography.heading,
                        { color: isCurrent ? theme.colors.onPrimary : theme.colors.text },
                      ]}
                    >
                      {rung.label}
                    </Text>
                  </View>
                  <View style={styles.rungRight}>
                    {isCurrent && (
                      <Text style={[theme.typography.captionMedium, { color: theme.colors.onPrimary }]}>
                        Current
                      </Text>
                    )}
                    {isNextStep && !isCurrent && (
                      <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                        If ready
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={{ marginTop: 24 }}>
            <Text style={[theme.typography.body, { color: theme.colors.textMuted }]}>
              No standard ladder for {db.profile.customDrugName || 'this drug'}. Use the custom button below
              to log dose changes.
            </Text>
          </View>
        )}

        {/* ─── Custom override ──────────────────────────────── */}
        <Button
          label="Enter a custom dose"
          variant="ghost"
          fullWidth
          haptic={false}
          onPress={() => {
            setCustomError(null);
            setCustomOpen(true);
          }}
          style={{ marginTop: 24 }}
        />

        <Text
          style={[
            theme.typography.caption,
            {
              color: theme.colors.textMuted,
              marginTop: 16,
              lineHeight: 18,
              textAlign: 'center',
            },
          ]}
        >
          {DOSE_CHANGE_DISCLAIMER}
        </Text>

        {/* ─── Recent history ───────────────────────────────── */}
        {db.doseHistory.length > 0 && (
          <>
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 32, marginBottom: 12 },
              ]}
            >
              HISTORY
            </Text>
            {[...db.doseHistory].reverse().slice(0, 6).map((h) => (
              <View
                key={h.id}
                style={[
                  styles.historyRow,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>{h.label}</Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                  {prettyDate(new Date(h.startedAt))}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {/* ─── Custom-dose modal ─────────────────────────── */}
      <Modal animationType="slide" transparent visible={customOpen} onRequestClose={() => setCustomOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setCustomOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss custom dose sheet"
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
            <Text style={[theme.typography.heading, { color: theme.colors.text }]}>Custom dose</Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Use this for off-ladder, micro-doses, or compounded insulin syringe units.
            </Text>

            {/* Unit Switcher */}
            <View style={[styles.segmentedWrapper, { backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radii.md, marginTop: 14 }]}>
              <Pressable
                onPress={() => {
                  setCustomUnit('MG');
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                }}
                style={[
                  styles.segmentButton,
                  customUnit === 'MG' && [{ backgroundColor: theme.colors.surface, shadowColor: '#000' }, styles.segmentButtonActive],
                ]}
              >
                <Text style={[theme.typography.captionMedium, { color: customUnit === 'MG' ? theme.colors.text : theme.colors.textMuted, fontWeight: customUnit === 'MG' ? '700' : '500' }]}>
                  Milligrams (mg)
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setCustomUnit('UNITS');
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                }}
                style={[
                  styles.segmentButton,
                  customUnit === 'UNITS' && [{ backgroundColor: theme.colors.surface, shadowColor: '#000' }, styles.segmentButtonActive],
                ]}
              >
                <Text style={[theme.typography.captionMedium, { color: customUnit === 'UNITS' ? theme.colors.primary : theme.colors.textMuted, fontWeight: customUnit === 'UNITS' ? '700' : '500' }]}>
                  Syringe Units
                </Text>
              </Pressable>
            </View>

            <TextInput
              value={customMg}
              onChangeText={(t) => {
                setCustomMg(t);
                setCustomError(null);
              }}
              placeholder={customUnit === 'MG' ? 'e.g. 0.35' : 'e.g. 25'}
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel={customUnit === 'MG' ? 'Custom dose in milligrams' : 'Custom dose in syringe units'}
              {...padKeyboardProps()}
              style={[
                styles.modalInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  borderColor: customError ? theme.colors.warning : theme.colors.border,
                  borderRadius: theme.radii.md,
                },
              ]}
            />
            <Text
              style={[
                theme.typography.caption,
                {
                  color: customError ? theme.colors.warning : theme.colors.textMuted,
                  marginTop: 6,
                  textAlign: 'center',
                },
              ]}
            >
              {customError ??
                (customUnit === 'MG'
                  ? 'milligrams (mg)'
                  : 'insulin syringe units (e.g. U-100 mark)')}
            </Text>
            <Button
              label="Save"
              fullWidth
              size="lg"
              onPress={() => {
                Keyboard.dismiss();
                onSaveCustom();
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
                setCustomError(null);
                setCustomOpen(false);
              }}
              style={{ marginTop: 8 }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
    </GestureHandlerRootView>
  );
}

function prettyDrug(d: string): string {
  return d.charAt(0) + d.slice(1).toLowerCase();
}

/** Ladder mg values are decimals; tolerate tiny float drift from storage/parsing. */
function sameMg(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-6;
}

function prettyDate(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start' },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  banner: {
    marginTop: 24,
    padding: 14,
    borderWidth: 1,
  },
  rung: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 2,
    marginBottom: 8,
  },
  rungLeft: { flex: 1 },
  rungRight: { alignItems: 'flex-end' },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  modalCard: { padding: 24 },
  modalInput: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginTop: 16,
    minHeight: 48,
    textAlign: 'center',
  },
  segmentedWrapper: {
    flexDirection: 'row',
    padding: 3,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  segmentButtonActive: {
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
});
