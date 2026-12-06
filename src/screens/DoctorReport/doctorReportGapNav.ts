import type { NavigatorScreenParams } from '@react-navigation/native';
import type { TrackingGap } from '../../domain/trackingReadiness';
import type { AppStackParamList } from '../../navigation/AppNavigator';
import type { MainTabsParamList } from '../../navigation/MainTabs';

export type DoctorReportGapDestination =
  | { kind: 'stack'; screen: 'DoseLadder' }
  | { kind: 'tabs'; params: NavigatorScreenParams<MainTabsParamList> };

/**
 * Where a Doctor Report tracking-gap tap should land.
 * Weight gaps deep-link Home with openWeight so Add Weight opens immediately.
 */
export function destinationForDoctorReportGap(
  gapId: TrackingGap['id'],
): DoctorReportGapDestination {
  switch (gapId) {
    case 'DOSE':
      return { kind: 'stack', screen: 'DoseLadder' };
    case 'WEIGHT':
    case 'WEIGHT_TREND':
      return {
        kind: 'tabs',
        params: { screen: 'Home', params: { openWeight: true } },
      };
    case 'SHOT':
      return { kind: 'tabs', params: { screen: 'Shot' } };
    case 'SYMPTOMS':
      return { kind: 'tabs', params: { screen: 'Symptoms' } };
  }
}

/** Type-check helper: MainTabs navigate payload for weight gaps. */
export function weightGapMainTabsParams(): AppStackParamList['MainTabs'] {
  return {
    screen: 'Home',
    params: { openWeight: true },
  };
}
