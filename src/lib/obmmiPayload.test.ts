import { describe, expect, it } from 'vitest';
import {
  OBMMI_BAND_SERIES_IDS,
  buildObmmiPayload,
  parseFredObservations,
} from '../../netlify/functions/_shared/buildObmmiPayload';

const now = new Date('2026-12-05T15:00:00Z');

describe('parseFredObservations', () => {
  it('drops holiday placeholders and sorts ascending', () => {
    const points = parseFredObservations([
      { date: '2026-12-04', value: '6.215' },
      { date: '2026-12-03', value: '.' },
      { date: '2026-12-02', value: '6.250' },
    ]);
    expect(points).toEqual([
      { date: '2026-12-02', value: 6.25 },
      { date: '2026-12-04', value: 6.215 },
    ]);
  });
});

describe('buildObmmiPayload', () => {
  it('formats rates and changes to 3 decimals and skips missing or stale series', () => {
    const payload = buildObmmiPayload(
      {
        OBMMIC30YF: [
          { date: '2026-12-03', value: 6.25 },
          { date: '2026-12-04', value: 6.2 },
        ],
        OBMMIFHA30YF: [{ date: '2026-11-01', value: 6.0 }],
        OBMMIVA30YF: null,
      },
      now,
    );
    expect(payload.rows).toHaveLength(1);
    expect(payload.rows[0]).toMatchObject({
      seriesId: 'OBMMIC30YF',
      rate: '6.200',
      change: '-0.050',
      observationDate: '2026-12-04',
      previousDate: '2026-12-03',
    });
    expect(payload.observationDate).toBe('2026-12-04');
  });
});

describe('LTV/FICO bands', () => {
  it('covers the 10 published 30-year conforming band series', () => {
    expect(OBMMI_BAND_SERIES_IDS).toHaveLength(10);
    expect(OBMMI_BAND_SERIES_IDS).toContain('OBMMIC30YFLVLE80FGE740');
    expect(OBMMI_BAND_SERIES_IDS).toContain('OBMMIC30YFLVGT80FB720A739');
    expect(OBMMI_BAND_SERIES_IDS).toContain('OBMMIC30YFLVLE80FLT680');
  });

  it('builds band rows keyed by LTV and FICO', () => {
    const payload = buildObmmiPayload(
      {
        OBMMIC30YFLVLE80FGE740: [
          { date: '2026-12-03', value: 6.1 },
          { date: '2026-12-04', value: 6.05 },
        ],
        OBMMIC30YFLVGT80FLT680: [{ date: '2026-11-01', value: 7.0 }],
      },
      now,
    );
    expect(payload.bands).toEqual([
      {
        ltv: 'le80',
        fico: 'ge740',
        seriesId: 'OBMMIC30YFLVLE80FGE740',
        rate: '6.050',
        change: '-0.050',
        observationDate: '2026-12-04',
      },
    ]);
  });
});
