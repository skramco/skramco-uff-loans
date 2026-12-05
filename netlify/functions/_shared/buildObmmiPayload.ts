/**
 * Optimal Blue Mortgage Market Indices (OBMMI) via FRED.
 * Shared by the /api/rates Netlify function and the Vite dev middleware.
 *
 * OBMMI series are daily (business days) and reflect locked rates from
 * Optimal Blue's pricing engine. They are national averages, not UFF quotes.
 */

export type ObmmiSeriesConfig = {
  id: string;
  label: string;
  description: string;
};

export const OBMMI_SERIES: Record<string, ObmmiSeriesConfig> = {
  conforming30: { id: 'OBMMIC30YF',     label: '30-Year Fixed Conforming', description: 'Conventional loans within conforming limits' },
  conforming15: { id: 'OBMMIC15YF',     label: '15-Year Fixed Conforming', description: 'Conventional loans within conforming limits' },
  jumbo30:      { id: 'OBMMIJUMBO30YF', label: '30-Year Fixed Jumbo',      description: 'Loans above conforming limits' },
  fha30:        { id: 'OBMMIFHA30YF',   label: '30-Year Fixed FHA',        description: 'FHA-insured loans' },
  va30:         { id: 'OBMMIVA30YF',    label: '30-Year Fixed VA',         description: 'VA-guaranteed loans' },
  usda30:       { id: 'OBMMIUSDA30YF',  label: '30-Year Fixed USDA',       description: 'USDA-guaranteed rural loans' },
};

/** 30-year conforming bands by LTV and FICO, as published by Optimal Blue on FRED. */
export const OBMMI_LTV_BANDS = [
  { key: 'le80', label: '20% or more down', short: '≤ 80% LTV', code: 'LVLE80' },
  { key: 'gt80', label: 'Less than 20% down', short: '> 80% LTV', code: 'LVGT80' },
] as const;

export const OBMMI_FICO_BANDS = [
  { key: 'lt680', label: 'Under 680', code: 'FLT680' },
  { key: '680_699', label: '680–699', code: 'FB680A699' },
  { key: '700_719', label: '700–719', code: 'FB700A719' },
  { key: '720_739', label: '720–739', code: 'FB720A739' },
  { key: 'ge740', label: '740+', code: 'FGE740' },
] as const;

export type ObmmiLtvKey = (typeof OBMMI_LTV_BANDS)[number]['key'];
export type ObmmiFicoKey = (typeof OBMMI_FICO_BANDS)[number]['key'];

export function bandSeriesId(ltvCode: string, ficoCode: string): string {
  return `OBMMIC30YF${ltvCode}${ficoCode}`;
}

export const OBMMI_BAND_SERIES_IDS: string[] = OBMMI_LTV_BANDS.flatMap((l) =>
  OBMMI_FICO_BANDS.map((f) => bandSeriesId(l.code, f.code)),
);

/** Daily series: hide a row if its latest value is older than this (covers long holiday weekends). */
export const OBMMI_STALE_AFTER_DAYS = 10;

/** Enough rows to find two real values when FRED returns "." for holidays. */
export const OBMMI_FETCH_LIMIT = 10;

export type ObmmiPoint = { date: string; value: number };

export type ObmmiRow = {
  key: string;
  seriesId: string;
  product: string;
  description: string;
  rate: string;
  change: string;
  observationDate: string;
  previousDate: string;
};

export type ObmmiBand = {
  ltv: ObmmiLtvKey;
  fico: ObmmiFicoKey;
  seriesId: string;
  rate: string;
  change: string;
  observationDate: string;
};

export type ObmmiPayload = {
  rows: ObmmiRow[];
  /** 30-year conforming by LTV × FICO band. Empty when FRED has none fresh. */
  bands: ObmmiBand[];
  observationDate: string | null;
  source: string;
  sourceUrl: string;
  disclaimer: string;
};

/** Parse raw FRED observations (any order) into ascending numeric points, dropping "." placeholders. */
export function parseFredObservations(
  observations: { date: string; value: string }[] | null | undefined,
): ObmmiPoint[] {
  if (!observations?.length) return [];
  return observations
    .filter((o) => o.value !== '.')
    .map((o) => ({ date: o.date, value: parseFloat(o.value) }))
    .filter((o) => !Number.isNaN(o.value))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function isStale(dateStr: string, now: Date): boolean {
  const obs = new Date(`${dateStr}T12:00:00Z`);
  return (now.getTime() - obs.getTime()) / 86_400_000 > OBMMI_STALE_AFTER_DAYS;
}

export function buildObmmiPayload(
  seriesData: Record<string, ObmmiPoint[] | null | undefined>,
  now = new Date(),
): ObmmiPayload {
  const rows: ObmmiRow[] = [];

  for (const [key, cfg] of Object.entries(OBMMI_SERIES)) {
    const points = seriesData[cfg.id];
    if (!points?.length) continue;
    const latest = points[points.length - 1];
    if (isStale(latest.date, now)) continue;
    const prev = points.length > 1 ? points[points.length - 2] : latest;
    const change = Math.round((latest.value - prev.value) * 1000) / 1000;

    rows.push({
      key,
      seriesId: cfg.id,
      product: cfg.label,
      description: cfg.description,
      rate: latest.value.toFixed(3),
      change: change.toFixed(3),
      observationDate: latest.date,
      previousDate: prev.date,
    });
  }

  const bands: ObmmiBand[] = [];
  for (const l of OBMMI_LTV_BANDS) {
    for (const f of OBMMI_FICO_BANDS) {
      const seriesId = bandSeriesId(l.code, f.code);
      const points = seriesData[seriesId];
      if (!points?.length) continue;
      const latest = points[points.length - 1];
      if (isStale(latest.date, now)) continue;
      const prev = points.length > 1 ? points[points.length - 2] : latest;
      bands.push({
        ltv: l.key,
        fico: f.key,
        seriesId,
        rate: latest.value.toFixed(3),
        change: (Math.round((latest.value - prev.value) * 1000) / 1000).toFixed(3),
        observationDate: latest.date,
      });
    }
  }

  const observationDate = rows.reduce<string | null>(
    (max, r) => (max === null || r.observationDate > max ? r.observationDate : max),
    null,
  );

  return {
    rows,
    bands,
    observationDate,
    source: 'Optimal Blue Mortgage Market Indices via FRED',
    sourceUrl: 'https://fred.stlouisfed.org/release?rid=473',
    disclaimer:
      'OBMMI figures are national daily averages of rates locked through the Optimal Blue pricing engine. They are not offers, locks, or United Fidelity Funding rate quotes.',
  };
}

/** Fetch one OBMMI series from FRED. Server-side only: the API key must never reach the browser. */
export async function fetchObmmiSeries(seriesId: string, apiKey: string): Promise<ObmmiPoint[] | null> {
  const url =
    `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(seriesId)}` +
    `&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=${OBMMI_FETCH_LIMIT}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as { observations?: { date: string; value: string }[] };
    const points = parseFredObservations(data.observations);
    return points.length ? points : null;
  } catch {
    return null;
  }
}

export async function fetchAllObmmi(apiKey: string, now = new Date()): Promise<ObmmiPayload> {
  const ids = [...Object.values(OBMMI_SERIES).map((cfg) => cfg.id), ...OBMMI_BAND_SERIES_IDS];
  const results = await Promise.all(ids.map((id) => fetchObmmiSeries(id, apiKey)));
  const seriesData: Record<string, ObmmiPoint[] | null> = {};
  ids.forEach((id, i) => { seriesData[id] = results[i]; });
  return buildObmmiPayload(seriesData, now);
}
