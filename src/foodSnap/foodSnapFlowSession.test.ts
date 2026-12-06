import { isFoodSnapFlowActive, setFoodSnapFlowActive } from './foodSnapFlowSession';

describe('foodSnapFlowSession', () => {
  afterEach(() => {
    setFoodSnapFlowActive(false);
  });

  it('defaults inactive', () => {
    expect(isFoodSnapFlowActive()).toBe(false);
  });

  it('tracks active Snap flow for Home mutex', () => {
    setFoodSnapFlowActive(true);
    expect(isFoodSnapFlowActive()).toBe(true);
    setFoodSnapFlowActive(false);
    expect(isFoodSnapFlowActive()).toBe(false);
  });
});
