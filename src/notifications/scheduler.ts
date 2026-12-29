// Thin expo-notifications wrapper.
//
// Responsibilities:
//   1. Set the global notification handler so notifications appear while
//      the app is foregrounded.
//   2. Apply a `PlannedNotification[]` (computed by `planNotifications`)
//      to the OS scheduler — clear-then-apply so the OS state is always
//      a function of the plan, never accumulating ghosts.
//
// Permission state is read here but NOT requested — onboarding handles
// the prompt. If permission was denied, scheduling silently no-ops; the
// plan itself is still computed (so Settings can preview it) but never
// reaches the OS.

import * as Notifications from 'expo-notifications';
import { navigateFromNotification } from '../navigation/navigationRef';
import type { PlannedNotification } from './schedule';
import {
  permissionAllows,
  permissionClearlyDenied,
} from './permissionStatus';

export { permissionAllows, permissionClearlyDenied } from './permissionStatus';

let handlerInstalled = false;
let responseSubscription: Notifications.EventSubscription | null = null;

/** Idempotent. Call once on app boot. */
export function installNotificationHandler(): void {
  if (handlerInstalled) return;
  handlerInstalled = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  // Tap-to-route. Identifiers are `${CATEGORY}_${weekday}` for weekly
  // reminders, or the bare category for one-shots (`REFILL_NUDGE`).
  // Do NOT blindly drop the last `_` segment — that turns REFILL_NUDGE
  // into REFILL and lands on Home.
  responseSubscription?.remove();
  responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const id = response.notification.request.identifier ?? '';
    navigateFromNotification(categoryFromNotificationId(id));
  });

  // Cold-start tap: same routing (navigationRef retries until ready).
  Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      if (!response) return;
      const id = response.notification.request.identifier ?? '';
      navigateFromNotification(categoryFromNotificationId(id));
    })
    .catch(() => {});
}

/** Map a scheduled notification identifier → nav category. */
export function categoryFromNotificationId(id: string): string {
  if (!id) return '';
  if (id === 'REFILL_NUDGE' || id.startsWith('REFILL_NUDGE')) return 'REFILL_NUDGE';
  if (id.startsWith('SHOT_REMINDER')) return 'SHOT_REMINDER';
  if (id.startsWith('SIDE_EFFECT_PROMPT')) return 'SIDE_EFFECT_PROMPT';
  const parts = id.split('_');
  if (parts.length >= 2) return parts.slice(0, -1).join('_');
  return id;
}

/** True when notifications are allowed by the OS. */
export async function hasPermission(): Promise<boolean> {
  const status = await Notifications.getPermissionsAsync();
  return permissionAllows(status);
}

/**
 * Ensure OS permission for reminders. Returns true when scheduling is allowed
 * (granted or provisional). Does not throw on probe failure.
 */
export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync().catch(() => null);
  if (permissionAllows(current)) return true;
  if (permissionClearlyDenied(current)) return false;
  const requested = await Notifications.requestPermissionsAsync().catch(() => null);
  return permissionAllows(requested);
}

/**
 * Cancels every Shotday-managed notification. We use identifier prefixes
 * to scope cancellation — third-party notifications (none today) wouldn't
 * be touched.
 */
export async function cancelAllShotdayNotifications(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    const id = n.identifier;
    if (
      id.startsWith('SHOT_REMINDER') ||
      id.startsWith('SIDE_EFFECT_PROMPT') ||
      id.startsWith('REFILL_NUDGE')
    ) {
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    }
  }
}

/**
 * Schedules a one-shot local reminder on Day 5 of a 7-day free trial
 * (2 days before renewal) if OS notifications are already permitted.
 * Never prompts for permission or throws.
 */
export async function scheduleTrialDay5Reminder(): Promise<void> {
  try {
    if (!(await hasPermission())) return;
    await Notifications.cancelScheduledNotificationAsync('TRIAL_DAY5_REMINDER').catch(() => {});
    const day5Date = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    await Notifications.scheduleNotificationAsync({
      identifier: 'TRIAL_DAY5_REMINDER',
      content: {
        title: 'Your Shotday Pro trial ends in 2 days',
        body: 'Keep your medication curves and insights, or cancel anytime in Apple ID Settings.',
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: day5Date,
      },
    });
  } catch (e) {
    console.warn('[shotday] scheduleTrialDay5Reminder failed', e);
  }
}

/** Applies a notification plan to the OS scheduler. Clears prior Shotday plans first. */
export async function applyPlan(plan: PlannedNotification[]): Promise<void> {
  // Always clear first — turning reminders off (or losing OS permission)
  // must remove leftover schedules, not no-op and leave ghosts.
  await cancelAllShotdayNotifications();
  if (!(await hasPermission())) return;
  if (plan.length === 0) return;

  for (const item of plan) {
    try {
      if (item.oneShotAt) {
        await Notifications.scheduleNotificationAsync({
          identifier: item.identifier,
          content: { title: item.title, body: item.body, sound: false },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: item.oneShotAt,
          },
        });
      } else if (item.weekday !== undefined) {
        await Notifications.scheduleNotificationAsync({
          identifier: item.identifier,
          content: { title: item.title, body: item.body, sound: false },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: item.weekday,
            hour: item.hour,
            minute: item.minute,
          },
        });
      }
    } catch (e) {
      console.warn('[shotday] failed to schedule notification', item.identifier, e);
    }
  }
}
