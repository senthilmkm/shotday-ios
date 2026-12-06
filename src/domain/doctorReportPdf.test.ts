import { EMPTY_DB } from '../types/domain';
import { buildDoctorReport } from './doctorReport';
import { buildDoctorReportHtml, escapeHtml } from './doctorReportPdf';

describe('escapeHtml', () => {
  it('escapes markup characters', () => {
    expect(escapeHtml(`<script>"&'`)).toBe('&lt;script&gt;&quot;&amp;&#39;');
  });
});

describe('buildDoctorReportHtml', () => {
  it('renders a titled HTML document from a report', () => {
    const report = buildDoctorReport(
      {
        ...EMPTY_DB,
        profile: {
          ...EMPTY_DB.profile,
          drug: 'OZEMPIC',
          currentDoseMg: 0.5,
          currentDoseLabel: '0.5 mg',
        },
        injections: [
          {
            id: 'i1',
            takenAt: '2026-06-01T10:00:00.000Z',
            zone: 'BELLY_UL',
            doseMg: 0.5,
          },
        ],
      },
      new Date('2026-06-20T09:00:00'),
      'Ask about nausea',
    );
    const html = buildDoctorReportHtml(report);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Shotday Doctor Visit Report');
    expect(html).toContain('Ozempic');
    expect(html).not.toContain('OZEMPIC');
    expect(html).toContain('Ask about nausea');
    expect(html).toContain('not medical advice');
    expect(html).toContain('class="disclaimer"');
    expect(html).not.toContain('<li>—</li>');
  });

  it('does not orphan an empty em-dash list under disclaimer', () => {
    const html = buildDoctorReportHtml(buildDoctorReport(EMPTY_DB, new Date('2026-06-20T09:00:00')));
    expect(html).toMatch(/class="disclaimer"/);
    expect(html).not.toMatch(/<h2>Disclaimer[\s\S]*<li>—<\/li>/i);
  });
});
