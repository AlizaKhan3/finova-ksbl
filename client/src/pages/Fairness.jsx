import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Banner, Pill } from '../components/Visuals';

export default function Fairness() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/fairness').then(setData).catch((err) => setError(err.message));
  }, []);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <p className="text-sm text-stone-500">Building the fairness report…</p>;
  const paired = data.model?.pairedCheck;
  const cohort = data.model?.syntheticCohort;
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Responsible AI</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold md:text-4xl">Fairness</h1>
      </div>
      <section className="rounded-3xl bg-ink p-6 text-cream">
        <p className="text-lg font-semibold">{data.officerDecides}</p>
        <p className="mt-3 text-sm leading-relaxed text-cream/75">Gender is stored on the application for this report only. It is not sent to the scoring model.</p>
      </section>
      <section className="card p-5">
        <h2 className="font-display text-2xl">Not in the model</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {(data.model?.excludedFromModel || []).map((item) => (
            <span key={item} className="rounded-full border border-[#e6e2da] px-3 py-1 text-xs font-semibold">{item}</span>
          ))}
        </div>
        {paired && (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Tile label="Same file, labeled woman" value={paired.scoreWhenLabeledWoman} />
            <Tile label="Same file, labeled man" value={paired.scoreWhenLabeledMan} />
            <Tile label="Gap" value={paired.gap} />
          </div>
        )}
        {paired && <p className="mt-3 text-sm text-stone-600">{paired.note}</p>}
      </section>
      {cohort && (
        <section className="card p-5">
          <h2 className="font-display text-2xl">Synthetic cohort, gender assigned at random</h2>
          <p className="mt-1 text-sm text-stone-600">{cohort.assignment} {cohort.definition}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Tile label="Average-score disparity" value={cohort.averageScoreDisparityRatio} />
            <Tile label="Low-risk-rate disparity" value={cohort.lowRiskRateDisparityRatio} />
          </div>
          <div className="mt-4 overflow-x-auto text-sm">
            <table className="min-w-full text-left">
              <thead className="text-xs uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="py-2 pr-3">Gender</th>
                  <th className="py-2 pr-3">Files</th>
                  <th className="py-2 pr-3">Average score</th>
                  <th className="py-2">Low-risk rate</th>
                </tr>
              </thead>
              <tbody>
                {cohort.groups.map((row) => (
                  <tr key={row.gender} className="border-t border-[#e6e2da]">
                    <td className="py-2 pr-3 capitalize">{row.gender}</td>
                    <td className="py-2 pr-3">{row.count}</td>
                    <td className="py-2 pr-3">{row.averageScore}</td>
                    <td className="py-2">{row.lowRiskRate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="card p-5">
        <h2 className="font-display text-2xl">This demo book</h2>
        <p className="mt-1 text-sm text-stone-600">{data.book.definition}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Tile label="Approval disparity" value={data.book.approvalDisparityRatio ?? '—'} />
          <Tile label="Average-score disparity" value={data.book.averageScoreDisparityRatio ?? '—'} />
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-stone-500">
              <tr>
                <th className="py-2 pr-3">Gender (audit only)</th>
                <th className="py-2 pr-3">Files</th>
                <th className="py-2 pr-3">Decided</th>
                <th className="py-2 pr-3">Approval rate</th>
                <th className="py-2">Avg score</th>
              </tr>
            </thead>
            <tbody>
              {data.book.groups.map((group) => (
                <tr key={group.gender} className="border-t border-[#e6e2da]">
                  <td className="py-2 pr-3 capitalize">{group.gender}</td>
                  <td className="py-2 pr-3">{group.count}</td>
                  <td className="py-2 pr-3">{group.decided}</td>
                  <td className="py-2 pr-3">{group.approvalRate == null ? '—' : `${Math.round(group.approvalRate * 100)}%`}</td>
                  <td className="py-2">{group.averageScore ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-4 divide-y divide-[#e6e2da] text-sm">
          {data.book.files.map((file) => (
            <li key={file.reference} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{file.reference} · {file.name}</span>
              <span className="flex items-center gap-2">
                <span className="capitalize text-stone-500">{file.auditGender}</span>
                <span className="tabular-nums">{file.score}</span>
                {file.riskBand && <Pill value={file.riskBand} />}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Tile({ label, value }) {
  return (
    <div className="rounded-2xl border border-[#e6e2da] px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-stone-500">{label}</div>
      <div className="mt-1 font-display text-3xl font-extrabold">{value}</div>
    </div>
  );
}
