jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() },
  Linking: {
    openURL: jest.fn(() => Promise.resolve()),
    openSettings: jest.fn(() => Promise.resolve()),
  },
}));

import { Alert, Linking } from 'react-native';
import { openExternalUrl, openSystemSettings } from './openExternalUrl';

describe('openExternalUrl', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Linking.openURL as jest.Mock).mockResolvedValue(undefined);
    (Linking.openSettings as jest.Mock).mockResolvedValue(undefined);
  });

  it('opens the URL when Linking succeeds', () => {
    openExternalUrl('https://example.com', { label: 'Privacy Policy' });
    expect(Linking.openURL).toHaveBeenCalledWith('https://example.com');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('alerts when Linking fails', async () => {
    (Linking.openURL as jest.Mock).mockRejectedValueOnce(new Error('nope'));
    openExternalUrl('https://example.com', { label: 'Privacy Policy' });
    await Promise.resolve();
    await Promise.resolve();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Couldn’t open Privacy Policy',
      'Check your connection and try again.',
    );
  });
});

describe('openSystemSettings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Linking.openSettings as jest.Mock).mockResolvedValue(undefined);
  });

  it('alerts when openSettings fails', async () => {
    (Linking.openSettings as jest.Mock).mockRejectedValueOnce(new Error('nope'));
    openSystemSettings();
    await Promise.resolve();
    await Promise.resolve();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Couldn’t open Settings',
      'Open the iOS Settings app, then find Shotday to manage permissions.',
    );
  });
});
