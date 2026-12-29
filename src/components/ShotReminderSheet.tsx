import { Bell } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useTheme } from '../theme/ThemeProvider';

interface ShotReminderSheetProps {
  visible: boolean;
  shotDayLabel: string;
  notificationsEnabled: boolean;
  onNotNow: () => void;
  onConfirm: () => void;
}

/**
 * One-time soft reminder check-in after the first shot path.
 * Never blocks logging.
 */
export function ShotReminderSheet({
  visible,
  shotDayLabel,
  notificationsEnabled,
  onNotNow,
  onConfirm,
}: ShotReminderSheetProps): React.ReactElement {
  const theme = useTheme();
  const primaryLabel = notificationsEnabled
    ? 'Keep reminders on'
    : 'Turn on shot reminders';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onNotNow}
      accessibilityViewIsModal
    >
      <GestureHandlerRootView style={styles.modalRoot}>
      <View style={styles.modalRoot}>
        <Pressable
          style={styles.backdrop}
          onPress={onNotNow}
          accessibilityRole="button"
          accessibilityLabel="Not now"
        />
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.xl,
            },
          ]}
        >
          <View style={[styles.iconWrap, { backgroundColor: theme.colors.primary + '18' }]}>
            <Bell size={22} color={theme.colors.primary} strokeWidth={2.2} />
          </View>

          <Text
            style={[
              theme.typography.title,
              { color: theme.colors.text, textAlign: 'center', marginTop: 14 },
            ]}
          >
            Shot-day reminder?
          </Text>
          <Text
            style={[
              theme.typography.body,
              {
                color: theme.colors.textMuted,
                textAlign: 'center',
                marginTop: 8,
                lineHeight: 22,
              },
            ]}
          >
            Optional local reminder on {shotDayLabel} mornings. Stays on this iPhone — you can
            change it anytime in Settings.
          </Text>

          <View style={styles.actions}>
            <Pressable
              onPress={onNotNow}
              accessibilityRole="button"
              accessibilityLabel="Not now"
              style={({ pressed }) => [
                styles.secondaryButton,
                {
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[theme.typography.captionMedium, { color: theme.colors.text }]}>
                Not now
              </Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              accessibilityLabel={primaryLabel}
              style={({ pressed }) => [
                styles.primaryButton,
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <Text style={[theme.typography.captionMedium, { color: theme.colors.onPrimary }]}>
                {primaryLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    alignSelf: 'stretch',
  },
  secondaryButton: {
    flex: 1,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  primaryButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 8,
  },
});
