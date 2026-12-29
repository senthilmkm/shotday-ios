import { useNavigation, useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView, Pressable as GHPressable } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { CircleBackButton } from '../../components/CircleBackButton';
import { MedicationCurvePreview } from '../../components/MedicationCurvePreview';
import { scheduleTrialDay5Reminder } from '../../notifications/scheduler';
import { NOT_MEDICAL_ADVICE_SHORT } from '../../copy/disclaimers';
import {
  MANAGE_SUBSCRIPTIONS_URL,
  NOTHING_DUE_TODAY,
  PRIVACY_URL,
  SUBSCRIPTION_DISCLOSURE,
  SUBSCRIPTION_TITLE,
  TERMS_URL,
} from '../../copy/subscription';
import { APPLE_TRIAL_LABEL, computeEntitlement } from '../../domain/entitlement';
import { FREE_FOREVER_SUMMARY, PRO_PAYWALL_BULLETS } from '../../domain/proGating';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import {
  fetchProducts,
  isIapAvailable,
  purchaseProduct,
  restorePurchases,
  type SubscriptionProduct,
} from '../../iap/iap';
import { savingsLabelForProducts } from '../../iap/pricing';
import { useSubscriptionPricing } from '../../iap/useSubscriptionPricing';
import { useTheme } from '../../theme/ThemeProvider';
import { deferPresentation } from '../../utils/deferPresentation';
import { openExternalUrl } from '../../utils/openExternalUrl';
import { safeGoBack } from '../../utils/safeGoBack';

type PaywallParams = {
  /** End-of-onboarding entry — Skip finishes setup and opens Home. */
  fromOnboarding?: boolean;
};

