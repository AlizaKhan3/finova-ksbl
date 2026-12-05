import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pill } from './Visuals';

export default function PathToApproval({ path, urduFirst = false }) {
  const [urdu, setUrdu] = useState(urduFirst);
  if (!path) {
    return (
      <section className="card p-5">
        <h2 className="font-display text-2xl">Path to approval</h2>
        <p className="mt-2 text-sm text-stone-600">This file was scored before paths were stored. Open What-if to rescore the same indicators live.</p>
      </section>
    );
  }
  const moves = path.moves || [];
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Computed by rescoring</p>
          <h2 className="mt-1 font-display text-2xl">Path to a stronger file</h2>
        </div>
        <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setUrdu((value) => !value)}>{urdu ? 'English' : 'اردو'}</button>
      </div>
      <p className="mt-3 text-sm font-semibold">{path.headline}</p>
      <p className="mt-2 text-sm leading-relaxed text-stone-600" dir={urdu ? 'rtl' : 'ltr'}>
        {urdu ? path.copy?.urdu : path.copy?.english}
      </p>
      <p className="mt-2 text-xs text-stone-500">{path.method} {path.copy?.source ? `· phrasing ${path.copy.source}` : ''}</p>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {moves.map((move) => (
          <li key={move.id} className="rounded-2xl border border-[#e6e2da] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold" dir={urdu ? 'rtl' : 'ltr'}>{urdu ? move.titleUrdu : move.title}</span>
              {move.crossesBand && <Pill value={move.toBand} />}
            </div>
            <p className="mt-2 font-display text-2xl font-extrabold tracking-tight">{move.fromScore} → {move.toScore}</p>
            <p className="text-xs text-stone-500">{move.fromBand} risk to {move.toBand} risk · {move.assumption}</p>
          </li>
        ))}
        {moves.length === 0 && <li className="text-sm text-stone-500">No small change moved this score.</li>}
      </ul>
      <Link className="mt-4 inline-block text-sm font-semibold text-forest underline" to="/what-if">Open the what-if sliders</Link>
    </section>
  );
}
