import { sanitizePdfFileName } from './pdfFileName';

describe('sanitizePdfFileName', () => {
  it('adds .pdf and strips unsafe characters', () => {
    expect(sanitizePdfFileName('Shotday Doctor Report')).toBe('Shotday-Doctor-Report.pdf');
    expect(sanitizePdfFileName('export.pdf')).toBe('export.pdf');
    expect(sanitizePdfFileName('a/b\\c?.pdf')).toBe('a-b-c.pdf');
  });
});
