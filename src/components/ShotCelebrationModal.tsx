import * as Haptics from 'expo-haptics';
import { Award, Calendar, CheckCircle2, Sparkles, Syringe, X } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Button } from './Button';
import { useTheme } from '../theme/ThemeProvider';

interface ShotCelebrationModalProps {
  visible: boolean;
  zoneLabel: string;
  doseLabel: string;
  nextShotDateStr: string;
  weekCount: number;
  onClose: () => void;
  onShareMilestone?: () => void;
}

export function ShotCelebrationModal({
  visible,
  zoneLabel,
  doseLabel,
  nextShotDateStr,
  weekCount,
  onClose,
  onShareMilestone,
}: ShotCelebrationModalProps): React.ReactElement {
  const theme = useTheme();

  useEffect(() => {
    if (visible) {
      // Celebratory multi-stage haptic feedback
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const timer = setTimeout(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.backdrop}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.primary + '50',
              borderRadius: theme.radii.xl,
            },
          ]}
        >
          {/* Confetti & Sparkles Header Icon */}
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: theme.colors.primary + '20',
                borderColor: theme.colors.primary + '50',
              },
            ]}
          >
            <Sparkles size={36} color={theme.colors.primary} strokeWidth={2.2} />
          </View>

          <Text style={[theme.typography.hero, { color: theme.colors.text, fontSize: 24, textAlign: 'center', marginTop: 16 }]}>
            {weekCount <= 1 ? 'First shot logged!' : `Week ${weekCount} shot logged!`}
          </Text>

          <Text style={[theme.typography.body, { color: theme.colors.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 20 }]}>
            {weekCount <= 1
              ? 'Nice start. Home will walk you through what’s next — weight if needed, then protein and water.'
              : 'Consistency protects your progress. Home shows the next detail to complete today.'}
          </Text>

          {/* Dose & Site Recap */}
          <View
            style={[
              styles.detailBox,
              {
                backgroundColor: theme.colors.surfaceMuted,
                borderColor: theme.colors.border,
                borderRadius: theme.radii.lg,
              },
            ]}
          >
            <View style={styles.detailRow}>
              <CheckCircle2 size={16} color={theme.colors.success} strokeWidth={2.5} />
              <Text style={[theme.typography.captionMedium, { color: theme.colors.text, marginLeft: 8, flex: 1 }]}>
                Dose: <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>{doseLabel}</Text>
              </Text>
            </View>

            <View style={styles.detailRow}>
              <CheckCircle2 size={16} color={theme.colors.success} strokeWidth={2.5} />
              <Text style={[theme.typography.captionMedium, { color: theme.colors.text, marginLeft: 8, flex: 1 }]}>
                Rotated to: <Text style={{ fontWeight: '700' }}>{zoneLabel}</Text>
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Calendar size={16} color={theme.colors.primary} strokeWidth={2.2} />
              <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted, marginLeft: 8, flex: 1 }]}>
                Next shot: <Text style={{ color: theme.colors.text, fontWeight: '600' }}>{nextShotDateStr}</Text>
              </Text>
            </View>
          </View>

          <Button
            label={weekCount <= 1 ? "Continue — what's next" : 'Continue on Home'}
            fullWidth
            size="lg"
            onPress={onClose}
            style={{ marginTop: 20 }}
          />

          {onShareMilestone && (weekCount === 1 || weekCount % 4 === 0) ? (
            <Button
              label="Share progress"
              variant="ghost"
              fullWidth
              onPress={() => {
                // Parent closes celebration then opens share after a defer —
                // calling onClose here would race a second modal on iOS.
                onShareMilestone();
              }}
              style={{ marginTop: 8 }}
            />
          ) : null}
        </View>
      </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    padding: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailBox: {
    width: '100%',
    padding: 14,
    borderWidth: 1,
    marginTop: 18,
    gap: 10,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
