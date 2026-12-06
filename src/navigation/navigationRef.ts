// Single navigation ref the notification handler can use to deep-link
// from tapped local notifications without dragging React context into
// non-React code.
//
// Usage:
//   <NavigationContainer ref={navigationRef}>...</NavigationContainer>
//   navigateFromNotification('SHOT_REMINDER');

import { createNavigationContainerRef } from '@react-navigation/native';
import type { AppStackParamList } from './AppNavigator';

export const navigationRef = createNavigationContainerRef<AppStackParamList>();

/**
 * Route the user to the appropriate destination for a tapped
 * notification. Retries briefly when the container isn't ready yet
 * (cold launch racing the notification listener).
 */
export function navigateFromNotification(category: string): void {
  const go = (): boolean => {
    if (!navigationRef.isReady()) return false;
    switch (category) {
      case 'SHOT_REMINDER':
        navigationRef.navigate('MainTabs', { screen: 'Shot' });
        return true;
      case 'SIDE_EFFECT_PROMPT':
        navigationRef.navigate('MainTabs', { screen: 'Symptoms' });
        return true;
      case 'REFILL_NUDGE':
        navigationRef.navigate('Refill');
        return true;
      default:
        navigationRef.navigate('MainTabs', { screen: 'Home' });
        return true;
    }
  };

  if (go()) return;
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    if (go() || tries >= 40) clearInterval(timer);
  }, 250);
}
