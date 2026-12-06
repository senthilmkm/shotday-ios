import {
  destinationForDoctorReportGap,
  weightGapMainTabsParams,
} from './doctorReportGapNav';

describe('destinationForDoctorReportGap', () => {
  it('opens Home weight sheet for WEIGHT and WEIGHT_TREND', () => {
    expect(destinationForDoctorReportGap('WEIGHT')).toEqual({
      kind: 'tabs',
      params: { screen: 'Home', params: { openWeight: true } },
    });
    expect(destinationForDoctorReportGap('WEIGHT_TREND')).toEqual({
      kind: 'tabs',
      params: { screen: 'Home', params: { openWeight: true } },
    });
    expect(weightGapMainTabsParams()).toEqual({
      screen: 'Home',
      params: { openWeight: true },
    });
  });

  it('routes other gaps to the matching screen', () => {
    expect(destinationForDoctorReportGap('DOSE')).toEqual({
      kind: 'stack',
      screen: 'DoseLadder',
    });
    expect(destinationForDoctorReportGap('SHOT')).toEqual({
      kind: 'tabs',
      params: { screen: 'Shot' },
    });
    expect(destinationForDoctorReportGap('SYMPTOMS')).toEqual({
      kind: 'tabs',
      params: { screen: 'Symptoms' },
    });
  });
});
