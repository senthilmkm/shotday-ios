import {
  IOS_AUTH,
  permissionAllows,
  permissionClearlyDenied,
} from './permissionStatus';

describe('permissionAllows / permissionClearlyDenied', () => {
  it('allows granted and provisional', () => {
    expect(permissionAllows({ granted: true, status: 'granted' })).toBe(true);
    expect(
      permissionAllows({
        granted: false,
        status: 'undetermined',
        ios: { status: IOS_AUTH.PROVISIONAL },
      }),
    ).toBe(true);
  });

  it('does not treat probe failure as allowed or denied', () => {
    expect(permissionAllows(null)).toBe(false);
    expect(permissionClearlyDenied(null)).toBe(false);
  });

  it('detects clear denials only', () => {
    expect(permissionClearlyDenied({ status: 'denied', granted: false })).toBe(true);
    expect(
      permissionClearlyDenied({
        status: 'undetermined',
        granted: false,
        ios: { status: IOS_AUTH.DENIED },
      }),
    ).toBe(true);
    expect(permissionClearlyDenied({ status: 'undetermined', granted: false })).toBe(false);
  });
});
