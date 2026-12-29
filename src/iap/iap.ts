// In-app purchases — RevenueCat wrapper with Expo Go safety net.
//
// The native `react-native-purchases` module is NOT in Expo Go's bundled
// native modules. Importing it statically in Expo Go would crash on first
// call. We solve this with two layers:
//
//   1. `isIapAvailable()` — environment probe. Expo Go reports
//      `Constants.appOwnership === 'expo'`. In that case we never load
//      the native module and the rest of the surface area no-ops.
//
//   2. Runtime require + try/catch around every native call. Even when
//      we DO load the module, individual calls may throw on simulators
//      without StoreKit configuration; we degrade gracefully.
//
// The shape exported here is the public IAP surface. The Settings +
// Paywall screens program against this; they don't know whether they're
// talking to a real RC instance, a no-op stub, or a dev-mode stand-in.

import Constants from 'expo-constants';
import {
  FALLBACK_MONTHLY_PRICE_STRING,
  FALLBACK_MONTHLY_USD,
  FALLBACK_YEARLY_PRICE_STRING,
  FALLBACK_YEARLY_USD,
} from './pricing';

export interface SubscriptionProduct {
  id: string;
  title: string;
  /** Pre-formatted price string like "$9.99". */
  priceString: string;
  /** Numeric price in the product’s currency when StoreKit/RC provides it. */
  price?: number | null;
  /** Period in App Store terms: "MONTH" or "YEAR". */
  period: 'MONTH' | 'YEAR';
  /** Human-readable introductory offer from StoreKit/RevenueCat when present (e.g. "7 days free"). */
  introLabel?: string | null;
  /** True when returning placeholder products because live offerings were unavailable. */
  isFallback?: boolean;
}

export interface PurchaseResult {
  /** True when the purchase completed and pro entitlement is active. */
  success: boolean;
  /** ISO timestamp until which the entitlement is valid; null on failure. */
  proUntil: string | null;
  /** Reason on failure ("user_cancelled", "network", etc.). null on success. */
  error: string | null;
}

/** App Store product identifiers. Configured in App Store Connect (Phase F). */
export const PRODUCT_IDS = {
  monthly: 'com.senthil.shotday.monthly',
  yearly: 'com.senthil.shotday.yearly',
} as const;

/** Returns true when we're running in an environment with native IAP support. */
export function isIapAvailable(): boolean {
  // Expo Go uses 'expo' for appOwnership. Bare/dev-client/standalone is null/undefined.
  return Constants.appOwnership !== 'expo';
}

/**
 * Lazy-loads the native module. Returns null when unavailable.
 * Cached so we only attempt the require once per session.
 */
