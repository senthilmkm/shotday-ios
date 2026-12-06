/**
 * Shotday Food Snap proxy — Option B.
 * App → this function → CalSnap analyzeMeal (or Gemini later).
 * NEVER edit CalSnapAI source from Shotday work.
 */

const { Firestore } = require('@google-cloud/firestore');
const { fetchSubscriber } = require('./lib/revenueCat');
const { queryFreeSnapBit, setFreeSnapBitUsed } = require('./lib/deviceCheck');
const { createQuotaStore, nextUtcMidnightIso } = require('./lib/quotaStore');

const ANALYZE_MEAL_URL =
  process.env.CALSNAP_ANALYZE_URL ||
  'https://us-central1-calsnap-ai-app.cloudfunctions.net/analyzeMeal';

const ABUSE_LIMIT = Number(process.env.FOOD_SNAP_DAILY_ABUSE_LIMIT || 30);
const DEV_BYPASS = process.env.FOOD_SNAP_DEV_BYPASS === '1';

let db;
let quotaStore;

function getQuotaStore() {
  if (!quotaStore) {
    db = db || new Firestore();
    quotaStore = createQuotaStore(db);
  }
  return quotaStore;
}

function cors(res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
}

function bad(res, status, code, message, extra = {}) {
  return res.status(status).json({
    ok: false,
    code,
    message,
    tier: extra.tier ?? null,
    remaining: extra.remaining ?? 0,
    reset_at: extra.reset_at ?? null,
    upgrade: extra.upgrade ?? false,
    request_id: extra.request_id ?? null,
  });
}

function stripDataUrl(imageBase64) {
  if (typeof imageBase64 !== 'string') return '';
  const m = imageBase64.match(/^data:image\/[a-zA-Z+]+;base64,(.+)$/);
  return m ? m[1] : imageBase64;
}

function parseTimestamp(iso) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : NaN;
}

