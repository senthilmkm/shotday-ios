export type FoodSnapTier = 'free' | 'trial' | 'pro';

export type FoodSnapAnalyzeSuccess = {
  ok: true;
  tier: FoodSnapTier;
  remaining: number | null;
  data: {
    dish_name: string;
    total_calories: number;
    total_protein_g: number;
    total_carbs_g: number;
    total_fat_g: number;
    total_fiber_g: number;
    ai_tip?: string | null;
  };
  request_id: string;
};

export type FoodSnapAnalyzeError = {
  ok: false;
  code:
    | 'QUOTA_EXCEEDED'
    | 'ABUSE_LIMIT'
    | 'DEVICE_CHECK_FAILED'
    | 'INVALID_REQUEST'
    | 'IMAGE_TOO_LARGE'
    | 'UPSTREAM_ERROR'
    | 'UNAUTHORIZED'
    | 'TEMP_UNAVAILABLE'
    | 'NETWORK';
  message: string;
  tier: FoodSnapTier | null;
  remaining: number;
  upgrade?: boolean;
  request_id: string | null;
};

export type FoodSnapAnalyzeResult = FoodSnapAnalyzeSuccess | FoodSnapAnalyzeError;

export type FoodSnapAnalyzeInput = {
  imageBase64: string;
  deviceCheckToken: string | null;
  rcAppUserId: string;
  snapUserId?: string | null;
  appVersion: string;
  /** Abort in-flight estimate (Cancel on analyzing screen). */
  signal?: AbortSignal;
  /** Client timeout ms — default 45s so hung networks never trap. */
  timeoutMs?: number;
};

/** Default client timeout for Food Snap analyze. */
export const FOOD_SNAP_ANALYZE_TIMEOUT_MS = 45_000;

/**
 * Public proxy URL (also in eas.json). Used when an EAS Update was published
 * without EXPO_PUBLIC_FOOD_SNAP_PROXY_URL — otherwise Snap fails closed with
 * “Couldn’t estimate” and never hits the server.
 */
export const FOOD_SNAP_PROXY_URL_FALLBACK =
  'https://us-central1-shotday-ios.cloudfunctions.net/foodSnapAnalyze';

function resolveProxyUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL?.trim() ?? '';
  return fromEnv || FOOD_SNAP_PROXY_URL_FALLBACK;
}

function newRequestId(): string {
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'AbortError';
}

/**
 * Calls Shotday proxy only (never CalSnap directly).
 * When proxy URL is missing, returns a clear TEMP_UNAVAILABLE (no crash).
 */
export async function analyzeFoodSnap(
  input: FoodSnapAnalyzeInput,
  fetchImpl: typeof fetch = fetch,
): Promise<FoodSnapAnalyzeResult> {
  const requestId = newRequestId();
  const url = resolveProxyUrl();
  if (!url) {
    return {
      ok: false,
      code: 'TEMP_UNAVAILABLE',
      message: 'Food Snap isn’t available yet. You can still log protein by hand.',
      tier: null,
      remaining: 0,
      request_id: requestId,
    };
  }

  const timeoutMs = input.timeoutMs ?? FOOD_SNAP_ANALYZE_TIMEOUT_MS;
  const controller = new AbortController();
  const onOuterAbort = (): void => controller.abort();
  if (input.signal) {
    if (input.signal.aborted) {
      return {
        ok: false,
        code: 'NETWORK',
        message: 'Estimate cancelled. You can still log protein by hand.',
        tier: null,
        remaining: 0,
        request_id: requestId,
      };
    }
    input.signal.addEventListener('abort', onOuterAbort);
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        image_base64: input.imageBase64,
        device_check_token: input.deviceCheckToken,
        rc_app_user_id: input.rcAppUserId,
        request_id: requestId,
        client_timestamp: new Date().toISOString(),
        snap_user_id: input.snapUserId ?? undefined,
        app_version: input.appVersion,
        platform: 'ios',
      }),
    });

    const json = (await res.json().catch(() => null)) as FoodSnapAnalyzeResult | null;
    if (json && typeof json === 'object' && 'ok' in json) {
      return json;
    }

    if (res.status === 429) {
      return {
        ok: false,
        code: 'QUOTA_EXCEEDED',
        message: 'You’ve used your free Food Snap. Try Pro for more estimates.',
        tier: 'free',
        remaining: 0,
        upgrade: true,
        request_id: requestId,
      };
    }

    return {
      ok: false,
      code: res.status >= 500 ? 'UPSTREAM_ERROR' : 'INVALID_REQUEST',
      message: 'Couldn’t estimate that meal. Try again or log protein by hand.',
      tier: null,
      remaining: 0,
      request_id: requestId,
    };
  } catch (err) {
    if (isAbortError(err) || controller.signal.aborted) {
      const cancelledByUser = Boolean(input.signal?.aborted);
      return {
        ok: false,
        code: 'NETWORK',
        message: cancelledByUser
          ? 'Estimate cancelled. You can still log protein by hand.'
          : 'That took too long. Try again or log protein by hand.',
        tier: null,
        remaining: 0,
        request_id: requestId,
      };
    }
    return {
      ok: false,
      code: 'NETWORK',
      message: 'No connection. Connect to estimate — or log protein by hand.',
      tier: null,
      remaining: 0,
      request_id: requestId,
    };
  } finally {
    clearTimeout(timer);
    if (input.signal) {
      input.signal.removeEventListener('abort', onOuterAbort);
    }
  }
}
