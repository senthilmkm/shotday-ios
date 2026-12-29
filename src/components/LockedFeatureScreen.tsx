import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSubscriptionPricing } from '../iap/useSubscriptionPricing';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from './Button';
import { ModalCloseButton } from './ModalCloseButton';

interface LockedFeatureScreenProps {
  title: string;
  body: string;
  onUpgrade: () => void;
  onClose?: () => void;
}

export function LockedFeatureScreen({
  title,
  body,
  onUpgrade,
  onClose,
}: LockedFeatureScreenProps): React.ReactElement {
  const theme = useTheme();
  const { priceSummary, trialLabel } = useSubscriptionPricing();

  return (
    <GestureHandlerRootView style={styles.flex}>
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
      {onClose ? (
        <View style={[styles.headerRow, { paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm }]}>
          <View style={{ flex: 1 }} />
          <ModalCloseButton onPress={onClose} />
        </View>
      ) : null}

      <View style={[styles.content, { paddingHorizontal: theme.spacing.lg }]}>
        <View
          style={[
            styles.badge,
            {
              backgroundColor: theme.colors.surfaceMuted,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.md,
            },
          ]}
        >
          <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
            SHOTDAY PRO
          </Text>
        </View>
        <Text style={[theme.typography.title, { color: theme.colors.text, marginTop: 14, textAlign: 'center' }]}>
          {title}
        </Text>
        <Text style={[theme.typography.body, { color: theme.colors.textMuted, marginTop: 10, textAlign: 'center', lineHeight: 22 }]}>
          {body}
        </Text>
        <Button label="See Pro plans" onPress={onUpgrade} fullWidth style={{ marginTop: 22 }} />
        <Text
          style={[
            theme.typography.caption,
            {
              color: theme.colors.textMuted,
              textAlign: 'center',
              marginTop: 12,
              lineHeight: 18,
            },
          ]}
        >
          {trialLabel}, then {priceSummary}
        </Text>
      </View>
    </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
});
