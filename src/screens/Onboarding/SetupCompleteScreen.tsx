import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { CheckCircle2 } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { useTheme } from '../../theme/ThemeProvider';
import type { OnboardingStackParamList } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'SetupComplete'>;

/**
 * Explicit finish beat after Quick Setup.
 * One job only: send the user to Home to log the first shot.
 * Pro is never mentioned here — it appears on Home after that first shot.
 */
export function SetupCompleteScreen({}: Props): React.ReactElement {
  const theme = useTheme();
  const { updateDb } = useShotdayDb();

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  const onEnterHome = (): void => {
    updateDb((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        onboardingComplete: true,
      },
    }));
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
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

        <Text style={[theme.typography.hero, { color: theme.colors.text, textAlign: 'center', marginTop: 20 }]}>
          You're all set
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
          Next: log your first shot on Home. That starts your weekly rhythm.
        </Text>
      </View>

      <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg }}>
        <Button label="Go to Home — log first shot" fullWidth size="lg" onPress={onEnterHome} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
