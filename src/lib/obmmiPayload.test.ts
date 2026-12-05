import { describe, expect, it } from 'vitest';
import {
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
