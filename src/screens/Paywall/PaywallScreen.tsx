import { useNavigation, useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { CircleBackButton } from '../../components/CircleBackButton';
import {
  MANAGE_SUBSCRIPTIONS_URL,
  NOTHING_DUE_TODAY,
  PRIVACY_URL,
  SUBSCRIPTION_DISCLOSURE,
  SUBSCRIPTION_TITLE,
  TERMS_URL,
} from '../../copy/subscription';
import { APPLE_TRIAL_LABEL, computeEntitlement } from '../../domain/entitlement';
import { FREE_FOREVER_SUMMARY, PRO_PAYWALL_BENEFITS } from '../../domain/proGating';
import { useShotdayDb } from '../../hooks/useShotdayDb';
import {
  fetchProducts,
  isIapAvailable,
  purchaseProduct,
  restorePurchases,
  type SubscriptionProduct,
} from '../../iap/iap';
import { savingsLabelForProducts } from '../../iap/pricing';
import { useTheme } from '../../theme/ThemeProvider';

type PaywallParams = {
  /** End-of-onboarding entry — Skip finishes setup and opens Home. */
  fromOnboarding?: boolean;
};

export function PaywallScreen(): React.ReactElement {
  const theme = useTheme();
  const navigation = useNavigation();
  const route = useRoute();
  const fromOnboarding = Boolean(
    (route.params as PaywallParams | undefined)?.fromOnboarding,
  );
  const { db, updateDb } = useShotdayDb();
  const [products, setProducts] = useState<SubscriptionProduct[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const ent = computeEntitlement(db.profile, new Date());

  const finishOnboardingIfNeeded = (): void => {
    if (!fromOnboarding) return;
    updateDb((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        onboardingComplete: true,
        hasSeenOnboardingPaywall: true,
      },
    }));
  };

  const dismiss = (): void => {
    finishOnboardingIfNeeded();
    if (!fromOnboarding && navigation.canGoBack()) {
      navigation.goBack();
    }
    // fromOnboarding: Root swaps to AppNavigator when onboardingComplete flips.
  };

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
      updateDb((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          proUntil: result.proUntil,
          onboardingComplete: fromOnboarding ? true : prev.profile.onboardingComplete,
          hasSeenOnboardingPaywall: fromOnboarding
            ? true
            : prev.profile.hasSeenOnboardingPaywall,
        },
      }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert('Welcome to Pro', 'Thanks for supporting Shotday.', [
        {
          text: 'OK',
          onPress: () => {
            if (!fromOnboarding && navigation.canGoBack()) navigation.goBack();
          },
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
      updateDb((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          proUntil: result.proUntil,
          onboardingComplete: fromOnboarding ? true : prev.profile.onboardingComplete,
          hasSeenOnboardingPaywall: fromOnboarding
            ? true
            : prev.profile.hasSeenOnboardingPaywall,
        },
      }));
      Alert.alert('Restored', 'Your subscription is active again.', [
        {
          text: 'OK',
          onPress: () => {
            if (!fromOnboarding && navigation.canGoBack()) navigation.goBack();
          },
        },
      ]);
    } else if (result.error === 'unavailable') {
      Alert.alert(
        'Unavailable here',
        'Restore needs an App Store build. For local testing, use Settings → Dev Tools to try Pro.',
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
  const headline = isPro ? 'You’re Pro' : 'Unlock Shotday Pro';
  const description = isPro
    ? 'Thanks. You’re helping keep Shotday private, account-free, and ad-free.'
    : fromOnboarding
      ? `Logging stays free forever. Try Pro free for 7 days — including unlimited Food Snap — or skip and log your first shot.`
      : `Logging stays free forever. Pro adds weekly insights, reminders, reports, and unlimited Food Snap — with a ${APPLE_TRIAL_LABEL} via Apple when you subscribe.`;

  const purchaseLabel = purchasing
    ? 'Processing…'
    : isPro
      ? 'Manage subscription'
      : hasIntroTrial
        ? `Start ${selectedProduct?.introLabel ?? '7 days free'} — $0.00 today`
        : `Subscribe (${selectedProduct?.priceString ?? '$34.99'})`;

  const periodSuffix = selectedProduct?.period === 'YEAR' ? '/year' : '/month';
  const priceLabel = `${selectedProduct?.priceString ?? (selectedProduct?.period === 'YEAR' ? '$34.99' : '$9.99')}${periodSuffix}`;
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

      <ScrollView
        contentContainerStyle={{
          padding: theme.spacing.lg,
          paddingTop: 8,
          // Keep last plan/legal lines clear of the sticky Not now / Done button.
          paddingBottom: theme.spacing['2xl'],
        }}
      >
        <Text style={[theme.typography.hero, { color: theme.colors.text }]}>{headline}</Text>
        <Text style={[theme.typography.body, { color: theme.colors.textMuted, marginTop: 6 }]}>
          {description}
        </Text>

        {!isPro && (
          <Pressable
            onPress={dismiss}
            accessibilityRole="button"
            accessibilityLabel={skipLabel}
            hitSlop={8}
            style={({ pressed }) => [{ marginTop: 12, opacity: pressed ? 0.55 : 1 }]}
          >
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.primary, textAlign: 'left' },
              ]}
            >
              {skipLabel}
            </Text>
          </Pressable>
        )}

        {ent !== 'PRO' && (
          <View
            style={[
              styles.contrastBlock,
              {
                backgroundColor: theme.colors.surfaceMuted,
                borderRadius: theme.radii.lg,
                marginTop: 20,
              },
            ]}
          >
            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
              FREE FOREVER
            </Text>
            {FREE_FOREVER_SUMMARY.map((line) => (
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
        )}

        <View style={{ marginTop: ent === 'PRO' ? 28 : 16 }}>
          {ent !== 'PRO' && (
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.primary, marginBottom: 10 },
              ]}
            >
              PRO INCLUDES
            </Text>
          )}
          {PRO_PAYWALL_BENEFITS.map((b) => (
            <View
              key={b.title}
              style={[
                styles.benefit,
                { backgroundColor: theme.colors.surface, borderRadius: theme.radii.lg },
              ]}
            >
              <Text style={[theme.typography.heading, { color: theme.colors.text }]}>{b.title}</Text>
              <Text
                style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}
              >
                {b.body}
              </Text>
            </View>
          ))}
        </View>

        {ent !== 'PRO' && (
          <>
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.textMuted, marginTop: 32, marginBottom: 12 },
              ]}
            >
              CHOOSE A PLAN
            </Text>
            {loading ? (
              <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 24 }} />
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
                      borderRadius: theme.radii.lg,
                      borderWidth: selectedId === p.id ? 2 : 1,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[theme.typography.heading, { color: theme.colors.text }]}>
                      {p.title}
                      {p.period === 'YEAR' && (
                        <Text
                          style={[theme.typography.captionMedium, { color: theme.colors.success }]}
                        >
                          {yearlySavingsLabel
                            ? `  · ${yearlySavingsLabel}`
                            : '  · best value'}
                        </Text>
                      )}
                    </Text>
                    <Text
                      style={[
                        theme.typography.caption,
                        { color: theme.colors.textMuted, marginTop: 2 },
                      ]}
                    >
                      {p.period === 'YEAR' ? 'Billed once a year' : 'Billed every month'}
                      {p.introLabel ? ` · ${p.introLabel}` : ''}
                    </Text>
                  </View>
                  <Text style={[theme.typography.heading, { color: theme.colors.primary }]}>
                    {p.priceString}
                  </Text>
                </Pressable>
              ))
            )}

            <Button
              label={purchaseLabel}
              fullWidth
              size="lg"
              loading={purchasing}
              disabled={!selectedId || purchasing}
              onPress={onPurchase}
              style={{ marginTop: 16 }}
            />

            {hasIntroTrial && !isPro ? (
              <Text
                style={[
                  theme.typography.bodyMedium,
                  {
                    color: theme.colors.text,
                    marginTop: 12,
                    textAlign: 'center',
                    lineHeight: 22,
                  },
                ]}
              >
                {NOTHING_DUE_TODAY}
              </Text>
            ) : null}

            {offeringsUnavailable && (
              <Pressable onPress={loadProducts} style={{ marginTop: 10 }}>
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

            <Text
              style={[
                theme.typography.caption,
                {
                  color: theme.colors.textMuted,
                  marginTop: 8,
                  marginBottom: 4,
                  textAlign: 'center',
                },
              ]}
            >
              {trialTermsText}
            </Text>

            <Pressable
              onPress={onRestore}
              disabled={restoring}
              style={({ pressed }) => [{ marginTop: 14, opacity: pressed ? 0.5 : 1 }]}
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

            <Text
              style={[
                theme.typography.caption,
                {
                  color: theme.colors.textMuted,
                  marginTop: 24,
                  textAlign: 'center',
                  lineHeight: 18,
                },
              ]}
            >
              {SUBSCRIPTION_DISCLOSURE}
            </Text>

            <View style={styles.linkRow}>
              <Pressable
                onPress={() => Linking.openURL(TERMS_URL).catch(() => {})}
                accessibilityRole="link"
                accessibilityLabel="Open Terms of Use"
                hitSlop={8}
                style={({ pressed }) => [{ opacity: pressed ? 0.5 : 1 }]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  Terms of Use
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
                onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})}
                accessibilityRole="link"
                accessibilityLabel="Open Privacy Policy"
                hitSlop={8}
                style={({ pressed }) => [{ opacity: pressed ? 0.5 : 1 }]}
              >
                <Text style={[theme.typography.captionMedium, { color: theme.colors.primary }]}>
                  Privacy Policy
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {ent === 'PRO' && (
          <Pressable
            onPress={() => Linking.openURL(MANAGE_SUBSCRIPTIONS_URL).catch(() => {})}
            style={({ pressed }) => [{ marginTop: 12, opacity: pressed ? 0.5 : 1 }]}
          >
            <Text
              style={[
                theme.typography.captionMedium,
                { color: theme.colors.primary, textAlign: 'center' },
              ]}
            >
              Manage subscription
            </Text>
          </Pressable>
        )}
      </ScrollView>

      <Button
        label={isPro ? 'Done' : skipLabel}
        variant="ghost"
        fullWidth
        haptic={false}
        onPress={dismiss}
        style={{ margin: theme.spacing.lg, marginTop: 0 }}
      />
    </SafeAreaView>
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
  return 'Purchases need an App Store install of Shotday. For local testing, use Settings → Dev Tools to try Pro.';
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 4,
  },
  contrastBlock: { padding: 14 },
  benefit: { padding: 14, marginBottom: 10 },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    marginBottom: 10,
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
});
