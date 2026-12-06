/**
 * Server-side RevenueCat entitlement lookup.
 * Secret API key only — never the public appl_ key.
 */

async function fetchSubscriber(appUserId, secretApiKey, fetchImpl = fetch) {
  if (!appUserId || !secretApiKey) {
    return { active: false, tier: null };
  }
  const url = `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secretApiKey}`,
      'Content-Type': 'application/json',
    },
  });
  if (!res.ok) {
    console.warn('[foodSnapAnalyze] RC lookup failed', res.status);
    return { active: false, tier: null };
  }
  const body = await res.json();
  const entitlements = body?.subscriber?.entitlements || {};
  // Only Shotday Pro entitlement ids — never grant Snap for unrelated RC products.
  const pro = entitlements.pro || entitlements.pro_access || null;

  if (!pro) return { active: false, tier: null };

  const expires = pro.expires_date ? new Date(pro.expires_date) : null;
  if (expires && Number.isFinite(expires.getTime()) && expires.getTime() <= Date.now()) {
    return { active: false, tier: null };
  }

  // Intro period heuristic when RC exposes period_type
  const periodType = String(pro.period_type || '').toLowerCase();
  const tier = periodType.includes('trial') || periodType.includes('intro') ? 'trial' : 'pro';
  return { active: true, tier };
}

module.exports = { fetchSubscriber };
