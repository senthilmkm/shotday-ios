import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { navigationRef } from '../navigation/navigationRef';

type NavLike = Pick<NavigationProp<ParamListBase>, 'canGoBack' | 'goBack' | 'getParent'>;

/**
 * Dismiss the current screen reliably.
 * Prefers local goBack, then parent, then root ref / Home.
 */
export function safeGoBack(navigation: NavLike): void {
  if (navigation.canGoBack()) {
    navigation.goBack();
    return;
  }
  const parent = typeof navigation.getParent === 'function' ? navigation.getParent() : undefined;
  if (parent?.canGoBack()) {
    parent.goBack();
    return;
  }
  if (navigationRef.isReady()) {
    if (navigationRef.canGoBack()) {
      navigationRef.goBack();
      return;
    }
    navigationRef.navigate('MainTabs', { screen: 'Home' });
  }
}
