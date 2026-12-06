import { foodEntryFromSnapReview, reviewFieldsFromSnap } from './mapFoodSnapResult';

describe('reviewFieldsFromSnap', () => {
  it('maps macros to editable strings and rounds', () => {
    expect(
      reviewFieldsFromSnap({
        dish_name: '  Salmon bowl  ',
        total_calories: 512.6,
        total_protein_g: 41.2,
        total_carbs_g: 33.4,
        total_fat_g: 18.8,
        total_fiber_g: 6.1,
      }),
    ).toEqual({
      name: 'Salmon bowl',
      calories: '513',
      protein: '41',
      carbs: '33',
      fat: '19',
      fiber: '6',
    });
  });

  it('falls back to Meal when dish name empty', () => {
    expect(
      reviewFieldsFromSnap({
        dish_name: '   ',
        total_calories: 0,
        total_protein_g: 0,
        total_carbs_g: 0,
        total_fat_g: 0,
        total_fiber_g: 0,
      }).name,
    ).toBe('Meal');
  });

  it('leaves calories blank when the estimate is missing (never fake zero)', () => {
    expect(
      reviewFieldsFromSnap({
        dish_name: 'Mystery',
        total_calories: Number.NaN,
        total_protein_g: 20,
        total_carbs_g: Number.NaN,
        total_fat_g: Number.NaN,
        total_fiber_g: Number.NaN,
      }),
    ).toEqual({
      name: 'Mystery',
      calories: '',
      protein: '20',
      carbs: '',
      fat: '',
      fiber: '',
    });
  });

  it('leaves calories blank when the proxy sends null (Number(null) must not become 0)', () => {
    expect(
      reviewFieldsFromSnap({
        dish_name: 'Mystery',
        total_calories: null as unknown as number,
        total_protein_g: 20,
        total_carbs_g: null as unknown as number,
        total_fat_g: null as unknown as number,
        total_fiber_g: null as unknown as number,
      }),
    ).toEqual({
      name: 'Mystery',
      calories: '',
      protein: '20',
      carbs: '',
      fat: '',
      fiber: '',
    });
  });
});

describe('foodEntryFromSnapReview', () => {
  it('builds a SNAP entry without any photo fields', () => {
    const entry = foodEntryFromSnapReview({
      id: 'snap-1',
      loggedAt: '2026-03-06T12:00:00.000Z',
      name: 'Oats',
      calories: '350',
      protein: '18',
      carbs: '45',
      fat: '8',
      fiber: '6',
    });
    expect('error' in entry).toBe(false);
    if ('error' in entry) return;
    expect(entry.source).toBe('SNAP');
    expect(entry.proteinGrams).toBe(18);
    expect(entry.calories).toBe(350);
    expect(entry.snapMeta?.hadPhoto).toBe(true);
    expect(entry).not.toHaveProperty('imageBase64');
    expect(entry).not.toHaveProperty('photoUri');
    expect(entry).not.toHaveProperty('localUri');
    expect(JSON.stringify(entry)).not.toMatch(/data:image|base64,/i);
  });

  it('rejects missing protein', () => {
    const entry = foodEntryFromSnapReview({
      id: 'snap-1',
      loggedAt: '2026-03-06T12:00:00.000Z',
      name: 'Oats',
      calories: '350',
      protein: '',
      carbs: '45',
      fat: '8',
      fiber: '6',
    });
    expect(entry).toEqual({
      error: 'Protein grams are required so Fuel can track your day.',
    });
  });
});
