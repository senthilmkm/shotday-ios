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

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingReminders'>;

export function OnboardingRemindersScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();
  const { draft, patch } = useOnboardingDraft();
  const { updateDb } = useShotdayDb();
  const [busy, setBusy] = useState(false);

  const onContinue = async (): Promise<void> => {
    if (draft.shotDay === null) return;
    setBusy(true);
    try {
      if (draft.notificationsEnabled) {
        await Notifications.requestPermissionsAsync().catch(() => {});
      }
      updateDb((prev) => flushOnboardingDraft(prev, draft));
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
        <Button
          label="Continue"
          fullWidth
          size="lg"
          loading={busy}
          disabled={busy}
          onPress={onContinue}
        />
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
