import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { HeartPulse, House, Settings as SettingsIcon, Syringe, Utensils } from 'lucide-react-native';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BodyDiagramScreen } from '../screens/Injection/BodyDiagramScreen';
import { FoodLogScreen } from '../screens/Food/FoodLogScreen';
import { HomeScreen } from '../screens/Home/HomeScreen';
import { SettingsScreen } from '../screens/Settings/SettingsScreen';
import { SideEffectLogScreen } from '../screens/SideEffects/SideEffectLogScreen';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Bottom tabs — five clear jobs: Home, Shot, Fuel, Symptoms, Settings.
 * Core logging stays free. Coach / levels / reports / alerts are Pro.
 */
export type MainTabsParamList = {
  Home: { openWeight?: boolean } | undefined;
  Shot: undefined;
  Food: { initialTab?: 'PROTEIN' | 'WATER'; openSnap?: boolean } | undefined;
  Symptoms: undefined;
  Settings:
    | {
        openCalorieGoal?: boolean;
        openFiberGoal?: boolean;
      }
    | undefined;
};

const Tab = createBottomTabNavigator<MainTabsParamList>();

export function MainTabs(): React.ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // Content row (~50) + top pad + real home-indicator inset (SE → Pro Max).
  const tabBarBottomPad = Math.max(insets.bottom, 8);
  const tabBarHeight = 50 + 6 + tabBarBottomPad;
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          borderTopWidth: StyleHairline,
          height: tabBarHeight,
          paddingTop: 6,
          paddingBottom: tabBarBottomPad,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ color, size }) => <House color={color} size={size} strokeWidth={2} />,
        }}
      />
      <Tab.Screen
        name="Shot"
        component={BodyDiagramScreen}
        options={{
          tabBarIcon: ({ color, size }) => <Syringe color={color} size={size} strokeWidth={2} />,
        }}
      />
      <Tab.Screen
        name="Food"
        component={FoodLogScreen}
        options={{
          title: 'Fuel',
          tabBarLabel: 'Fuel',
          tabBarIcon: ({ color, size }) => <Utensils color={color} size={size} strokeWidth={2} />,
        }}
      />
      <Tab.Screen
        name="Symptoms"
        component={SideEffectLogScreen}
        options={{
          tabBarIcon: ({ color, size }) => <HeartPulse color={color} size={size} strokeWidth={2} />,
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarIcon: ({ color, size }) => <SettingsIcon color={color} size={size} strokeWidth={2} />,
        }}
      />
    </Tab.Navigator>
  );
}

const StyleHairline = 0.5;
