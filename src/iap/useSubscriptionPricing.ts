import { useCallback, useEffect, useState } from 'react';
import { APPLE_TRIAL_LABEL } from '../domain/entitlement';
import { fetchProducts, type SubscriptionProduct } from './iap';
import { formatPriceSummary, GENERIC_PRICE_SUMMARY } from './pricing';

export interface SubscriptionPricingState {
  products: SubscriptionProduct[];
  loading: boolean;
  hasLivePrices: boolean;
  monthly: SubscriptionProduct | undefined;
  yearly: SubscriptionProduct | undefined;
  /** Localized live summary (e.g. "$9.99/month or $29.99/year") or price-agnostic fallback. */
  priceSummary: string;
  /** Localized intro trial label when available, else default Apple trial label. */
  trialLabel: string;
  reload: () => Promise<void>;
}

let cachedProducts: SubscriptionProduct[] | null = null;
let inflightFetch: Promise<SubscriptionProduct[]> | null = null;
const listeners = new Set<(products: SubscriptionProduct[]) => void>();

function notifyListeners(products: SubscriptionProduct[]): void {
  for (const listener of listeners) {
    listener(products);
  }
}

async function loadSharedProducts(forceRefresh = false): Promise<SubscriptionProduct[]> {
  if (!forceRefresh && cachedProducts) return cachedProducts;
  if (!forceRefresh && inflightFetch) return inflightFetch;

  inflightFetch = fetchProducts()
    .then((list) => {
      cachedProducts = list;
      notifyListeners(list);
      return list;
    })
    .finally(() => {
      inflightFetch = null;
    });

  return inflightFetch;
}

/** Reset module cache — intended for unit tests only. */
export function _resetSubscriptionPricingCacheForTests(): void {
  cachedProducts = null;
  inflightFetch = null;
  listeners.clear();
}

/**
 * Shared live StoreKit / RevenueCat pricing hook.
 * Reads all prices and intro offers dynamically from App Store Connect so
 * price changes never require an app code change or binary release.
 */
export function useSubscriptionPricing(): SubscriptionPricingState {
  const [products, setProducts] = useState<SubscriptionProduct[]>(() => cachedProducts ?? []);
  const [loading, setLoading] = useState<boolean>(() => cachedProducts === null);

  useEffect(() => {
    let active = true;
    const onUpdate = (next: SubscriptionProduct[]): void => {
      if (active) {
        setProducts(next);
        setLoading(false);
      }
    };
    listeners.add(onUpdate);

    if (cachedProducts) {
      setProducts(cachedProducts);
      setLoading(false);
    } else {
      void loadSharedProducts(false).then((list) => {
        if (active) {
          setProducts(list);
          setLoading(false);
        }
      });
    }

    return () => {
      active = false;
      listeners.delete(onUpdate);
    };
  }, []);

  const reload = useCallback(async (): Promise<void> => {
    setLoading(true);
    const list = await loadSharedProducts(true);
    setProducts(list);
    setLoading(false);
  }, []);

  const monthly = products.find((p) => p.period === 'MONTH');
  const yearly = products.find((p) => p.period === 'YEAR');
  const hasLivePrices = products.some((p) => !p.isFallback);
  const priceSummary = hasLivePrices
    ? formatPriceSummary(
        monthly && !monthly.isFallback ? monthly.priceString : null,
        yearly && !yearly.isFallback ? yearly.priceString : null,
      )
    : GENERIC_PRICE_SUMMARY;
  const liveIntro =
    (yearly && !yearly.isFallback ? yearly.introLabel : null) ??
    (monthly && !monthly.isFallback ? monthly.introLabel : null);
  const trialLabel = liveIntro ?? APPLE_TRIAL_LABEL;

  return {
    products,
    loading,
    hasLivePrices,
    monthly,
    yearly,
    priceSummary,
    trialLabel,
    reload,
  };
}