export function PaywallScreen(): React.ReactElement {
  const theme = useTheme();
  const navigation = useNavigation();
  const route = useRoute();
  const { db, updateDb } = useShotdayDb();
  const finishingRef = useRef(false);

  // Prefer route param; fall back to incomplete profile so Skip always
  // exits setup even if params were dropped on a remount / modal edge case.
  const fromOnboardingParam = Boolean(
    (route.params as PaywallParams | undefined)?.fromOnboarding,
  );
  const fromOnboarding = fromOnboardingParam || !db.profile.onboardingComplete;

  const [products, setProducts] = useState<SubscriptionProduct[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const ent = computeEntitlement(db.profile, new Date());

  const completeOnboarding = useCallback((): void => {
    // Idempotent — never no-op Done/back because purchase already set finishingRef.
    finishingRef.current = true;
    updateDb((prev) => {
      if (prev.profile.onboardingComplete && prev.profile.hasSeenOnboardingPaywall) {
        return prev;
      }
      return {
        ...prev,
        profile: {
          ...prev.profile,
          onboardingComplete: true,
          hasSeenOnboardingPaywall: true,
        },
      };
    });
  }, [updateDb]);

  const dismiss = useCallback((): void => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    // Incomplete setup: flip the flag so Root swaps to App (never goBack to SetupComplete).
    if (!db.profile.onboardingComplete) {
      completeOnboarding();
      return;
    }
    // Already finished (Pro Done after subscribe, or Manage from Settings) — leave in one tap.
    safeGoBack(navigation);
  }, [completeOnboarding, db.profile.onboardingComplete, navigation]);

  const loadProducts = async (): Promise<void> => {
    setLoading(true);
    const list = await fetchProducts();
    setProducts(list);
    const yearly = list.find((p) => p.period === 'YEAR');
    setSelectedId(yearly?.id ?? list[0]?.id ?? null);
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list = await fetchProducts();
      if (!cancelled) {
        setProducts(list);
        const yearly = list.find((p) => p.period === 'YEAR');
        setSelectedId(yearly?.id ?? list[0]?.id ?? null);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!fromOnboarding) return;
    // Mark as seen when the screen is shown so we don't double-nag later.
    updateDb((prev) => {
      if (prev.profile.hasSeenOnboardingPaywall) return prev;
      return {
        ...prev,
        profile: { ...prev.profile, hasSeenOnboardingPaywall: true },
      };
    });
  }, [fromOnboarding, updateDb]);

  // Swipe-dismiss / back must also finish onboarding — never trap on SetupComplete.
  useEffect(() => {
    if (db.profile.onboardingComplete) return;
    const unsub = navigation.addListener('beforeRemove', () => {
      completeOnboarding();
    });
    return unsub;
  }, [completeOnboarding, db.profile.onboardingComplete, navigation]);

  const onPurchase = async (): Promise<void> => {
    if (!selectedId) return;
    if (!isIapAvailable()) {
      Alert.alert('Subscription unavailable', unavailablePurchaseMessage());
      return;
    }
    setPurchasing(true);
    Haptics.selectionAsync().catch(() => {});
    const result = await purchaseProduct(selectedId);
    setPurchasing(false);
    if (result.success && result.proUntil) {
      if (hasIntroTrial) {
        void scheduleTrialDay5Reminder();
      }
      const finishing = !db.profile.onboardingComplete;
      updateDb((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          proUntil: result.proUntil,
          onboardingComplete: finishing ? true : prev.profile.onboardingComplete,
          hasSeenOnboardingPaywall: finishing ? true : prev.profile.hasSeenOnboardingPaywall,
        },
      }));
      if (finishing) finishingRef.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (finishing) {
        // Root already swapping to Home — no extra Alert/Done tap to exit setup.
        return;
      }
      Alert.alert('Welcome to Pro', 'Thanks for supporting Shotday.', [
        {
          text: 'OK',
          onPress: () => deferPresentation(() => safeGoBack(navigation)),
        },
      ]);
    } else if (result.error !== 'user_cancelled') {
      Alert.alert('Purchase failed', humanizeError(result.error));
    }
  };

  const onRestore = async (): Promise<void> => {
    setRestoring(true);
    const result = await restorePurchases();
    setRestoring(false);
    if (result.success && result.proUntil) {
      if (hasIntroTrial) {
        void scheduleTrialDay5Reminder();
      }
      const finishing = !db.profile.onboardingComplete;
      updateDb((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          proUntil: result.proUntil,
          onboardingComplete: finishing ? true : prev.profile.onboardingComplete,
          hasSeenOnboardingPaywall: finishing ? true : prev.profile.hasSeenOnboardingPaywall,
        },
      }));
      if (finishing) finishingRef.current = true;
      if (finishing) {
        // Same as purchase: leave setup in one step after Restore succeeds.
        return;
      }
      Alert.alert('Restored', 'Your subscription is active again.', [
        {
          text: 'OK',
          onPress: () => deferPresentation(() => safeGoBack(navigation)),
        },
      ]);
    } else if (result.error === 'unavailable') {
      Alert.alert(
        'Unavailable here',
        __DEV__
          ? 'Restore needs an App Store build. For local testing, use Settings → Dev Tools to try Pro.'
          : 'Restore needs an App Store or TestFlight install of Shotday.',
      );
    } else {
      Alert.alert(
        'No subscription found',
        'We didn’t find an active plan on this Apple ID.',
      );
    }
  };

  const isPro = ent === 'PRO';
  const selectedProduct = products.find((p) => p.id === selectedId);
  const offeringsUnavailable =
    isIapAvailable() && products.length > 0 && products.every((p) => p.isFallback);
  const hasIntroTrial = Boolean(selectedProduct?.introLabel);
  const { priceSummary } = useSubscriptionPricing();
  const headline = isPro ? 'You’re Pro' : 'Unlock Shotday Pro';
  const description = isPro
    ? 'Thanks for supporting private, ad-free logging.'
    : fromOnboarding
      ? 'Logging stays free. Try Pro free for 7 days — or skip and log your first shot.'
      : `Logging stays free. Pro adds medication levels, smart alerts, Weekly Progress, a doctor PDF, and unlimited Food Snap — ${APPLE_TRIAL_LABEL}, then ${priceSummary}.`;

  const purchaseLabel = purchasing
    ? 'Processing…'
    : isPro
      ? 'Manage subscription'
      : hasIntroTrial
        ? `Start ${selectedProduct?.introLabel ?? '7 days free'} — $0.00 today`
        : selectedProduct?.priceString
          ? `Subscribe (${selectedProduct.priceString})`
          : 'Subscribe';

  const periodSuffix = selectedProduct?.period === 'YEAR' ? '/year' : '/month';
  const priceLabel = selectedProduct?.priceString
    ? `${selectedProduct.priceString}${periodSuffix}`
    : selectedProduct?.period === 'YEAR'
      ? 'yearly plan'
      : 'monthly plan';
  const yearlySavingsLabel = useMemo(() => {
    const monthly = products.find((p) => p.period === 'MONTH');
    const yearly = products.find((p) => p.period === 'YEAR');
    return savingsLabelForProducts(
      monthly?.priceString,
      yearly?.priceString,
      monthly?.price,
      yearly?.price,
    );
  }, [products]);
  const trialTermsText = hasIntroTrial
    ? `${selectedProduct?.introLabel ?? APPLE_TRIAL_LABEL}, then ${priceLabel}. Cancel anytime in Apple ID settings.`
    : `${priceLabel}. Cancel anytime in Apple ID settings.`;

  const skipLabel = fromOnboarding
    ? 'Not now — log my first shot free'
    : 'Not now — keep logging for free';

  return (
    // Native-stack modals need a local GH root or Pressables (back/Done) often go dead.
    <GestureHandlerRootView style={styles.flex}>
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { paddingHorizontal: theme.spacing.lg }]}>
        <CircleBackButton
          onPress={dismiss}
          accessibilityLabel={fromOnboarding ? 'Skip and go to Home' : 'Close subscription screen'}
        />
        <Text
          style={[
            theme.typography.captionMedium,
            { color: theme.colors.primary, flex: 1, marginLeft: 12 },
          ]}
        >
          {SUBSCRIPTION_TITLE.toUpperCase()}
        </Text>
      </View>

      {isPro ? (
        <View
          style={[
            styles.flex,
            {
              paddingHorizontal: theme.spacing.lg,
              paddingTop: 4,
              justifyContent: 'space-between',
            },
          ]}
        >
          <View>
            <Text style={[theme.typography.title, { color: theme.colors.text }]}>{headline}</Text>
            <Text
              style={[
                theme.typography.body,
                { color: theme.colors.textMuted, marginTop: 6, lineHeight: 22 },
              ]}
            >
              {description}
            </Text>

            <View style={{ marginTop: 14 }}>
              <MedicationCurvePreview badge="Pro insight" />
            </View>
          </View>

          <View
            style={[
              styles.footer,
              {
                backgroundColor: theme.colors.bg,
                borderTopColor: theme.colors.border,
                paddingTop: theme.spacing.md,
                paddingBottom: theme.spacing.md,
                gap: 8,
              },
            ]}
          >
            <Button
              label="Manage subscription"
              variant="secondary"
              fullWidth
              size="lg"
              haptic={false}
              onPress={() =>
                openExternalUrl(MANAGE_SUBSCRIPTIONS_URL, {
                  label: 'Subscriptions',
                  fallbackHint:
                    'Open iOS Settings → your name → Subscriptions to manage Shotday Pro.',
                })
              }
            />
            {/* GH Pressable: native-stack + RN Pressable often ate Pro Done taps. */}
            <GHPressable
              accessibilityRole="button"
              accessibilityLabel="Done"
              onPress={dismiss}
              style={({ pressed }) => ({
                alignSelf: 'stretch',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 52,
                paddingVertical: 16,
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <Text style={[theme.typography.button, { color: theme.colors.primary }]}>Done</Text>
            </GHPressable>
          </View>
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.flex}
            contentContainerStyle={{
              padding: theme.spacing.lg,
              paddingTop: 4,
              paddingBottom: theme.spacing.lg,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={[theme.typography.title, { color: theme.colors.text }]}>{headline}</Text>
            <Text
              style={[
                theme.typography.body,
                { color: theme.colors.textMuted, marginTop: 6, lineHeight: 22 },
              ]}
            >
              {description}
            </Text>

            <View style={{ marginTop: 14 }}>
              <MedicationCurvePreview badge="Pro insight" />
            </View>

            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 14, marginBottom: 4 },
              ]}
            >
              STILL FREE
            </Text>
            {FREE_FOREVER_SUMMARY.map((line) => (
              <Text
                key={line}
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginTop: 6, lineHeight: 18 },
                ]}
              >
                · {line}
              </Text>
            ))}

            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 14, marginBottom: 4 },
              ]}
            >
              WITH PRO
            </Text>
            <View style={{ marginBottom: 4 }}>
              {PRO_PAYWALL_BULLETS.map((line) => (
                <Text
                  key={line}
                  style={[
                    theme.typography.caption,
                    { color: theme.colors.text, marginTop: 6, lineHeight: 18 },
                  ]}
                >
                  · {line}
                </Text>
              ))}
            </View>

            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 18, marginBottom: 10 },
              ]}
            >
              CHOOSE A PLAN
            </Text>
            {loading ? (
              <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 16 }} />
            ) : (
              products.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSelectedId(p.id);
                  }}
                  style={({ pressed }) => [
                    styles.planCard,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor:
                        selectedId === p.id ? theme.colors.primary : theme.colors.border,
                      borderRadius: theme.radii.md,
                      borderWidth: selectedId === p.id ? 2 : 1,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <Text style={[theme.typography.bodyMedium, { color: theme.colors.text }]}>
                        {p.title}
                      </Text>
                      {p.period === 'YEAR' && (
                        <View
                          style={{
                            backgroundColor: theme.colors.success + '1F',
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: theme.radii.full,
                          }}
                        >
                          <Text
                            style={[
                              theme.typography.captionMedium,
                              { color: theme.colors.success, fontSize: 10 },
                            ]}
                          >
                            {yearlySavingsLabel ? `BEST VALUE · ${yearlySavingsLabel}` : 'BEST VALUE'}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={[
                        theme.typography.caption,
                        { color: theme.colors.textMuted, marginTop: 2 },
                      ]}
                    >
                      {p.period === 'YEAR' ? 'Billed yearly' : 'Billed monthly'}
                      {p.introLabel ? ` · ${p.introLabel}` : ''}
                    </Text>
                  </View>
                  <Text
                    style={[
                      theme.typography.bodyMedium,
                      { color: theme.colors.primary, fontWeight: '700', fontVariant: ['tabular-nums'] },
                    ]}
                  >
                    {p.priceString}
                  </Text>
                </Pressable>
              ))
            )}

            {offeringsUnavailable && (
              <Pressable onPress={loadProducts} style={{ marginTop: 8 }}>
                <Text
                  style={[
                    theme.typography.captionMedium,
                    { color: theme.colors.danger, textAlign: 'center' },
                  ]}
                >
                  Couldn’t load plans. Tap to try again.
                </Text>
              </Pressable>
            )}

            {hasIntroTrial && (
              <View
                style={[
                  styles.trialTimeline,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  HOW YOUR FREE TRIAL WORKS
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.text, marginTop: 4 }]}>
                  · Today: Full Pro unlocked ($0.00 charged)
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.text, marginTop: 2 }]}>
                  · Day 5: Friendly reminder before your trial ends
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                  · Day 7: Auto-renews at {priceLabel} — cancel anytime in Apple ID
                </Text>
              </View>
            )}

            <Text
              style={[
                theme.typography.caption,
                {
                  color: theme.colors.textMuted,
                  marginTop: 8,
                  textAlign: 'center',
                  lineHeight: 16,
                },
              ]}
            >
              {trialTermsText}
            </Text>

            <Pressable
              onPress={onRestore}
              disabled={restoring}
              style={({ pressed }) => [{ marginTop: 12, opacity: pressed ? 0.5 : 1 }]}
            >
              <Text
                style={[
                  theme.typography.captionMedium,
                  { color: theme.colors.primary, textAlign: 'center' },
                ]}
              >
                {restoring ? 'Restoring…' : 'Restore purchases'}
              </Text>
            </Pressable>

            <View style={styles.linkRow}>
              <Pressable
                onPress={() => openExternalUrl(TERMS_URL, { label: 'Terms of Use' })}
                accessibilityRole="link"
                accessibilityLabel="Open Terms of Use"
                hitSlop={8}
                style={({ pressed }) => [{ opacity: pressed ? 0.5 : 1 }]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  Terms
                </Text>
              </Pressable>
              <Text
                style={[
                  theme.typography.caption,
                  { color: theme.colors.textMuted, marginHorizontal: 8 },
                ]}
              >
                ·
              </Text>
              <Pressable
                onPress={() => openExternalUrl(PRIVACY_URL, { label: 'Privacy Policy' })}
                accessibilityRole="link"
                accessibilityLabel="Open Privacy Policy"
                hitSlop={8}
                style={({ pressed }) => [{ opacity: pressed ? 0.5 : 1 }]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  Privacy
                </Text>
              </Pressable>
            </View>

            {hasIntroTrial && (
              <View
                style={[
                  styles.trialTimeline,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  HOW YOUR FREE TRIAL WORKS
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.text, marginTop: 4 }]}>
                  · Today: Full Pro unlocked ($0.00 charged)
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.text, marginTop: 2 }]}>
                  · Day 5: Friendly reminder before your trial ends
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                  · Day 7: Auto-renews at {priceLabel} — cancel anytime in Apple ID
                </Text>
              </View>
            )}

            <Text
              style={[
                theme.typography.caption,
                {
                  color: theme.colors.textMuted,
                  marginTop: 12,
                  textAlign: 'center',
                  lineHeight: 16,
                  fontSize: 11,
                },
              ]}
            >
              {SUBSCRIPTION_DISCLOSURE}
            </Text>
            {hasIntroTrial && (
              <View
                style={[
                  styles.trialTimeline,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  HOW YOUR FREE TRIAL WORKS
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.text, marginTop: 4 }]}>
                  · Today: Full Pro unlocked ($0.00 charged)
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.text, marginTop: 2 }]}>
                  · Day 5: Friendly reminder before your trial ends
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 2 }]}>
                  · Day 7: Auto-renews at {priceLabel} — cancel anytime in Apple ID
                </Text>
              </View>
            )}

            <Text
              style={[
                theme.typography.caption,
                {
                  color: theme.colors.textMuted,
                  marginTop: 10,
                  textAlign: 'center',
                  lineHeight: 16,
                  fontSize: 11,
                },
              ]}
            >
              {NOT_MEDICAL_ADVICE_SHORT}
            </Text>
          </ScrollView>

          <View
            style={[
              styles.footer,
              {
                backgroundColor: theme.colors.bg,
                borderTopColor: theme.colors.border,
                paddingHorizontal: theme.spacing.lg,
                paddingTop: theme.spacing.md,
                paddingBottom: theme.spacing.md,
                gap: 8,
              },
            ]}
          >
            <Button
              label={purchaseLabel}
              fullWidth
              size="lg"
              loading={purchasing}
              disabled={!selectedId || purchasing || loading}
              onPress={onPurchase}
            />
            {hasIntroTrial ? (
              <Text
                style={[
                  theme.typography.captionMedium,
                  {
                    color: theme.colors.text,
                    textAlign: 'center',
                    lineHeight: 18,
                  },
                ]}
              >
                {NOTHING_DUE_TODAY}
              </Text>
            ) : null}
            <Button
              label={skipLabel}
              variant="secondary"
              fullWidth
              size="lg"
              haptic={false}
              onPress={dismiss}
            />
          </View>
        </>
      )}
    </SafeAreaView>
    </GestureHandlerRootView>
  );
}

function humanizeError(err: string | null): string {
  if (!err) return 'Something went wrong. Please try again.';
  if (err === 'unavailable') return 'Purchases aren’t available on this device.';
  if (err === 'product_not_found') return 'That plan isn’t available right now.';
  if (err === 'no_entitlement')
    return 'Purchase went through, but Pro didn’t unlock yet. Try Restore purchases.';
  if (err === 'network') return 'No connection. Check the network and try again.';
  // Never surface snake_case / technical codes to users.
  if (/^[a-z0-9_]+$/i.test(err) && err.includes('_')) {
    return 'Something went wrong. Please try again.';
  }
  return err;
}

function unavailablePurchaseMessage(): string {
  if (__DEV__) {
    return 'Purchases need an App Store install of Shotday. For local testing, use Settings → Dev Tools to try Pro.';
  }
  return 'Purchases need an App Store or TestFlight install of Shotday.';
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 4,
    zIndex: 10,
    elevation: 10,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    zIndex: 10,
    elevation: 10,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  trialTimeline: {
    borderWidth: 1,
    padding: 12,
    marginTop: 6,
    marginBottom: 4,
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 14,
  },
});
