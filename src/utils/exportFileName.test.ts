import { sanitizeExportFileName } from './exportFileName';

describe('sanitizeExportFileName', () => {
  it('preserves csv and json extensions', () => {
    expect(sanitizeExportFileName('Shotday-Data-Export-2026-12-06.csv')).toBe(
      'Shotday-Data-Export-2026-12-06.csv',
    );
    expect(sanitizeExportFileName('Shotday backup.json')).toBe('Shotday-backup.json');
  });

  it('defaults to .txt when no extension is provided', () => {
    expect(sanitizeExportFileName('Shotday export')).toBe('Shotday-export.txt');
  });
});
