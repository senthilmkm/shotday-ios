import { useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { DateTimePickerSheet } from '../../components/DateTimePickerSheet';
import { FieldGuide } from '../../components/FieldGuide';
import { ShareableProgressCard } from '../../components/ShareableProgressCard';
import { ShotCelebrationModal } from '../../components/ShotCelebrationModal';
import { checkDoseSafety, type DoseSafety } from '../../domain/doseSafety';
import { hotZones, lastUsedZone, suggestNextZone } from '../../domain/rotation';
import { useProAccess } from '../../hooks/useProAccess';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import type { AppStackParamList } from '../../navigation/AppNavigator';
import type { MainTabsParamList } from '../../navigation/MainTabs';
import { useTheme } from '../../theme/ThemeProvider';
import type { Injection, InjectionZone } from '../../types/domain';
import { queueComfortToast } from '../../utils/comfortToast';
import { deferPresentation } from '../../utils/deferPresentation';
import { BodyDiagramSvg } from './BodyDiagramSvg';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabsParamList, 'Shot'>,
  NativeStackNavigationProp<AppStackParamList>
>;

const ZONE_LABEL: Record<InjectionZone, string> = {
  BELLY_UL: 'Upper-left belly',
  BELLY_UR: 'Upper-right belly',
  BELLY_LL: 'Lower-left belly',
  BELLY_LR: 'Lower-right belly',
  THIGH_L: 'Left thigh',
  THIGH_R: 'Right thigh',
  ARM_L: 'Left arm',
  ARM_R: 'Right arm',
  OTHER: 'Other site',
};

interface BodyDiagramScreenProps {
  /** Optional callback so the home screen can dismiss the modal after logging. */
  onLogged?: () => void;
}

/** How far back can we let users backdate a forgotten log? */
const MAX_BACKDATE_DAYS = 14;

/**
 * Body diagram + injection logger.
 *
 * Layout: SafeAreaView (top edge only — tab bar handles bottom). The body
 * diagram + legend are scrollable in case of very small phones, but the
 * "You selected …" + "Log injection" footer is **pinned above the tab
 * bar** so it's always visible without scrolling. This is the highest-
 * traffic action in the app and the user explicitly asked for it not
 * to be buried.
 *
 * SVG dimensions are computed from screen *height* (not width) so the
 * 1:2-aspect figure fits inside the visible area on most phones.
 *
 * Backdating: the user can tap "Logged earlier?" to record a shot they
 * forgot to log at the time. Without this, a forgotten Sunday log
 * shifts the post-shot window, side-effect days, adherence ring, and
 * refill count by a full day — all of which corrupt downstream data.
 */
export function BodyDiagramScreen({ onLogged }: BodyDiagramScreenProps): React.ReactElement {
  const theme = useTheme();
  const navigation = useNavigation<Nav>();
  const { hasProAccess } = useProAccess();
  const { db, updateDb } = useShotdayDb();
  const [pendingZone, setPendingZone] = useState<InjectionZone | null>(() =>
    suggestNextZone(db.injections),
  );
  const [zoneTouched, setZoneTouched] = useState(false);
  /** null = use wall-clock "now" at log time (avoids stale tab mount date). */
  const [customTakenAt, setCustomTakenAt] = useState<Date | null>(null);
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const takenAt = customTakenAt ?? new Date();

  const { height: windowHeight } = useWindowDimensions();
  const svgHeight = Math.min(Math.max(windowHeight - 360, 260), 500);
  const svgWidth = svgHeight / 2;

  const last = useMemo(() => lastUsedZone(db.injections), [db.injections]);
  const suggested = useMemo(() => suggestNextZone(db.injections), [db.injections]);
  // Zones the user has hit ≥2 times in the last 4 shots — surfaced
  // as a soft warning when they tap into one. Doesn't block the log;
  // the user is the source of truth on what their tissue feels like.
  const hot = useMemo(() => hotZones(db.injections), [db.injections]);
  const isPendingHot = pendingZone !== null && hot.has(pendingZone);

  const zoneStates = useMemo(() => {
    const map: Partial<Record<InjectionZone, { fill: string; stroke: string; pulsing?: boolean }>> = {};
    if (last) {
      map[last] = { fill: theme.colors.zoneStale, stroke: theme.colors.textMuted };
    }
    if (pendingZone) {
      map[pendingZone] = { fill: theme.colors.primary, stroke: theme.colors.primary };
    } else {
      map[suggested] = {
        fill: theme.colors.surface,
        stroke: theme.colors.highlight,
        pulsing: true,
      };
    }
    return map;
  }, [last, suggested, pendingZone, theme]);

  React.useEffect(() => {
    if (zoneTouched) return;
    setPendingZone(suggestNextZone(db.injections));
  }, [db.injections, zoneTouched]);

  const onZonePress = (zone: InjectionZone): void => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setZoneTouched(true);
    setPendingZone(zone);
  };

  const isBackdated = customTakenAt !== null;

  const [celebrationData, setCelebrationData] = useState<{
    zoneLabel: string;
    doseLabel: string;
    nextDateStr: string;
    weekCount: number;
  } | null>(null);
  const [shareCardOpen, setShareCardOpen] = useState(false);

  /**
   * Append a brand-new injection for the currently selected zone.
   * No safety checks here — callers must have run them first.
   */
  const appendInjection = (_catchUp: boolean): void => {
    if (!pendingZone) return;
    const effectiveTakenAt = customTakenAt ?? new Date();
    const newInjection: Injection = {
      id: `inj-${Date.now()}`,
      takenAt: effectiveTakenAt.toISOString(),
      zone: pendingZone,
      doseMg: db.profile.currentDoseMg,
    };
    const nextLifetimeCount = Math.max(
      db.profile.lifetimeInjectionsCount ?? 0,
      db.injections.length,
    ) + 1;
    updateDb((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        lifetimeInjectionsCount: Math.max(prev.profile.lifetimeInjectionsCount ?? 0, nextLifetimeCount),
      },
      injections: [newInjection, ...prev.injections],
    }));

    const weekCount = db.injections.length + 1;
    const nextDate = new Date(effectiveTakenAt);
    nextDate.setDate(nextDate.getDate() + 7);
    const nextDateStr = nextDate.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

    setCelebrationData({
      zoneLabel: ZONE_LABEL[pendingZone],
      doseLabel: db.profile.currentDoseLabel || `${db.profile.currentDoseMg} mg`,
      nextDateStr,
      weekCount,
    });

    setPendingZone(null);
    setCustomTakenAt(null);
  };

  /**
   * Replace an existing injection (same id) with a new one whose zone +
   * timestamp reflect the user's correction. Keeps the rest of history
   * intact. Used when the safety check returns BLOCK_REPLACE.
   */
  const replaceInjection = (existingId: string): void => {
    if (!pendingZone) return;
    const effectiveTakenAt = customTakenAt ?? new Date();
    const replacement: Injection = {
      id: existingId,
      takenAt: effectiveTakenAt.toISOString(),
      zone: pendingZone,
      doseMg: db.profile.currentDoseMg,
    };
    updateDb((prev) => ({
      ...prev,
      injections: prev.injections.map((i) => (i.id === existingId ? replacement : i)),
    }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setPendingZone(null);
    setCustomTakenAt(null);
    onLogged?.();
    navigation.navigate('Home');
  };

  const onLog = (): void => {
    if (!pendingZone) {
      Alert.alert(
        'Pick an injection site',
        'Tap a zone on the diagram so Shotday can track site rotation for you and your clinician.',
      );
      return;
    }

    if (!(db.profile.currentDoseMg > 0)) {
      Alert.alert(
        'Set your dose first?',
        'A dose makes shot history and doctor reports accurate. You can still log the site now if you prefer.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Set dose',
            onPress: () =>
              deferPresentation(() => {
                navigation.navigate('DoseLadder');
              }),
          },
          {
            text: 'Log without dose',
            style: 'destructive',
            // Defer: nested Alert (dose safety) in the same tick as this
            // Alert dismiss is often dropped on iOS — looks like a dead tap.
            onPress: () => deferPresentation(() => commitLogWithSafety()),
          },
        ],
      );
      return;
    }

    commitLogWithSafety();
  };

  const commitLogWithSafety = (): void => {
    if (!pendingZone) return;

    const effectiveTakenAt = customTakenAt ?? new Date();
    const safety: DoseSafety = checkDoseSafety(db.injections, effectiveTakenAt);

    if (safety.kind === 'OK') {
      appendInjection(false);
      return;
    }

    if (safety.kind === 'BLOCK_REPLACE') {
      const existingTime = new Date(safety.existing.takenAt);
      const dayLabel = sameDay(existingTime, new Date())
        ? 'today'
        : `on ${existingTime.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
      const timeStr = existingTime.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      Alert.alert(
        `Already logged ${dayLabel}`,
        `You logged a ${safety.existing.doseMg} mg shot at ${timeStr}. GLP-1 medications are once-weekly — recording a second on the same day is not recommended.\n\nIf the earlier log was wrong, replace it.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace earlier log',
            style: 'destructive',
            onPress: () => deferPresentation(() => replaceInjection(safety.existing.id)),
          },
        ],
      );
      return;
    }

    // safety.kind === 'WARN_TOO_SOON'
    const dayLabel = safety.daysAgo === 1 ? '1 day' : `${safety.daysAgo} days`;
    Alert.alert(
      'Too soon since the closest shot?',
      `Closest existing shot is ${dayLabel} away. GLP-1 medications are taken once a week.\n\nOnly continue if this is a catch-up for a missed dose, or you're correcting a wrong-day log. If unsure, talk to your prescriber.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log anyway',
          style: 'destructive',
          // Defer celebration Modal until this Alert finishes dismissing.
          onPress: () => deferPresentation(() => appendInjection(true)),
        },
      ],
    );
  };

  const minBackdate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - MAX_BACKDATE_DAYS);
    return d;
  }, []);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top']}>
      <View style={[styles.header, { padding: theme.spacing.lg, paddingBottom: theme.spacing.sm }]}>
        <Text style={[theme.typography.title, { color: theme.colors.text }]}>Log this week's shot</Text>
        <Pressable
          onPress={() => navigation.navigate('DoseLadder')}
          accessibilityRole="button"
          accessibilityLabel="Current dose. Tap to change."
          hitSlop={8}
        >
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
            {shotDoseSummary(
              db.profile.drug,
              db.profile.customDrugName,
              db.profile.currentDoseLabel,
              db.profile.currentDoseMg,
            )}
            {' · '}
            <Text style={{ color: theme.colors.primary }}>Change dose</Text>
          </Text>
        </Pressable>
        <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
          Suggested site is highlighted — tap Log when ready, or pick another spot.
        </Text>
        {!(db.profile.currentDoseMg > 0) ? (
          <FieldGuide
            required
            message="Set a dose (tap Change dose) so future logs and doctor reports show the right strength."
            style={{ marginTop: 10 }}
          />
        ) : null}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.svgWrap}>
          <BodyDiagramSvg
            width={svgWidth}
            height={svgHeight}
            zoneStates={zoneStates}
            idleStyle={{ fill: theme.colors.surface, stroke: theme.colors.border }}
            outline={theme.colors.textMuted}
            body={theme.colors.surface}
            onZonePress={onZonePress}
          />
        </View>
        <View style={styles.legendRow}>
          <Legend color={theme.colors.highlight} label="Suggested" />
          <Legend color={theme.colors.zoneStale} label="Last week" />
          <Legend color={theme.colors.primary} label="Selected" />
        </View>
        <Text
          style={[
            theme.typography.caption,
            {
              color: theme.colors.textMuted,
              textAlign: 'center',
              marginTop: 8,
              fontSize: 11,
            },
          ]}
        >
          The figure faces you — your right arm is on the right of the screen.
        </Text>
      </ScrollView>

      {/* Pinned footer — always visible above the tab bar. */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: theme.colors.bg,
            borderTopColor: theme.colors.border,
            paddingHorizontal: theme.spacing.lg,
            paddingTop: theme.spacing.lg,
            // Tab navigator already reserves the tab bar + home indicator.
            // Extra tabBarHeight here floated the CTA with a large dead gap.
            paddingBottom: theme.spacing.md,
          },
        ]}
      >
        <View
          style={[
            styles.selectionPill,
            {
              backgroundColor: theme.colors.surfaceMuted,
              borderRadius: theme.radii.md,
              padding: theme.spacing.md,
              marginBottom: theme.spacing.sm,
            },
          ]}
        >
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>SELECTED</Text>
          <Text
            style={[
              theme.typography.bodyMedium,
              { color: pendingZone ? theme.colors.text : theme.colors.textMuted, marginTop: 2 },
            ]}
          >
            {pendingZone ? ZONE_LABEL[pendingZone] : 'Tap a zone above'}
          </Text>
          {isPendingHot && (
            <Text
              style={[
                theme.typography.caption,
                {
                  color: theme.colors.warning,
                  marginTop: 4,
                  fontStyle: 'italic',
                },
              ]}
            >
              You've used this zone a lot lately. Consider a fresh spot to protect your tissue.
            </Text>
          )}
          <View style={styles.timeRow}>
            <Text
              style={[
                theme.typography.caption,
                { color: isBackdated ? theme.colors.warning : theme.colors.textMuted, marginTop: 2 },
              ]}
            >
              {isBackdated ? `Logging for ${formatTakenAt(takenAt)}` : `Logging for now (${formatTakenAt(takenAt)})`}
            </Text>
            <Pressable
              onPress={() => setPickerOpen(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={isBackdated ? 'Change the recorded time' : 'Log a forgotten shot from earlier'}
            >
              {({ pressed }) => (
                <Text
                  style={[
                    theme.typography.caption,
                    {
                      color: theme.colors.primary,
                      opacity: pressed ? 0.6 : 1,
                      marginTop: 2,
                    },
                  ]}
                >
                  {isBackdated ? 'Change' : 'Logged earlier?'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
        {!pendingZone ? (
          <FieldGuide message="Tap a body zone above, then log — required for site tracking." />
        ) : null}
        <Button
          label="Log injection"
          fullWidth
          size="lg"
          onPress={onLog}
          style={{ marginTop: pendingZone ? 0 : 8 }}
        />
      </View>

      <DateTimePickerSheet
        visible={pickerOpen}
        mode="datetime"
        title="When was this shot?"
        initialDate={takenAt}
        minimumDate={minBackdate}
        maximumDate={new Date()}
        onClose={() => setPickerOpen(false)}
        onConfirm={(d) => setCustomTakenAt(d)}
      />

      <ShotCelebrationModal
        visible={celebrationData !== null}
        zoneLabel={celebrationData?.zoneLabel ?? ''}
        doseLabel={celebrationData?.doseLabel ?? ''}
        nextShotDateStr={celebrationData?.nextDateStr ?? ''}
        weekCount={celebrationData?.weekCount ?? 1}
        onClose={() => {
          setCelebrationData(null);
          onLogged?.();
          queueComfortToast('Shot logged — you’re on track');
          // Wait for celebration dismiss before tab switch (iOS modal race).
          deferPresentation(() => {
            navigation.navigate('Home');
          });
        }}
        onShareMilestone={
          hasProAccess
            ? () => {
                setCelebrationData(null);
                // Wait for celebration dismiss before opening share sheet (iOS).
                deferPresentation(() => {
                  setShareCardOpen(true);
                });
              }
            : undefined
        }
      />

      <ShareableProgressCard
        visible={shareCardOpen}
        db={db}
        onClose={() => {
          setShareCardOpen(false);
          onLogged?.();
          deferPresentation(() => {
            navigation.navigate('Home');
          });
        }}
      />
    </SafeAreaView>
  );
}

function shotDoseSummary(
  drug: string,
  customName: string | null | undefined,
  doseLabel: string | null | undefined,
  doseMg: number,
): string {
  const name =
    drug === 'OTHER' && customName
      ? customName
      : drug.charAt(0) + drug.slice(1).toLowerCase().replace(/_/g, ' ');
  if (doseLabel && doseLabel.trim()) return `${name} · ${doseLabel}`;
  if (doseMg > 0) return `${name} · ${doseMg} mg`;
  return `${name} · dose not set`;
}

function Legend({ color, label }: { color: string; label: string }): React.ReactElement {
  const theme = useTheme();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color, borderColor: color }]} />
      <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginLeft: 6 }]}>{label}</Text>
    </View>
  );
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatTakenAt(d: Date): string {
  const now = new Date();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay(d, now)) return `today, ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (sameDay(d, yesterday)) return `yesterday, ${time}`;
  const date = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return `${date}, ${time}`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {},
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 8 },
  svgWrap: { alignItems: 'center', marginVertical: 4 },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 10 },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  selectionPill: {},
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
});
