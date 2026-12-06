import { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';

export type LtvKey = 'le80' | 'gt80';
export type FicoKey = 'lt680' | '680_699' | '700_719' | '720_739' | 'ge740';

export interface ObmmiBand {
  ltv: LtvKey;
  fico: FicoKey;
  seriesId: string;
  rate: string;
  change: string;
  observationDate: string;
}

const LTV_OPTIONS: { key: LtvKey; label: string; hint: string }[] = [
  { key: 'le80', label: '20% or more', hint: 'LTV 80% or less' },
  { key: 'gt80', label: 'Less than 20%', hint: 'LTV above 80%' },
];

const FICO_OPTIONS: { key: FicoKey; label: string }[] = [
  { key: 'lt680', label: 'Under 680' },
  { key: '680_699', label: '680–699' },
  { key: '700_719', label: '700–719' },
  { key: '720_739', label: '720–739' },
  { key: 'ge740', label: '740+' },
];

interface Props {
  bands: ObmmiBand[];
  /** Overall 30-year conforming index, for comparison. */
  averageRate?: string;
  formatDate: (d?: string) => string | null;
}

function Segmented<K extends string>({
  label,
  options,
  value,
  onChange,
  isAvailable,
}: {
  label: string;
  options: { key: K; label: string; hint?: string }[];
  value: K;
  onChange: (k: K) => void;
  isAvailable: (k: K) => boolean;
}) {
  return (
    <fieldset>
      <legend className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">{label}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const selected = o.key === value;
          const available = isAvailable(o.key);
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!available}
              title={o.hint}
              onClick={() => onChange(o.key)}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                selected
                  ? 'bg-brand-600 border-brand-600 text-white'
                  : 'bg-white border-gray-200 text-gray-700 hover:border-brand-300 hover:text-brand-700'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function ObmmiBandPicker({ bands, averageRate, formatDate }: Props) {
  const byKey = useMemo(() => {
    const m = new Map<string, ObmmiBand>();
    bands.forEach((b) => m.set(`${b.ltv}:${b.fico}`, b));
    return m;
  }, [bands]);

  const [ltv, setLtv] = useState<LtvKey>(() => (bands.some((b) => b.ltv === 'le80') ? 'le80' : 'gt80'));
  const [fico, setFico] = useState<FicoKey>(() =>
    bands.some((b) => b.fico === 'ge740') ? 'ge740' : (bands[0]?.fico ?? 'ge740'),
  );

  const selected = byKey.get(`${ltv}:${fico}`);
  const rowForLtv = FICO_OPTIONS.map((f) => ({ ...f, band: byKey.get(`${ltv}:${f.key}`) }));
  const rates = rowForLtv.flatMap((r) => (r.band ? [parseFloat(r.band.rate)] : []));
  const min = Math.min(...rates);
  const max = Math.max(...rates);

  const avg = averageRate ? parseFloat(averageRate) : null;
  const diff = selected && avg !== null ? Math.round((parseFloat(selected.rate) - avg) * 1000) / 1000 : null;
  const changeNum = selected ? parseFloat(selected.change) : 0;

  return (
    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6 md:p-8">
      <h3 className="text-xl font-bold text-gray-900">30-year conforming: see rates for borrowers like you</h3>
      <p className="text-sm text-gray-600 mt-1 mb-6">
        Pick a credit score range and down payment to see what borrowers in that group locked on average. No sign-up, no credit check.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="space-y-5">
          <Segmented
            label="Credit score"
            options={FICO_OPTIONS}
            value={fico}
            onChange={setFico}
            isAvailable={(k) => byKey.has(`${ltv}:${k}`)}
          />
          <Segmented
            label="Down payment"
            options={LTV_OPTIONS}
            value={ltv}
            onChange={setLtv}
            isAvailable={(k) => byKey.has(`${k}:${fico}`)}
          />

          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              How credit score moves the rate ({LTV_OPTIONS.find((o) => o.key === ltv)?.label.toLowerCase()} down)
            </p>
            <div className="space-y-1.5">
              {rowForLtv.map((r) => {
                if (!r.band) return null;
                const v = parseFloat(r.band.rate);
                const pct = max > min ? 35 + ((v - min) / (max - min)) * 65 : 100;
                const isSel = r.key === fico;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setFico(r.key)}
                    className="w-full flex items-center gap-3 text-left group"
                    aria-label={`${r.label}: ${r.band.rate}%`}
                  >
                    <span className={`w-20 shrink-0 text-xs ${isSel ? 'font-bold text-gray-900' : 'text-gray-600'}`}>{r.label}</span>
                    <span className="flex-1 h-5 rounded bg-white border border-gray-100 overflow-hidden">
                      <span
                        className={`block h-full rounded ${isSel ? 'bg-brand-600' : 'bg-gray-300 group-hover:bg-brand-300'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                    <span className={`w-16 shrink-0 text-right text-xs tabular-nums ${isSel ? 'font-bold text-gray-900' : 'text-gray-600'}`}>
                      {r.band.rate}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-gray-200 p-6 shadow-sm self-start" aria-live="polite">
          {selected ? (
            <>
              <p className="text-sm text-gray-600">Average locked rate</p>
              <p className="text-5xl font-extrabold text-gray-900 mt-1 tabular-nums">{selected.rate}%</p>
              <div className="mt-3 flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
                    changeNum < 0 ? 'bg-green-50 text-green-700' : changeNum > 0 ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-500'
                  }`}
                >
                  {changeNum < 0 ? <TrendingDown className="w-3 h-3" /> : changeNum > 0 ? <TrendingUp className="w-3 h-3" /> : null}
                  {changeNum > 0 ? '+' : ''}{selected.change}%
                </span>
                <span className="text-xs text-gray-500">vs. prior day</span>
              </div>
              {diff !== null && averageRate && (
                <p className="mt-4 text-sm text-gray-700">
                  {diff === 0
                    ? `Same as the ${averageRate}% average for all 30-year conforming loans.`
                    : `${Math.abs(diff).toFixed(3)}% ${diff < 0 ? 'below' : 'above'} the ${averageRate}% average for all 30-year conforming loans.`}
                </p>
              )}
              <p className="mt-4 text-[11px] text-gray-400">
                {formatDate(selected.observationDate)} · FRED {selected.seriesId}
              </p>
            </>
          ) : (
            <p className="text-sm text-gray-600">No data for this combination today. Try another range.</p>
          )}
        </div>
      </div>
    </div>
  );
}
