/**
 * Apple DeviceCheck — verify token + free-Snap bit0.
 * Bit0 = freeSnapConsumed (0 unused, 1 used).
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function appleHost() {
  return process.env.DEVICECHECK_ENV === 'development'
    ? 'https://api.development.devicecheck.apple.com'
    : 'https://api.devicecheck.apple.com';
}

function buildAppleJwt({ teamId, keyId, privateKeyPem }) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      iss: teamId,
      iat: now,
    },
    privateKeyPem,
    {
      algorithm: 'ES256',
      header: { alg: 'ES256', kid: keyId },
      expiresIn: 60 * 20,
    },
  );
}

async function postDeviceCheck(path, payload, appleJwt, fetchImpl = fetch) {
  const res = await fetchImpl(`${appleHost()}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${appleJwt}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, json, text };
}

/**
 * Query two bits. Returns { ok, bit0 } or { ok:false, reason }.
 */
async function queryFreeSnapBit(deviceToken, env, fetchImpl = fetch) {
  const teamId = (env.DEVICECHECK_TEAM_ID || '').trim();
  const keyId = (env.DEVICECHECK_KEY_ID || '').trim();
  let privateKeyPem = (env.DEVICECHECK_PRIVATE_KEY || '').trim();
  if (!teamId || !keyId || !privateKeyPem || !deviceToken) {
    return { ok: false, reason: 'missing_config_or_token' };
  }
  // Support escaped newlines from Secret Manager
  privateKeyPem = privateKeyPem.replace(/\\n/g, '\n');

  const appleJwt = buildAppleJwt({ teamId, keyId, privateKeyPem });
  const transactionId = crypto.randomUUID();
  const result = await postDeviceCheck(
    '/v1/query_two_bits',
    {
      device_token: deviceToken,
      transaction_id: transactionId,
      timestamp: Date.now(),
    },
    appleJwt,
    fetchImpl,
  );

  if (!result.ok) {
    console.warn('[foodSnapAnalyze] DeviceCheck query failed', result.status, result.text);
    return { ok: false, reason: 'apple_reject', status: result.status };
  }

  // First-time devices may return bit0/bit1 undefined — treat as unused.
  const bit0 = result.json?.bit0 === true || result.json?.bit0 === 1;
  return { ok: true, bit0: Boolean(bit0), transactionId };
}

async function setFreeSnapBitUsed(deviceToken, env, fetchImpl = fetch) {
  const teamId = (env.DEVICECHECK_TEAM_ID || '').trim();
  const keyId = (env.DEVICECHECK_KEY_ID || '').trim();
  let privateKeyPem = (env.DEVICECHECK_PRIVATE_KEY || '').trim().replace(/\\n/g, '\n');
  if (!teamId || !keyId || !privateKeyPem || !deviceToken) {
    return { ok: false, reason: 'missing_config_or_token' };
  }
  const appleJwt = buildAppleJwt({ teamId, keyId, privateKeyPem });
  const result = await postDeviceCheck(
    '/v1/update_two_bits',
    {
      device_token: deviceToken,
      transaction_id: crypto.randomUUID(),
      timestamp: Date.now(),
      bit0: true,
      bit1: false,
    },
    appleJwt,
    fetchImpl,
  );
  if (!result.ok) {
    console.warn('[foodSnapAnalyze] DeviceCheck update failed', result.status, result.text);
    return { ok: false, reason: 'apple_reject', status: result.status };
  }
  return { ok: true };
}

module.exports = { queryFreeSnapBit, setFreeSnapBitUsed, buildAppleJwt };
