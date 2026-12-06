import { InteractionManager, Platform } from 'react-native';
import { deferPresentation } from './deferPresentation';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  InteractionManager: {
    runAfterInteractions: jest.fn((task?: unknown) => {
      if (typeof task === 'function') (task as () => void)();
      return { then: () => Promise.resolve(), done: () => {}, cancel: jest.fn() };
    }),
  },
}));

describe('deferPresentation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (Platform as { OS: string }).OS = 'ios';
    (InteractionManager.runAfterInteractions as jest.Mock).mockImplementation((task?: unknown) => {
      if (typeof task === 'function') (task as () => void)();
      return { then: () => Promise.resolve(), done: () => {}, cancel: jest.fn() };
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('runs after the iOS dismiss delay', () => {
    const fn = jest.fn();
    deferPresentation(fn);
    expect(fn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(399);
    expect(fn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('can be cancelled before firing', () => {
    const fn = jest.fn();
    const cancel = deferPresentation(fn);
    cancel();
    jest.advanceTimersByTime(500);
    expect(fn).not.toHaveBeenCalled();
  });

  it('honors an explicit delay override', () => {
    const fn = jest.fn();
    deferPresentation(fn, 100);
    jest.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('runs immediately on android with default delay', () => {
    (Platform as { OS: string }).OS = 'android';
    const fn = jest.fn();
    deferPresentation(fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
