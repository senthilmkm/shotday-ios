import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { CheckCircle2 } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { CircleBackButton } from '../../components/CircleBackButton';
import { useTheme } from '../../theme/ThemeProvider';
import type { OnboardingStackParamList } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'SetupComplete'>;

/**
 * Celebrate setup, then soft Paywall (always skippable).
 * onboardingComplete flips only after Paywall Skip / subscribe.
 */
export function SetupCompleteScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.top, { paddingHorizontal: theme.spacing.lg }]}>
        <CircleBackButton onPress={() => {
          if (navigation.canGoBack()) navigation.goBack();
        }} />
      </View>

      <View style={[styles.content, { paddingHorizontal: theme.spacing.lg }]}>
        <View
          style={[
            styles.iconWrap,
            {
              backgroundColor: theme.colors.primary + '18',
              borderColor: theme.colors.primary + '40',
            },
          ]}
        >
          <CheckCircle2 size={36} color={theme.colors.primary} strokeWidth={2} />
        </View>

        <Text
          style={[
            theme.typography.hero,
            { color: theme.colors.text, textAlign: 'center', marginTop: 20 },
          ]}
        >
          You’re all set
        </Text>
        <Text
          style={[
            theme.typography.body,
            {
              color: theme.colors.textMuted,
              textAlign: 'center',
              marginTop: 10,
              lineHeight: 22,
            },
          ]}
        >
          Next you can try Pro — or skip and log your first shot free on Home.
        </Text>
      </View>

      <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg }}>
        <Button
          label="Continue"
          fullWidth
          size="lg"
          onPress={() => navigation.navigate('Paywall', { fromOnboarding: true })}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { paddingBottom: 8 },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
