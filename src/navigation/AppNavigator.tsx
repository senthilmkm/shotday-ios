import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ProtectedFeature } from '../components/ProtectedFeature';
import { useTheme } from '../theme/ThemeProvider';
import { DoctorReportScreen } from '../screens/DoctorReport/DoctorReportScreen';
import { DoseLadderScreen } from '../screens/Dose/DoseLadderScreen';
import { HistoryScreen } from '../screens/History/HistoryScreen';
import { MedicationLevelScreen } from '../screens/MedicationLevel/MedicationLevelScreen';
import { PaywallScreen } from '../screens/Paywall/PaywallScreen';
import { RefillScreen } from '../screens/Refill/RefillScreen';
import { WeeklyProgressScreen } from '../screens/WeeklyProgress/WeeklyProgressScreen';
import { safeGoBack } from '../utils/safeGoBack';
import { MainTabs, type MainTabsParamList } from './MainTabs';

/**
 * Top-level app stack.
 *
 * `MainTabs` is the root and contains the 5 bottom tabs: Home, Shot, Food,
 * Symptoms, Settings. The remaining screens (DoseLadder, Refill, Paywall, MedicationLevels)
 * present as bottom-sheet modals over the tab bar — they are infrequent
 * destinations that benefit from staying out of the navigation chrome.
 *
 * Legacy aliases (`Home`, `BodyDiagram`, `SideEffectLog`, `FoodLog`) are
 * intentionally NOT exported here. Screens that need to deep-link into a
 * tab use `navigation.navigate('Shot' | 'Food' | 'Symptoms' | 'Home')` —
 * React Navigation resolves those names to the tab inside `MainTabs`.
 */
export type AppStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabsParamList>;
  DoseLadder: undefined;
  Refill: undefined;
  WeeklyProgress: undefined;
  DoctorReport: undefined;
  Paywall: { fromOnboarding?: boolean } | undefined;
  History: { initialMode?: 'list' | 'calendar' | 'charts' } | undefined;
  MedicationLevels: undefined;
};

const Stack = createNativeStackNavigator<AppStackParamList>();

type Nav = NativeStackNavigationProp<AppStackParamList>;

function ProtectedMedicationLevelScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  return (
    <ProtectedFeature
      title="Unlock estimated medication levels"
      body="Pro unlocks estimated medication levels through the week, hungry-day timing, and next-dose previews."
      onClose={() => safeGoBack(navigation)}
    >
      <MedicationLevelScreen />
    </ProtectedFeature>
  );
}

function ProtectedDoctorReportScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  return (
    <ProtectedFeature
      title="Unlock doctor-ready reports"
      body="Pro unlocks a shareable GLP-1 summary for appointments."
      onClose={() => safeGoBack(navigation)}
    >
      <DoctorReportScreen />
    </ProtectedFeature>
  );
}

function ProtectedWeeklyProgressScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  return (
    <ProtectedFeature
      title="Unlock weekly milestones"
      body="Pro unlocks progress score, weight milestones, fiber for the week, and weekly rhythm."
      onClose={() => safeGoBack(navigation)}
    >
      <WeeklyProgressScreen />
    </ProtectedFeature>
  );
}

export function AppNavigator(): React.ReactElement {
  const theme = useTheme();
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.bg },
        headerShadowVisible: false,
        headerTintColor: theme.colors.text,
        contentStyle: { backgroundColor: theme.colors.bg },
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={MainTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="MedicationLevels"
        component={ProtectedMedicationLevelScreen}
        options={{
          presentation: 'modal',
          headerShown: false,
          animation: 'slide_from_bottom',
          // Explicit Close controls; swipe-dismiss can eat Pressable taps.
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="DoseLadder"
        component={DoseLadderScreen}
        options={{
          presentation: 'modal',
          headerShown: false,
          animation: 'slide_from_bottom',
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="Refill"
        component={RefillScreen}
        options={{
          presentation: 'modal',
          headerShown: false,
          animation: 'slide_from_bottom',
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="DoctorReport"
        component={ProtectedDoctorReportScreen}
        options={{
          presentation: 'modal',
          headerShown: false,
          animation: 'slide_from_bottom',
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="WeeklyProgress"
        component={ProtectedWeeklyProgressScreen}
        options={{
          presentation: 'modal',
          headerShown: false,
          animation: 'slide_from_bottom',
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="Paywall"
        component={PaywallScreen}
        options={{
          // Card (not modal): native-stack modal + swipe gesture often ate
          // Pressable taps on back / Done / Manage for Pro users.
          headerShown: false,
          animation: 'slide_from_bottom',
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="History"
        component={HistoryScreen}
        options={{
          presentation: 'modal',
          headerShown: false,
          animation: 'slide_from_bottom',
          gestureEnabled: false,
        }}
      />
    </Stack.Navigator>
  );
}
