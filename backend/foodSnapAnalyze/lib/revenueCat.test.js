const { fetchSubscriber } = require('./revenueCat');

describe('fetchSubscriber', () => {
  it('returns inactive when missing key or user', async () => {
    await expect(fetchSubscriber('', 'secret')).resolves.toEqual({ active: false, tier: null });
    await expect(fetchSubscriber('u1', '')).resolves.toEqual({ active: false, tier: null });
  });

  it('maps active pro entitlement', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        subscriber: {
          entitlements: {
            pro: { expires_date: null, period_type: 'normal' },
          },
        },
      }),
    });
    await expect(fetchSubscriber('u1', 'sk', fetchImpl)).resolves.toEqual({
      active: true,
      tier: 'pro',
    });
  });

  it('maps trial period_type to trial tier', async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        subscriber: {
          entitlements: {
            pro: { expires_date: future, period_type: 'trial' },
          },
        },
      }),
    });
    await expect(fetchSubscriber('u1', 'sk', fetchImpl)).resolves.toEqual({
      active: true,
      tier: 'trial',
    });
  });

  it('treats expired entitlement as inactive', async () => {
    const past = new Date(Date.now() - 86400000).toISOString();
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        subscriber: {
          entitlements: {
            pro: { expires_date: past, period_type: 'normal' },
          },
        },
      }),
    });
    await expect(fetchSubscriber('u1', 'sk', fetchImpl)).resolves.toEqual({
      active: false,
      tier: null,
    });
  });
});
