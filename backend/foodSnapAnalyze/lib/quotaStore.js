/**
 * Firestore-backed daily abuse counters + optional free-bit mirror.
 * Works with @google-cloud/firestore Admin SDK.
 */

function utcDayKey(d = new Date()) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function nextUtcMidnightIso(d = new Date()) {
  const n = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0));
  return n.toISOString();
}

function createQuotaStore(db) {
  return {
    async getDailyCount(rcAppUserId) {
      const id = `${rcAppUserId}_${utcDayKey()}`;
      const snap = await db.collection('foodSnapDaily').doc(id).get();
      return snap.exists ? Number(snap.data().count || 0) : 0;
    },

    async incrDailyCount(rcAppUserId) {
      const id = `${rcAppUserId}_${utcDayKey()}`;
      const ref = db.collection('foodSnapDaily').doc(id);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const count = snap.exists ? Number(snap.data().count || 0) + 1 : 1;
        tx.set(ref, { count, updatedAt: new Date().toISOString() }, { merge: true });
      });
    },

    async isFreeMirrorUsed(key) {
      if (!key) return false;
      const snap = await db.collection('foodSnapFree').doc(key).get();
      return snap.exists && snap.data().used === true;
    },

    async markFreeMirrorUsed(key) {
      if (!key) return;
      await db.collection('foodSnapFree').doc(key).set(
        { used: true, usedAt: new Date().toISOString() },
        { merge: true },
      );
    },

    /**
     * Atomically claim the lifetime free Snap for this key.
     * Returns true if this caller won the claim; false if already used.
     * Claim before upstream analyze so concurrent / crash races cannot
     * grant a second free estimate.
     */
    async claimFreeMirror(key) {
      if (!key) return false;
      const ref = db.collection('foodSnapFree').doc(key);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists && snap.data().used === true) {
          return false;
        }
        tx.set(
          ref,
          { used: true, usedAt: new Date().toISOString() },
          { merge: true },
        );
        return true;
      });
    },

    async rememberRequestId(requestId) {
      if (!requestId) return false;
      const ref = db.collection('foodSnapRequests').doc(requestId);
      const snap = await ref.get();
      if (snap.exists) return true; // duplicate
      await ref.set({ at: new Date().toISOString() });
      return false;
    },
  };
}

module.exports = { createQuotaStore, utcDayKey, nextUtcMidnightIso };
