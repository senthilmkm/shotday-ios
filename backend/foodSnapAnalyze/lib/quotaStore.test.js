const { utcDayKey, nextUtcMidnightIso, createQuotaStore } = require('./quotaStore');

describe('quotaStore helpers', () => {
  it('formats utc day key', () => {
    expect(utcDayKey(new Date(Date.UTC(2026, 2, 6, 15, 0, 0)))).toBe('20260306');
  });

  it('computes next utc midnight iso', () => {
    const iso = nextUtcMidnightIso(new Date(Date.UTC(2026, 2, 6, 15, 0, 0)));
    expect(iso).toBe('2026-03-07T00:00:00.000Z');
  });

  it('tracks free mirror + daily counts', async () => {
    const docs = new Map();
    const db = {
      collection: (name) => ({
        doc: (id) => ({
          get: async () => {
            const data = docs.get(`${name}/${id}`);
            return { exists: Boolean(data), data: () => data };
          },
          set: async (data, opts) => {
            const key = `${name}/${id}`;
            const prev = docs.get(key) || {};
            docs.set(key, opts?.merge ? { ...prev, ...data } : data);
          },
        }),
      }),
      runTransaction: async (fn) => {
        const tx = {
          get: async (ref) => ref.get(),
          set: (ref, data, opts) => ref.set(data, opts),
        };
        // Fake refs expose get/set via collection.doc pattern used in store
        await fn({
          get: async (refLike) => {
            // Our store passes DocumentReference-like; recreate via collection API in incr
            return refLike.get();
          },
          set: (refLike, data, opts) => refLike.set(data, opts),
        });
      },
    };

    // Simpler in-memory store for get/mark paths
    const simpleDb = {
      collection: (name) => ({
        doc: (id) => {
          const key = `${name}/${id}`;
          return {
            get: async () => {
              const data = docs.get(key);
              return { exists: Boolean(data), data: () => data };
            },
            set: async (data, opts) => {
              const prev = docs.get(key) || {};
              docs.set(key, opts?.merge ? { ...prev, ...data } : data);
            },
          };
        },
      }),
      runTransaction: async (fn) => {
        const tx = {
          get: async (ref) => ref.get(),
          set: (ref, data, opts) => ref.set(data, opts),
        };
        return fn(tx);
      },
    };

    const store = createQuotaStore(simpleDb);
    expect(await store.isFreeMirrorUsed('rc:u1')).toBe(false);
    await store.markFreeMirrorUsed('rc:u1');
    expect(await store.isFreeMirrorUsed('rc:u1')).toBe(true);

    expect(await store.claimFreeMirror('rc:u2')).toBe(true);
    expect(await store.isFreeMirrorUsed('rc:u2')).toBe(true);
    expect(await store.claimFreeMirror('rc:u2')).toBe(false);

    expect(await store.getDailyCount('u1')).toBe(0);
    await store.incrDailyCount('u1');
    expect(await store.getDailyCount('u1')).toBe(1);

    expect(await store.rememberRequestId('req-1')).toBe(false);
    expect(await store.rememberRequestId('req-1')).toBe(true);
  });
});
