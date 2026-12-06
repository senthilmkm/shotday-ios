jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  manipulateAsync: jest.fn(),
}));

import * as ImageManipulator from 'expo-image-manipulator';
import { MAX_SNAP_BASE64_CHARS, prepareSnapImage } from './prepareSnapImage';

const manipulateAsync = ImageManipulator.manipulateAsync as jest.MockedFunction<
  typeof ImageManipulator.manipulateAsync
>;

describe('prepareSnapImage', () => {
  beforeEach(() => {
    manipulateAsync.mockReset();
  });

  it('accepts picker base64 under the size budget', async () => {
    const result = await prepareSnapImage({
      uri: 'file://meal.jpg',
      base64: 'abc123',
    });
    expect(result).toEqual({ ok: true, base64: 'abc123' });
    expect(manipulateAsync).not.toHaveBeenCalled();
  });

  it('strips data-url prefix', async () => {
    const result = await prepareSnapImage({
      uri: 'file://meal.jpg',
      base64: 'data:image/jpeg;base64,xyz',
    });
    expect(result).toEqual({ ok: true, base64: 'xyz' });
  });

  it('compresses when picker base64 is too large', async () => {
    const huge = 'x'.repeat(MAX_SNAP_BASE64_CHARS + 10);
    manipulateAsync.mockResolvedValueOnce({
      uri: 'file://out.jpg',
      width: 800,
      height: 600,
      base64: 'small',
    });
    const result = await prepareSnapImage({ uri: 'file://meal.jpg', base64: huge });
    expect(result).toEqual({ ok: true, base64: 'small' });
    expect(manipulateAsync).toHaveBeenCalled();
  });

  it('returns TOO_LARGE when all compress passes fail the budget', async () => {
    const huge = 'y'.repeat(MAX_SNAP_BASE64_CHARS + 1);
    manipulateAsync.mockResolvedValue({
      uri: 'file://out.jpg',
      width: 640,
      height: 480,
      base64: huge,
    });
    const result = await prepareSnapImage({ uri: 'file://meal.jpg', base64: huge });
    expect(result).toEqual({ ok: false, reason: 'TOO_LARGE' });
  });
});
