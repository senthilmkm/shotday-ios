import { Sparkles } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { APPLE_TRIAL_LABEL } from '../domain/entitlement';
import { useSubscriptionPricing } from '../iap/useSubscriptionPricing';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from './Button';

interface FirstShotTrialSheetProps {
  visible: boolean;
  onNotNow: () => void;
  onStartTrial: () => void;
}

/**
 * Soft, dismissible invite after the first shot.
 * Never blocks logging — both actions close the sheet.
 */
export function FirstShotTrialSheet({
  visible,
  onNotNow,
  onStartTrial,
}: FirstShotTrialSheetProps): React.ReactElement {
  const theme = useTheme();
  const { priceSummary, trialLabel } = useSubscriptionPricing();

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
            <Sparkles size={22} color={theme.colors.primary} strokeWidth={2.2} />
          </View>

          <Text
            style={[
              theme.typography.title,
              { color: theme.colors.text, textAlign: 'center', marginTop: 14 },
            ]}
          >
            First shot logged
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
            Optional: unlock weekly insights, smart alerts, and unlimited Food Snap with a{' '}
            {APPLE_TRIAL_LABEL} via Apple. Logging shots, food, and symptoms stays free.
          </Text>

          <View style={styles.actions}>
            <View style={styles.actionSlot}>
              <Button label="Not now" variant="secondary" fullWidth haptic={false} onPress={onNotNow} />
            </View>
            <View style={styles.actionSlot}>
              <Button label={`Start ${APPLE_TRIAL_LABEL}`} fullWidth onPress={onStartTrial} />
            </View>
          </View>

          <Text
            style={[
              theme.typography.caption,
              {
                color: theme.colors.textMuted,
                textAlign: 'center',
                marginTop: 14,
                lineHeight: 18,
              },
            ]}
          >
            {trialLabel}, then {priceSummary}. Cancel anytime. Or tap Not now.
          </Text>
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
  actionSlot: {
    flex: 1,
  },
});