async function forwardToAnalyzeMeal(imageBase64, rcAppUserId) {
  const bearer = (process.env.CALSNAP_BEARER_TOKEN || '').trim();
  const appSecret = (process.env.CALSNAP_APP_SECRET || '').trim();
  if (!bearer) {
    const err = new Error('missing_calsnap_bearer');
    err.code = 'TEMP_UNAVAILABLE';
    throw err;
  }

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${bearer}`,
    'X-App-User-Id': rcAppUserId || 'shotday-user',
    // Shotday already enforced quota — avoid CalSnap free gate double-charge
    'X-Is-Pro': 'true',
  };
  if (appSecret) headers['X-CalSnap-App-Secret'] = appSecret;

  const res = await fetch(ANALYZE_MEAL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      image_base64: imageBase64,
      user_id: rcAppUserId || 'shotday-user',
      is_pro: true,
    }),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success || !json?.data) {
    const err = new Error(json?.error || 'upstream_failed');
    err.code = 'UPSTREAM_ERROR';
    err.status = res.status;
    throw err;
  }
  return json.data;
}

/**
 * Cloud Function entry (2nd gen HTTP / Firebase onRequest compatible).
 */
async function foodSnapAnalyze(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  if (req.method !== 'POST') return bad(res, 405, 'INVALID_REQUEST', 'POST only');

  const body = req.body || {};
  const requestId = typeof body.request_id === 'string' ? body.request_id.trim() : '';
  const rcAppUserId = typeof body.rc_app_user_id === 'string' ? body.rc_app_user_id.trim() : '';
  const deviceCheckToken =
    typeof body.device_check_token === 'string' ? body.device_check_token.trim() : '';
  const clientTs = typeof body.client_timestamp === 'string' ? body.client_timestamp : '';
  let imageBase64 = stripDataUrl(body.image_base64);

  if (!requestId || !rcAppUserId || !imageBase64) {
    return bad(res, 400, 'INVALID_REQUEST', 'Missing required fields', { request_id: requestId || null });
  }
  if (imageBase64.length > 10 * 1024 * 1024) {
    return bad(res, 413, 'IMAGE_TOO_LARGE', 'Photo is too large — try again with a smaller one.', {
      request_id: requestId,
    });
  }

  const skew = Math.abs(Date.now() - parseTimestamp(clientTs));
  if (!Number.isFinite(skew) || skew > 5 * 60 * 1000) {
    return bad(res, 400, 'INVALID_REQUEST', 'Clock mismatch — check the date on your iPhone.', {
      request_id: requestId,
    });
  }

  const store = getQuotaStore();
  try {
    const dup = await store.rememberRequestId(requestId);
    if (dup) {
      return bad(res, 400, 'INVALID_REQUEST', 'Duplicate request', { request_id: requestId });
    }
  } catch (e) {
    console.warn('[foodSnapAnalyze] request id store failed', e);
  }

  // ── Entitlement ──────────────────────────────────────────────
  let entitlement = { active: false, tier: null };
  try {
    entitlement = await fetchSubscriber(rcAppUserId, process.env.REVENUECAT_SECRET_API_KEY || '');
  } catch (e) {
    console.warn('[foodSnapAnalyze] RC error', e);
  }

  // ── DeviceCheck (required in production) ─────────────────────
  let deviceBit0 = false;
  if (!DEV_BYPASS) {
    if (!deviceCheckToken) {
      return bad(res, 403, 'DEVICE_CHECK_FAILED', 'Couldn’t verify this iPhone. Try again on your phone, or log protein by hand.', {
        request_id: requestId,
      });
    }
    const q = await queryFreeSnapBit(deviceCheckToken, process.env);
    if (!q.ok) {
      return bad(res, 503, 'TEMP_UNAVAILABLE', 'Food Snap is briefly unavailable. Try again in a moment, or log protein by hand.', {
        request_id: requestId,
      });
    }
    deviceBit0 = q.bit0;
  }

  const mirrorKey = `rc:${rcAppUserId}`;
  let mirrorUsed = false;
  try {
    mirrorUsed = await store.isFreeMirrorUsed(mirrorKey);
  } catch (e) {
    console.warn('[foodSnapAnalyze] free mirror read failed', e);
  }

  // ── Trial / Pro path ─────────────────────────────────────────
  if (entitlement.active) {
    let daily = 0;
    try {
      daily = await store.getDailyCount(rcAppUserId);
    } catch (e) {
      console.warn('[foodSnapAnalyze] daily count failed', e);
    }
    if (daily >= ABUSE_LIMIT) {
      return bad(res, 429, 'ABUSE_LIMIT', 'Daily safety limit reached — try again tomorrow.', {
        tier: entitlement.tier || 'pro',
        remaining: 0,
        reset_at: nextUtcMidnightIso(),
        request_id: requestId,
      });
    }

    try {
      const data = await forwardToAnalyzeMeal(imageBase64, rcAppUserId);
      try {
        await store.incrDailyCount(rcAppUserId);
      } catch (e) {
        console.warn('[foodSnapAnalyze] daily incr failed', e);
      }
      return res.status(200).json({
        ok: true,
        tier: entitlement.tier || 'pro',
        remaining: null,
        data: {
          dish_name: data.dish_name,
          total_calories: data.total_calories,
          total_protein_g: data.total_protein_g,
          total_carbs_g: data.total_carbs_g,
          total_fat_g: data.total_fat_g,
          total_fiber_g: data.total_fiber_g,
          ai_tip: data.ai_tip ?? null,
        },
        request_id: requestId,
      });
    } catch (e) {
      console.warn('[foodSnapAnalyze] upstream', e);
      return bad(res, 502, e.code || 'UPSTREAM_ERROR', 'Couldn’t estimate that meal. Try again or log protein by hand.', {
        request_id: requestId,
        tier: entitlement.tier || 'pro',
      });
    }
  }

  // ── Free path: 1 lifetime ────────────────────────────────────
  // Claim quota BEFORE analyze so uninstall/reinstall, concurrent taps,
  // or a crash after success cannot mint a second free Snap.
  if (deviceBit0 || mirrorUsed) {
    return bad(res, 429, 'QUOTA_EXCEEDED', 'You’ve used your free Food Snap. Try Pro for more estimates.', {
      tier: 'free',
      remaining: 0,
      upgrade: true,
      request_id: requestId,
    });
  }

  // DeviceCheck bit first — survives wipe/reinstall on the same iPhone.
  if (!DEV_BYPASS && deviceCheckToken) {
    const updated = await setFreeSnapBitUsed(deviceCheckToken, process.env);
    if (!updated.ok) {
      return bad(
        res,
        503,
        'TEMP_UNAVAILABLE',
        'Food Snap is briefly unavailable. Try again in a moment, or log protein by hand.',
        { request_id: requestId, tier: 'free' },
      );
    }
  }

  let claimed = false;
  try {
    claimed = await store.claimFreeMirror(mirrorKey);
  } catch (e) {
    console.warn('[foodSnapAnalyze] free mirror claim failed', e);
    return bad(
      res,
      503,
      'TEMP_UNAVAILABLE',
      'Food Snap is briefly unavailable. Try again in a moment, or log protein by hand.',
      { request_id: requestId, tier: 'free' },
    );
  }
  if (!claimed) {
    return bad(res, 429, 'QUOTA_EXCEEDED', 'You’ve used your free Food Snap. Try Pro for more estimates.', {
      tier: 'free',
      remaining: 0,
      upgrade: true,
      request_id: requestId,
    });
  }

  try {
    const data = await forwardToAnalyzeMeal(imageBase64, rcAppUserId);

    return res.status(200).json({
      ok: true,
      tier: 'free',
      remaining: 0,
      data: {
        dish_name: data.dish_name,
        total_calories: data.total_calories,
        total_protein_g: data.total_protein_g,
        total_carbs_g: data.total_carbs_g,
        total_fat_g: data.total_fat_g,
        total_fiber_g: data.total_fiber_g,
        ai_tip: data.ai_tip ?? null,
      },
      request_id: requestId,
    });
  } catch (e) {
    // Quota already claimed — do not refund (blocks fail-then-retry abuse).
    console.warn('[foodSnapAnalyze] upstream free', e);
    return bad(res, 502, e.code || 'UPSTREAM_ERROR', 'Couldn’t estimate that meal. Try again or log protein by hand.', {
      request_id: requestId,
      tier: 'free',
    });
  }
}

module.exports = { foodSnapAnalyze };
