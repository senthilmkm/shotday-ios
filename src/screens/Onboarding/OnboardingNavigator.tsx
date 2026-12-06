import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { PaywallScreen } from '../Paywall/PaywallScreen';
import { useTheme } from '../../theme/ThemeProvider';
import { OnboardingDoseScreen } from './OnboardingDoseScreen';
import { OnboardingDraftProvider } from './OnboardingDraftContext';
import { OnboardingMedicationScreen } from './OnboardingMedicationScreen';
import { OnboardingRemindersScreen } from './OnboardingRemindersScreen';
import { OnboardingShotDayScreen } from './OnboardingShotDayScreen';
import { OnboardingWeightScreen } from './OnboardingWeightScreen';
import { SetupCompleteScreen } from './SetupCompleteScreen';
import { WelcomeScreen } from './WelcomeScreen';

export type OnboardingStackParamList = {
  Welcome: undefined;
  OnboardingMedication: undefined;
  OnboardingDose: undefined;
  OnboardingShotDay: undefined;
  OnboardingWeight: undefined;
  OnboardingReminders: undefined;
  SetupComplete: undefined;
  Paywall: { fromOnboarding?: boolean } | undefined;
};

const Stack = createNativeStackNavigator<OnboardingStackParamList>();

export function OnboardingNavigator(): React.ReactElement {
  const theme = useTheme();
  return (
    <OnboardingDraftProvider>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.bg },
          animation: 'slide_from_right',
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="OnboardingMedication" component={OnboardingMedicationScreen} />
        <Stack.Screen name="OnboardingDose" component={OnboardingDoseScreen} />
        <Stack.Screen name="OnboardingShotDay" component={OnboardingShotDayScreen} />
        <Stack.Screen name="OnboardingWeight" component={OnboardingWeightScreen} />
        <Stack.Screen name="OnboardingReminders" component={OnboardingRemindersScreen} />
        <Stack.Screen name="SetupComplete" component={SetupCompleteScreen} />
        <Stack.Screen
          name="Paywall"
          component={PaywallScreen}
          options={{
            // Card (not modal): Root can swap to AppNavigator cleanly when
            // Skip sets onboardingComplete. Modal + tree unmount often ate taps.
            // Match App stack: swipe-back can steal Pro footer taps.
            animation: 'slide_from_right',
            gestureEnabled: false,
          }}
        />
      </Stack.Navigator>
    </OnboardingDraftProvider>
  );
}
