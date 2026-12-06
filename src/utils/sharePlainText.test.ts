import { Alert, Share } from 'react-native';
import { sharePlainText } from './sharePlainText';

jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() },
  Share: { share: jest.fn() },
}));

describe('sharePlainText', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns true when Share.share resolves', async () => {
    (Share.share as jest.Mock).mockResolvedValue({ action: 'sharedAction' });
    await expect(sharePlainText('hello', 'Title')).resolves.toBe(true);
    expect(Share.share).toHaveBeenCalledWith({ message: 'hello', title: 'Title' });
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('alerts and returns false when Share.share rejects', async () => {
    (Share.share as jest.Mock).mockRejectedValue(new Error('boom'));
    await expect(sharePlainText('hello')).resolves.toBe(false);
    expect(Alert.alert).toHaveBeenCalledWith('Couldn’t share', expect.any(String));
  });
});
