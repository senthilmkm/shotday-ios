import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import React, { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import { useTheme } from '../../theme/ThemeProvider';
import { deferPresentation } from '../../utils/deferPresentation';
import { openSystemSettings } from '../../utils/openExternalUrl';
import { flushOnboardingDraft } from './flushOnboardingDraft';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';
import { OnboardingSkipLink } from './OnboardingSkipLink';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingReminders'>;

async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync().catch(() => null);
  if (current?.status === 'granted') return true;
  const requested = await Notifications.requestPermissionsAsync().catch(() => null);
  return requested?.status === 'granted';
}

export function OnboardingRemindersScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();
  const { draft, patch } = useOnboardingDraft();
  const { updateDb } = useShotdayDb();
  const [busy, setBusy] = useState(false);

  const onToggleReminders = async (wantOn: boolean): Promise<void> => {
    if (!wantOn) {
      patch({ notificationsEnabled: false });
      return;
    }
    const granted = await ensureNotificationPermission();
    if (!granted) {
      patch({ notificationsEnabled: false });
      Alert.alert(
        'Reminders stay off for now',
        'Shotday can’t send shot-day reminders until notifications are allowed in iOS Settings. You can turn them on later in Settings.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => openSystemSettings() },
        ],
      );
      return;
    }
    patch({ notificationsEnabled: true });
  };

  const finish = async (wantReminders: boolean): Promise<void> => {
    const shotDay = draft.shotDay ?? 'SUNDAY';
    setBusy(true);
    try {
      let notificationsEnabled = wantReminders;
      let deniedWhileWanting = false;
      if (wantReminders) {
        // Re-check at continue time in case permission changed / was denied earlier.
        const granted = await ensureNotificationPermission();
        if (!granted) {
          notificationsEnabled = false;
          deniedWhileWanting = true;
        }
      }
      patch({ shotDay, notificationsEnabled });
      updateDb((prev) =>
        flushOnboardingDraft(prev, { ...draft, shotDay, notificationsEnabled }),
      );
      if (deniedWhileWanting) {
        // Persist first, then alert — navigate only from the alert so we
        // never strand a dialog over Setup Complete.
        Alert.alert(
          'Reminders stay off for now',
          'Shotday can’t send shot-day reminders until notifications are allowed in iOS Settings. You can turn them on later in Settings.',
          [
            {
              text: 'Continue',
              style: 'cancel',
              onPress: () =>
                deferPresentation(() => {
                  navigation.navigate('SetupComplete');
                }),
            },
            {
              text: 'Open Settings',
              onPress: () => {
                openSystemSettings();
                deferPresentation(() => {
                  navigation.navigate('SetupComplete');
                });
              },
            },
          ],
        );
        return;
      }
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
          onValueChange={(next) => {
            void onToggleReminders(next);
          }}
          trackColor={{ true: theme.colors.primary }}
          accessibilityLabel="Remind me on shot day"
        />
      </View>
    </OnboardingChrome>
  );
}
