jest.mock('../iap/iap', () => ({
  getRevenueCatAppUserId: jest.fn(),
}));

import { getRevenueCatAppUserId } from '../iap/iap';
import { getRcAppUserId } from './getRcAppUserId';

const mockGet = getRevenueCatAppUserId as jest.MockedFunction<typeof getRevenueCatAppUserId>;

describe('getRcAppUserId', () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it('prefers RevenueCat app user id', async () => {
    mockGet.mockResolvedValue('rc-user-123');
    await expect(getRcAppUserId('snap-fallback')).resolves.toBe('rc-user-123');
  });

  it('falls back when RC unavailable', async () => {
    mockGet.mockResolvedValue(null);
    await expect(getRcAppUserId('snap-fallback')).resolves.toBe('snap-fallback');
  });
});
