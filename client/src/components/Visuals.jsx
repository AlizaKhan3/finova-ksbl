import Icon from './Icons';
import { statusLabel } from '../lib/format';

const PILL = {
  submitted: 'warn', under_review: 'warn', pending_approval: 'info', returned_for_correction: 'warn', on_hold: 'bad',
  approved: 'good', rejected: 'bad', disbursed: 'info', active: 'good', closed: 'neutral',
  on_time: 'good', late: 'warn', overdue: 'bad', pending: 'neutral', partial: 'warn',
  Low: 'good', Medium: 'warn', High: 'bad',
  mock: 'neutral', solana: 'violet', intact: 'good', tampered: 'bad', unverified: 'warn',
  verified: 'good', needs_review: 'warn', auto_rejected: 'bad', fraud_suspected: 'bad', fraud_confirmed: 'bad', incomplete: 'warn',
  executed: 'good', escalated: 'bad', expired: 'neutral', cancelled: 'neutral', stale: 'warn', execution_failed: 'bad',
};

const TONE = {
  good: 'bg-good-soft text-good-ink ring-good/20',
  warn: 'bg-warn-soft text-warn-ink ring-warn/20',
  bad: 'bg-bad-soft text-bad-ink ring-bad/20',
  info: 'bg-sky-50 text-sky-900 ring-sky-500/20',
  violet: 'bg-violet-50 text-violet-900 ring-violet-500/20',
  neutral: 'bg-ink/[0.05] text-ink-muted ring-ink/10',
};
const DOT = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', info: 'bg-sky-500', violet: 'bg-violet-500', neutral: 'bg-ink-faint' };

export function Pill({ value, children }) {
  const tone = PILL[value] || 'neutral';
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONE[tone]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />
      {children || statusLabel(value)}
    </span>
  );
}

export function ScoreNote({ ai }) {
  const source = ai?.explanation?.source;
  const provider = ai?.explanation?.provider;
  const fromModel = source === 'llm' ? (provider === 'openai' ? 'OpenAI' : 'Gemini') : 'Template';
  return (
    <p className="mt-2 text-xs leading-relaxed text-ink-muted">
      Explanation: {fromModel}. Model {ai?.modelVersion || '—'}. Trained on synthetic data.
      Scores support a decision, they do not make one.
    </p>
  );
}

export function ScoreRing({ score = 0, band }) {
  const pct = Math.min(1, Math.max(0, (score - 300) / 600));
  const radius = 52;
  const circ = 2 * Math.PI * radius;
  const color = band === 'Low' ? '#12a150' : band === 'High' ? '#dc2626' : '#e0a800';
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#efefec" strokeWidth="9" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${circ * pct} ${circ}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-display text-4xl font-bold leading-none tracking-tight text-ink">{score || '—'}</div>
        <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">of 900</div>
      </div>
    </div>
  );
}

export function Factors({ factors = [] }) {
  if (!factors.length) return <p className="text-sm text-ink-muted">No factor breakdown yet.</p>;
  return (
    <ul className="space-y-3">
      {factors.map((factor) => (
        <li key={factor.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{factor.label}</span>
            <span className="text-right text-ink-muted">{factor.display}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/[0.06]">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${factor.direction === 'supports' ? 'bg-moss' : factor.direction === 'weakens' ? 'bg-clay' : 'bg-ink-faint'}`}
              style={{ width: `${Math.max(6, Math.min(100, Number(factor.impactPct) || 0))}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {factor.direction === 'supports' ? 'Supports repayment' : factor.direction === 'weakens' ? 'Raises risk' : 'Neutral'}
            {' · '}
            {Math.round(Number(factor.impactPct) || 0)}% of the explanation
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Empty({ title, body, action, icon = 'layers' }) {
  return (
    <div className="card px-6 py-12 text-center">
      <span className="icon-chip mx-auto h-12 w-12"><Icon name={icon} className="h-6 w-6" /></span>
      <h2 className="mt-4 font-display text-xl font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">{body}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function Banner({ tone = 'info', children }) {
  const tones = {
    info: ['border-line bg-white text-ink', 'info', 'text-ink-muted'],
    error: ['border-bad/25 bg-bad-soft text-bad-ink', 'x', 'text-bad'],
    good: ['border-good/25 bg-good-soft text-good-ink', 'checkCircle', 'text-good'],
    warn: ['border-warn/25 bg-warn-soft text-warn-ink', 'alert', 'text-warn'],
  };
  const [cls, icon, iconCls] = tones[tone] || tones.info;
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed ${cls}`}>
      <Icon name={icon} className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${iconCls}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, sub, actions }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="flex items-center gap-3 py-10 text-sm text-ink-muted" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink/15 border-t-ink" />
      {label}
    </div>
  );
}

export function StatTile({ label, value, icon, hint, tone }) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="text-[13px] font-medium text-ink-muted">{label}</div>
        {icon && <span className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${tone === 'dark' ? 'bg-ink text-sun' : 'bg-sun-soft text-sun-ink'}`}><Icon name={icon} className="h-[18px] w-[18px]" /></span>}
      </div>
      <div className="mt-3 font-display text-[1.75rem] font-bold leading-none tracking-tight tabular-nums">{value}</div>
      {hint && <div className="mt-2 text-xs text-ink-faint">{hint}</div>}
    </div>
  );
}
