import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { useTheme } from '../../theme/ThemeProvider';
import { flushOnboardingDraft } from './flushOnboardingDraft';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';
import { OnboardingSkipLink } from './OnboardingSkipLink';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingReminders'>;

export function OnboardingRemindersScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();
  const { draft, patch } = useOnboardingDraft();
  const { updateDb } = useShotdayDb();
  const [busy, setBusy] = useState(false);

  const finish = async (notificationsEnabled: boolean): Promise<void> => {
    const shotDay = draft.shotDay ?? 'SUNDAY';
    const nextDraft = { ...draft, shotDay, notificationsEnabled };
    setBusy(true);
    try {
      if (notificationsEnabled) {
        await Notifications.requestPermissionsAsync().catch(() => {});
      }
      patch({ shotDay, notificationsEnabled });
      updateDb((prev) => flushOnboardingDraft(prev, nextDraft));
      navigation.navigate('SetupComplete');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OnboardingChrome
      step={5}
      title="Shot-day reminders?"
      subtitle="Optional. Stays on this iPhone."
      onBack={() => navigation.goBack()}
      footer={
        <View style={{ gap: 4 }}>
          <Button
            label="Continue"
            fullWidth
            size="lg"
            loading={busy}
            disabled={busy}
            onPress={() => void finish(draft.notificationsEnabled)}
          />
          <OnboardingSkipLink
            disabled={busy}
            label="Continue without reminders"
            onPress={() => void finish(false)}
          />
        </View>
      }
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 16,
          borderRadius: theme.radii.lg,
          backgroundColor: theme.colors.surface,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.colors.border,
        }}
      >
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
            Remind me on shot day
          </Text>
          <Text
            style={[
              theme.typography.caption,
              { color: theme.colors.textMuted, marginTop: 4, lineHeight: 18 },
            ]}
          >
            A gentle local reminder — you can change this anytime.
          </Text>
        </View>
        <Switch
          value={draft.notificationsEnabled}
          onValueChange={(notificationsEnabled) => patch({ notificationsEnabled })}
          trackColor={{ true: theme.colors.primary }}
          accessibilityLabel="Remind me on shot day"
        />
      </View>
    </OnboardingChrome>
  );
}
