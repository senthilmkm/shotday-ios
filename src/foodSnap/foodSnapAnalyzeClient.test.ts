import { analyzeFoodSnap } from './foodSnapAnalyzeClient';

describe('analyzeFoodSnap', () => {
  const input = {
    imageBase64: 'abc',
    deviceCheckToken: null,
    rcAppUserId: 'rc-user',
    appVersion: '1.1.0',
  };

  it('returns TEMP_UNAVAILABLE when proxy URL is not configured', async () => {
    const prev = process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL;
    delete process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL;
    const result = await analyzeFoodSnap(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('TEMP_UNAVAILABLE');
      expect(result.message.toLowerCase()).toContain('protein');
    }
    if (prev !== undefined) process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL = prev;
  });

  it('maps a successful proxy JSON body', async () => {
    process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL = 'https://example.test/foodSnapAnalyze';
    const fetchImpl = jest.fn(async () =>
      ({
        status: 200,
        json: async () => ({
          ok: true,
          tier: 'free',
          remaining: 0,
          data: {
            dish_name: 'Bowl',
            total_calories: 400,
            total_protein_g: 30,
            total_carbs_g: 40,
            total_fat_g: 10,
            total_fiber_g: 5,
            ai_tip: null,
          },
          request_id: 'r1',
        }),
      }) as unknown as Response,
    );
    const result = await analyzeFoodSnap(input, fetchImpl as unknown as typeof fetch);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.total_calories).toBe(400);
      expect(result.data.dish_name).toBe('Bowl');
    }
  });

  it('maps network failure to NETWORK', async () => {
    process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL = 'https://example.test/foodSnapAnalyze';
    const fetchImpl = jest.fn(async () => {
      throw new Error('offline');
    });
    const result = await analyzeFoodSnap(input, fetchImpl as unknown as typeof fetch);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('NETWORK');
  });

  it('passes through QUOTA_EXCEEDED from proxy body', async () => {
    process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL = 'https://example.test/foodSnapAnalyze';
    const fetchImpl = jest.fn(async () =>
      ({
        status: 429,
        json: async () => ({
          ok: false,
          code: 'QUOTA_EXCEEDED',
          message: 'You’ve used your free Food Snap.',
          tier: 'free',
          remaining: 0,
          upgrade: true,
          request_id: 'r-q',
        }),
      }) as unknown as Response,
    );
    const result = await analyzeFoodSnap(input, fetchImpl as unknown as typeof fetch);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('QUOTA_EXCEEDED');
      expect(result.upgrade).toBe(true);
    }
  });

  it('passes through ABUSE_LIMIT and DEVICE_CHECK_FAILED', async () => {
    process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL = 'https://example.test/foodSnapAnalyze';
    for (const code of ['ABUSE_LIMIT', 'DEVICE_CHECK_FAILED'] as const) {
      const fetchImpl = jest.fn(async () =>
        ({
          status: 403,
          json: async () => ({
            ok: false,
            code,
            message: `mapped ${code}`,
            tier: 'free',
            remaining: 0,
            request_id: 'r-e',
          }),
        }) as unknown as Response,
      );
      const result = await analyzeFoodSnap(input, fetchImpl as unknown as typeof fetch);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe(code);
    }
  });

  it('maps bare 429 without JSON body to QUOTA_EXCEEDED', async () => {
    process.env.EXPO_PUBLIC_FOOD_SNAP_PROXY_URL = 'https://example.test/foodSnapAnalyze';
    const fetchImpl = jest.fn(async () =>
      ({
        status: 429,
        json: async () => null,
      }) as unknown as Response,
    );
    const result = await analyzeFoodSnap(input, fetchImpl as unknown as typeof fetch);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('QUOTA_EXCEEDED');
      expect(result.upgrade).toBe(true);
    }
  });
});
