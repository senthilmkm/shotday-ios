import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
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
import { Card } from '../../components/Card';
import { padKeyboardProps } from '../../components/KeyboardDoneBar';
import { buildDoctorReport } from '../../domain/doctorReport';
import { buildDoctorReportHtml } from '../../domain/doctorReportPdf';
import {
  trackingGapsForDoctorReport,
  type TrackingGap,
} from '../../domain/trackingReadiness';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppStackParamList } from '../../navigation/AppNavigator';
import { deferPresentation } from '../../utils/deferPresentation';
import { safeGoBack } from '../../utils/safeGoBack';
import { shareHtmlAsPdf } from '../../utils/sharePdf';
import { destinationForDoctorReportGap } from './doctorReportGapNav';

type Nav = NativeStackNavigationProp<AppStackParamList, 'DoctorReport'>;

const INCLUDED = [
  'Current drug + dose',
  'Injection history',
  'Missed / late shots',
  'Side effects by week',
  'Weight trend',
  'Protein & hydration trend',
  'Calories (logged days)',
  'Fiber (logged days)',
  'Refill history',
];

export function DoctorReportScreen(): React.ReactElement {
  const theme = useTheme();
  const navigation = useNavigation<Nav>();
  const { db, updateDb } = useShotdayDb();
  const [notes, setNotes] = useState('');
  const [sharing, setSharing] = useState(false);

  const now = useMemo(() => new Date(), [db]);
  const report = useMemo(() => buildDoctorReport(db, now, notes), [db, notes, now]);
  const gaps = useMemo(() => trackingGapsForDoctorReport(db, now), [db, now]);
  const proteinLoggedDays = report.proteinTrend.days.filter((day) => day.proteinG > 0);
  const proteinHits = proteinLoggedDays.filter((day) => day.hitTarget === true).length;

  const openGap = (gap: TrackingGap): void => {
    Haptics.selectionAsync().catch(() => {});
    const dest = destinationForDoctorReportGap(gap.id);
    // Doctor Report is a stack modal — wait for dismiss/transition before
    // opening DoseLadder or Home's weight sheet (iOS presentation race).
    deferPresentation(() => {
      if (dest.kind === 'stack') {
        navigation.navigate(dest.screen);
        return;
      }
      navigation.navigate('MainTabs', dest.params);
    });
  };

  useEffect(() => {
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      reviewPrompt: {
        ...prev.reviewPrompt,
        doctorReportViewedAt: prev.reviewPrompt.doctorReportViewedAt ?? nowIso,
      },
    }));
  }, [updateDb]);

  const onShare = async (): Promise<void> => {
    Keyboard.dismiss();
    if (gaps.length > 0) {
      Alert.alert(
        'Share with a thinner report?',
        `${gaps[0]!.title}${gaps.length > 1 ? ` (plus ${gaps.length - 1} more)` : ''} can make this summary less useful for your clinician. You can still share now.`,
        [
          { text: 'Keep editing', style: 'cancel' },
          {
            text: 'Fix first',
            onPress: () => openGap(gaps[0]!),
          },
          {
            text: 'Share anyway',
            onPress: () => {
              // Wait for Alert dismiss before presenting the iOS share sheet.
              deferPresentation(() => {
                void shareReport();
              });
            },
          },
        ],
      );
      return;
    }
    await shareReport();
  };

  const shareReport = async (): Promise<void> => {
    if (sharing) return;
    setSharing(true);
    try {
      Haptics.selectionAsync().catch(() => {});
      const freshReport = buildDoctorReport(db, new Date(), notes);
      await shareHtmlAsPdf(
        buildDoctorReportHtml(freshReport),
        `Shotday-Doctor-Report-${new Date().toISOString().slice(0, 10)}`,
      );
    } catch {
      Alert.alert(
        'Could not create PDF',
        'Try again in a moment. PDF sharing needs an App Store / TestFlight build of Shotday.',
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <GestureHandlerRootView style={styles.flex}>
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.headerRow, { paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm }]}>
        <View style={{ flex: 1 }}>
          <Text style={[theme.typography.title, { color: theme.colors.text }]}>
            Doctor report
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
            Add notes, then share a PDF progress summary with your clinician.
          </Text>
        </View>
        <Pressable
          onPress={() => safeGoBack(navigation)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close doctor report"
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
        style={styles.flex}
        contentContainerStyle={{
          padding: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          // Clear sticky Share bar so preview / notes aren't buried.
          paddingBottom: theme.spacing.lg + 72,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <Card style={{ marginBottom: theme.spacing.md }}>
          <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
            REPORT INCLUDES
          </Text>
          <View style={{ marginTop: 10 }}>
            {INCLUDED.map((item) => (
              <Text key={item} style={[theme.typography.caption, { color: theme.colors.text, marginTop: 4 }]}>
                ✓ {item}
              </Text>
            ))}
          </View>
        </Card>

        {gaps.length > 0 ? (
          <Card style={{ marginBottom: theme.spacing.md }} accent>
            <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
              MAKE THIS REPORT STRONGER
            </Text>
            <Text
              style={[
                theme.typography.caption,
                { color: theme.colors.textMuted, marginTop: 6, lineHeight: 18 },
              ]}
            >
              Optional — fill these when you can so your clinician sees a fuller picture. Sharing still works.
            </Text>
            {gaps.map((gap) => (
              <Pressable
                key={gap.id}
                onPress={() => openGap(gap)}
                accessibilityRole="button"
                accessibilityLabel={gap.title}
                style={({ pressed }) => [{ marginTop: 12, opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                  {gap.title}
                </Text>
                <Text
                  style={[
                    theme.typography.caption,
                    { color: theme.colors.textMuted, marginTop: 2, lineHeight: 17 },
                  ]}
                >
                  {gap.detail}
                </Text>
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary, marginTop: 4 }]}>
                  {gap.cta}
                </Text>
              </Pressable>
            ))}
          </Card>
        ) : null}

        <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted, marginBottom: 8 }]}>
          NOTES FOR YOUR DOCTOR
        </Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          multiline
          textAlignVertical="top"
          placeholder="Add questions, symptoms, concerns, or dose changes you want to discuss."
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel="Notes for your doctor"
          {...padKeyboardProps()}
          style={[
            styles.notesInput,
            theme.typography.body,
            {
              color: theme.colors.text,
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.lg,
            },
          ]}
        />

        <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted, marginTop: 24, marginBottom: 8 }]}>
          QUICK PREVIEW
        </Text>
        <Card>
          <PreviewRow
            label="Medication"
            value={`${report.currentMedication.drug || 'Not set'} · ${report.currentMedication.doseLabel || 'Dose not set'}`}
          />
          <PreviewRow label="Injections" value={`${report.injectionHistory.length} in last 90 days`} />
          <PreviewRow
            label="Missed / late"
            value={
              report.missedLateShots.length === 0
                ? 'None detected'
                : `${report.missedLateShots.length} item${report.missedLateShots.length === 1 ? '' : 's'}`
            }
          />
          <PreviewRow
            label="Symptoms"
            value={
              report.sideEffectsByWeek.length === 0
                ? 'No check-ins yet'
                : `${report.sideEffectsByWeek.length} week${report.sideEffectsByWeek.length === 1 ? '' : 's'} summarized`
            }
          />
          <PreviewRow
            label="Weight"
            value={
              report.weightTrend.change === null
                ? 'Add 2 weights to show trend'
                : `${report.weightTrend.change > 0 ? '+' : ''}${report.weightTrend.change} ${report.weightTrend.unit}`
            }
          />
          <PreviewRow
            label="Protein"
            value={
              report.proteinTrend.targetG === null
                ? 'Weight needed for target'
                : proteinLoggedDays.length === 0
                  ? 'No protein logged yet'
                  : `${proteinHits} of ${proteinLoggedDays.length} logged days hit target`
            }
          />
          <PreviewRow
            label="Calories"
            value={
              report.calorieTrend.avgOnLoggedDays == null || report.calorieTrend.loggedDays === 0
                ? 'No calorie logs yet'
                : `Avg ~${Math.round(report.calorieTrend.avgOnLoggedDays)} cal on ${report.calorieTrend.loggedDays} of last ${report.calorieTrend.windowDays} days`
            }
          />
          <PreviewRow
            label="Fiber"
            value={
              report.fiberTrend.avgOnLoggedDays == null || report.fiberTrend.loggedDays === 0
                ? 'No fiber logs yet'
                : `Avg ~${Math.round(report.fiberTrend.avgOnLoggedDays)} g on ${report.fiberTrend.loggedDays} of last ${report.fiberTrend.windowDays} days`
            }
          />
          <PreviewRow label="Refills" value={`${report.refillHistory.length} event${report.refillHistory.length === 1 ? '' : 's'}`} last />
        </Card>

        <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 16, lineHeight: 18 }]}>
          Shotday is a tracking tool, not medical advice. Review this report with your prescriber before making medication changes.
        </Text>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: theme.colors.bg,
            borderTopColor: theme.colors.border,
            paddingHorizontal: theme.spacing.lg,
            paddingTop: theme.spacing.md,
            paddingBottom: theme.spacing.lg,
          },
        ]}
      >
        <Button
          label={sharing ? 'Preparing PDF…' : 'Share PDF report'}
          fullWidth
          size="lg"
          loading={sharing}
          disabled={sharing}
          onPress={() => {
            void onShare();
          }}
        />
      </View>
    </SafeAreaView>
    </GestureHandlerRootView>
  );
}

function PreviewRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}): React.ReactElement {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.previewRow,
        {
          borderBottomColor: theme.colors.border,
          borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
        {label}
      </Text>
      <Text style={[theme.typography.captionMedium, { color: theme.colors.text, flex: 1, textAlign: 'right' }]}>
        {value}
      </Text>
    </View>
  );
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
  notesInput: {
    minHeight: 132,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 12,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
