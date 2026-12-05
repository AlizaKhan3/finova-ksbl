import { statusLabel } from '../lib/format';

const PILL = {
  submitted: 'bg-amber-100 text-amber-950',
  approved: 'bg-emerald-100 text-emerald-950',
  rejected: 'bg-rose-100 text-rose-950',
  disbursed: 'bg-teal-100 text-teal-950',
  active: 'bg-emerald-100 text-emerald-950',
  closed: 'bg-stone-200 text-stone-700',
  on_time: 'bg-emerald-100 text-emerald-950',
  late: 'bg-amber-100 text-amber-950',
  overdue: 'bg-rose-100 text-rose-950',
  pending: 'bg-stone-100 text-stone-600',
  partial: 'bg-amber-50 text-amber-900',
  Low: 'bg-emerald-100 text-emerald-950',
  Medium: 'bg-amber-100 text-amber-950',
  High: 'bg-rose-100 text-rose-950',
  mock: 'bg-stone-200 text-stone-700',
  solana: 'bg-violet-100 text-violet-950',
  intact: 'bg-emerald-100 text-emerald-950',
  tampered: 'bg-rose-100 text-rose-950',
  unverified: 'bg-amber-100 text-amber-950',
};

export function Pill({ value, children }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${PILL[value] || 'bg-stone-100 text-stone-700'}`}>
      {children || statusLabel(value)}
    </span>
  );
}

export function ScoreNote({ ai }) {
  const source = ai?.explanation?.source;
  const provider = ai?.explanation?.provider;
  const fromModel = source === 'llm' ? (provider === 'openai' ? 'OpenAI' : 'Gemini') : 'Template';
  return (
    <p className="mt-2 text-xs leading-relaxed text-stone-500">
      Explanation: {fromModel}. Model {ai?.modelVersion || '—'}. Trained on synthetic data.
      Scores support a decision, they do not make one.
    </p>
  );
}

export function ScoreRing({ score = 0, band }) {
  const pct = Math.min(1, Math.max(0, (score - 300) / 600));
  const radius = 52;
  const circ = 2 * Math.PI * radius;
  const color = band === 'Low' ? '#2d6a4f' : band === 'High' ? '#8c3a32' : '#a67c2d';
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#e4dccb" strokeWidth="8" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${circ * pct} ${circ}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-display text-4xl leading-none text-ink">{score || '—'}</div>
        <div className="mt-1 text-[11px] uppercase tracking-wider text-stone-500">of 900</div>
      </div>
    </div>
  );
}

export function Factors({ factors = [] }) {
  if (!factors.length) return <p className="text-sm text-stone-500">No factor breakdown yet.</p>;
  return (
    <ul className="space-y-3">
      {factors.map((factor) => (
        <li key={factor.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{factor.label}</span>
            <span className="text-right text-stone-500">{factor.display}</span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-sand">
            <div
              className={`h-1.5 rounded-full ${factor.direction === 'supports' ? 'bg-moss' : factor.direction === 'weakens' ? 'bg-clay' : 'bg-stone-400'}`}
              style={{ width: `${Math.max(6, Math.min(100, Number(factor.impactPct) || 0))}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-stone-500">
            {factor.direction === 'supports' ? 'Supports repayment' : factor.direction === 'weakens' ? 'Raises risk' : 'Neutral'}
            {' · '}
            {Math.round(Number(factor.impactPct) || 0)}% of the explanation
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Empty({ title, body, action }) {
  return (
    <div className="card px-6 py-10 text-center">
      <h2 className="font-display text-2xl">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-stone-600">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Banner({ tone = 'info', children }) {
  const tones = {
    info: 'border-sand bg-white text-ink',
    error: 'border-rose-200 bg-rose-50 text-rose-950',
    good: 'border-emerald-200 bg-emerald-50 text-emerald-950',
    warn: 'border-amber-200 bg-amber-50 text-amber-950',
  };
  return <div className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${tones[tone] || tones.info}`}>{children}</div>;
}