let cachedModule: unknown = null;
let triedModule = false;
function loadPurchasesModule(): unknown {
  if (triedModule) return cachedModule;
  triedModule = true;
  if (!isIapAvailable()) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-purchases');
    cachedModule = mod?.default ?? mod;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

interface PurchasesLike {
  configure?: (cfg: { apiKey: string }) => Promise<void> | void;
  getOfferings?: () => Promise<unknown>;
  purchasePackage?: (pkg: unknown) => Promise<unknown>;
  restorePurchases?: () => Promise<unknown>;
  getCustomerInfo?: () => Promise<unknown>;
  getAppUserID?: () => Promise<string> | string;
}

function asPurchases(): PurchasesLike | null {
  const mod = loadPurchasesModule();
  return (mod as PurchasesLike) ?? null;
}

let configurePromise: Promise<void> | null = null;
let iapConfigured = false;

/** One-time RevenueCat configuration call. Safe to invoke when unavailable. */
export async function configureIap(apiKey: string): Promise<void> {
  if (iapConfigured) return;
  if (configurePromise) return configurePromise;
  const p = asPurchases();
  const configureFn = p?.configure;
  if (!configureFn) return;
  configurePromise = (async () => {
    try {
      await configureFn({ apiKey });
      iapConfigured = true;
    } catch (e) {
      console.warn('[shotday] configureIap failed', e);
    } finally {
      configurePromise = null;
    }
  })();
  return configurePromise;
}

async function ensureIapConfigured(): Promise<void> {
  if (iapConfigured) return;
  if (configurePromise) {
    await configurePromise;
    return;
  }
  const key = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
  if (key && isIapAvailable()) {
    await configureIap(key);
  }
}

/**
 * RevenueCat anonymous / identified App User ID after configureIap.
 * Null when Purchases is unavailable — callers should fall back locally.
 */
export async function getRevenueCatAppUserId(): Promise<string | null> {
  await ensureIapConfigured();
  const p = asPurchases();
  if (!p?.getAppUserID) return null;
  try {
    const id = await Promise.resolve(p.getAppUserID());
    return typeof id === 'string' && id.trim().length > 0 ? id.trim() : null;
  } catch (e) {
    console.warn('[shotday] getAppUserID failed', e);
    return null;
  }
}

/**
 * Returns the available products (monthly + yearly). When IAP is
 * unavailable (Expo Go, simulator without StoreKit) we return mock
 * products so the paywall UI still renders. Mock prices are placeholders
 * — the real numbers are configured in App Store Connect.
 */
export async function fetchProducts(): Promise<SubscriptionProduct[]> {
  const mock: SubscriptionProduct[] = [
    {
      id: PRODUCT_IDS.monthly,
      title: 'Monthly',
      priceString: FALLBACK_MONTHLY_PRICE_STRING,
      price: FALLBACK_MONTHLY_USD,
      period: 'MONTH',
      introLabel: '7 days free',
      isFallback: true,
    },
    {
      id: PRODUCT_IDS.yearly,
      title: 'Yearly',
      priceString: FALLBACK_YEARLY_PRICE_STRING,
      price: FALLBACK_YEARLY_USD,
      period: 'YEAR',
      introLabel: '7 days free',
      isFallback: true,
    },
  ];
  if (!isIapAvailable()) return mock;
  await ensureIapConfigured();

  const p = asPurchases();
  if (!p?.getOfferings) return mock;
  try {
    const offerings = (await p.getOfferings()) as {
      current?: {
        availablePackages?: Array<{
          identifier?: string;
          product?: {
            identifier?: string;
            title?: string;
            price?: number;
            priceString?: string;
            subscriptionPeriod?: string;
            introPrice?: {
              price?: number;
              priceString?: string;
              periodNumberOfUnits?: number;
              periodUnit?: string;
            } | null;
          };
        }>;
      };
    };
    const pkgs = offerings?.current?.availablePackages ?? [];
    if (pkgs.length === 0) return mock;
    return pkgs.map((pkg) => {
      const intro = pkg.product?.introPrice;
      let introLabel: string | null = null;
      if (intro) {
        if (intro.price === 0 && intro.periodNumberOfUnits && intro.periodUnit) {
          const unit = intro.periodUnit.toLowerCase();
          introLabel = `${intro.periodNumberOfUnits} ${unit}${intro.periodNumberOfUnits > 1 ? 's' : ''} free`;
        } else if (intro.priceString) {
          introLabel = intro.priceString;
        }
      }
      const numeric =
        typeof pkg.product?.price === 'number' && Number.isFinite(pkg.product.price)
          ? pkg.product.price
          : null;
      const period: 'MONTH' | 'YEAR' = (pkg.product?.subscriptionPeriod ?? 'P1M').includes('Y')
        ? 'YEAR'
        : 'MONTH';
      return {
        id: pkg.identifier ?? pkg.product?.identifier ?? PRODUCT_IDS.monthly,
        title: pkg.product?.title ?? 'Subscription',
        priceString:
          pkg.product?.priceString ??
          (period === 'YEAR' ? FALLBACK_YEARLY_PRICE_STRING : FALLBACK_MONTHLY_PRICE_STRING),
        price: numeric,
        period,
        introLabel,
        isFallback: false,
      };
    });
  } catch (e) {
    console.warn('[shotday] fetchProducts failed', e);
    return mock;
  }
}

/**
 * Attempts a purchase. In Expo Go / simulator this is a no-op that returns
 * `{ success: false, error: 'unavailable' }` so the UI shows the right
 * empty-state. Real purchases route through RevenueCat.
 */
export async function purchaseProduct(productId: string): Promise<PurchaseResult> {
  if (!isIapAvailable()) {
    return { success: false, proUntil: null, error: 'unavailable' };
  }
  await ensureIapConfigured();
  const p = asPurchases();
  if (!p?.getOfferings || !p?.purchasePackage) {
    return { success: false, proUntil: null, error: 'unavailable' };
  }
  try {
    const offerings = (await p.getOfferings()) as {
      current?: {
        availablePackages?: Array<{
          identifier?: string;
          product?: { identifier?: string };
        }>;
      };
    };
    const pkg = offerings?.current?.availablePackages?.find(
      (pkg) => pkg.identifier === productId || pkg.product?.identifier === productId,
    );
    if (!pkg) return { success: false, proUntil: null, error: 'product_not_found' };
    const result = (await p.purchasePackage(pkg)) as {
      customerInfo?: {
        entitlements?: {
          active?: Record<string, { expirationDate?: string }>;
        };
      };
    };
    const entitlements = result?.customerInfo?.entitlements?.active;
    const proEntitlement =
      entitlements?.pro ??
      entitlements?.pro_access ??
      (entitlements ? Object.values(entitlements)[0] : undefined);
    if (proEntitlement?.expirationDate) {
      return { success: true, proUntil: proEntitlement.expirationDate, error: null };
    }
    return { success: false, proUntil: null, error: 'no_entitlement' };
  } catch (e: unknown) {
    const code = (e as { userCancelled?: boolean })?.userCancelled
      ? 'user_cancelled'
      : (e as { message?: string })?.message ?? 'unknown';
    if (code !== 'user_cancelled') {
      console.warn('[shotday] purchaseProduct failed', e);
    }
    return { success: false, proUntil: null, error: code };
  }
}

type CustomerInfoLike = {
  entitlements?: {
    active?: Record<string, { expirationDate?: string | null }>;
  };
};

function proUntilFromCustomerInfo(info: CustomerInfoLike | null | undefined): string | null {
  const entitlements = info?.entitlements?.active;
  const proEntitlement =
    entitlements?.pro ??
    entitlements?.pro_access ??
    (entitlements ? Object.values(entitlements)[0] : undefined);
  const expiry = proEntitlement?.expirationDate;
  return typeof expiry === 'string' && expiry.length > 0 ? expiry : null;
}

/**
 * Quiet sync from RevenueCat customer info (no App Store restore sheet).
 * Call on launch / foreground so trial/paid Pro doesn't silently expire
 * when only the local `proUntil` stamp is stale.
 */
export async function syncProEntitlement(): Promise<PurchaseResult> {
  if (!isIapAvailable()) {
    return { success: false, proUntil: null, error: 'unavailable' };
  }
  await ensureIapConfigured();
  const p = asPurchases();
  if (!p?.getCustomerInfo) {
    return { success: false, proUntil: null, error: 'unavailable' };
  }
  try {
    const info = (await p.getCustomerInfo()) as CustomerInfoLike;
    const proUntil = proUntilFromCustomerInfo(info);
    if (proUntil) {
      return { success: true, proUntil, error: null };
    }
    return { success: false, proUntil: null, error: 'no_entitlement' };
  } catch (e: unknown) {
    console.warn('[shotday] syncProEntitlement failed', e);
    return { success: false, proUntil: null, error: (e as { message?: string })?.message ?? 'unknown' };
  }
}

/** Re-checks active entitlements with the App Store. Apple-required button on Paywall. */
export async function restorePurchases(): Promise<PurchaseResult> {
  if (!isIapAvailable()) {
    return { success: false, proUntil: null, error: 'unavailable' };
  }
  await ensureIapConfigured();
  const p = asPurchases();
  if (!p?.restorePurchases) {
    return { success: false, proUntil: null, error: 'unavailable' };
  }
  try {
    const info = (await p.restorePurchases()) as CustomerInfoLike;
    const proUntil = proUntilFromCustomerInfo(info);
    if (proUntil) {
      return { success: true, proUntil, error: null };
    }
    return { success: false, proUntil: null, error: 'no_entitlement' };
  } catch (e: unknown) {
    console.warn('[shotday] restorePurchases failed', e);
    return { success: false, proUntil: null, error: (e as { message?: string })?.message ?? 'unknown' };
  }
}
