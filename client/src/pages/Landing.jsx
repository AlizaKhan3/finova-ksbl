import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'explain', label: 'Explainable AI' },
  { id: 'records', label: 'Tamper-evident' },
  { id: 'fair', label: 'Fairness' },
];

const CARDS = [
  { tab: 'explain', title: 'A score with the factors', body: 'Logistic regression on cash-flow and alternative data. Each bar is that field’s share of the explanation.' },
  { tab: 'explain', title: 'A path, rescored', body: 'Concrete changes — three more on-time bill months, a smaller request — are run back through the model. The new score is the model’s, not a guess.' },
  { tab: 'explain', title: 'English and Urdu', body: 'Gemini phrases the score when a key is set. With no key, a template uses the same numbers so the demo never goes blank.' },
  { tab: 'records', title: 'Hash only, on the anchor', body: 'The memo is a SHA-256 of the canonical record. Name, CNIC, phone, and income stay in the lender’s database.' },
  { tab: 'records', title: 'Anyone can check', body: 'A donor pastes a reference or a transaction signature and sees intact or tampered, with both hashes.' },
  { tab: 'fair', title: 'Protected attributes stay out', body: 'Gender, religion, ethnicity, and city are not model features. Gender is stored only so an admin can audit the book.' },
  { tab: 'fair', title: 'The officer still decides', body: 'The score is support. Approve, reject, and the note on the file are a person’s job.' },
];

export default function Landing() {
  const { user } = useAuth();
  const [tab, setTab] = useState('all');
  const [menu, setMenu] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const visible = CARDS.filter((card) => tab === 'all' || card.tab === tab);
  const desk = user ? '/desk' : '/login';

  return (
    <div className="min-h-screen bg-[#f7f6f3] text-ink">
      <header className="sticky top-3 z-30 px-3 md:top-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-full border border-[#e6e2da] bg-white/90 px-3 py-2 shadow-[0_10px_40px_-24px_rgba(26,46,36,0.5)] backdrop-blur md:px-4">
          <Link to="/" className="flex items-center gap-2 pl-2" onClick={() => setMenu(false)}>
            <Mark />
            <span className="text-sm font-extrabold tracking-tight">FINOVA</span>
            <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">Desk</span>
          </Link>
          <nav className="hidden items-center gap-1 text-sm font-semibold text-stone-500 md:flex">
            <a className="rounded-full px-3 py-2 hover:text-ink" href="#pillars">Pillars</a>
            <a className="rounded-full px-3 py-2 hover:text-ink" href="#story">Story</a>
            <Link className="rounded-full px-3 py-2 hover:text-ink" to="/verify">Verify</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Link className="btn-primary hidden md:inline-flex" to={desk}>{user ? 'Open the desk' : 'Sign in'}</Link>
            <button type="button" className="btn-ghost px-4 py-2 md:hidden" onClick={() => setMenu((open) => !open)}>{menu ? 'Close' : 'Menu'}</button>
          </div>
        </div>
        {menu && (
          <div className="mx-auto mt-2 max-w-5xl rounded-3xl border border-[#e6e2da] bg-white/95 p-3 shadow-xl backdrop-blur md:hidden">
            <p className="eyebrow px-3 py-2">Navigation</p>
            {[
              ['#pillars', 'Pillars', 'Explainable AI, records, fairness'],
              ['#story', 'Story', 'Why small lenders need this'],
              ['/verify', 'Verify', 'Check a hash without signing in'],
            ].map(([href, title, detail]) => (
              href.startsWith('#')
                ? <a key={href} href={href} onClick={() => setMenu(false)} className="block rounded-2xl px-3 py-3 hover:bg-[#f7f6f3]"><span className="block font-semibold">{title}</span><span className="text-sm text-stone-500">{detail}</span></a>
                : <Link key={href} to={href} onClick={() => setMenu(false)} className="block rounded-2xl px-3 py-3 hover:bg-[#f7f6f3]"><span className="block font-semibold">{title}</span><span className="text-sm text-stone-500">{detail}</span></Link>
            ))}
            <Link className="btn-primary mt-2 w-full" to={desk} onClick={() => setMenu(false)}>{user ? 'Open the desk' : 'Sign in'}</Link>
          </div>
        )}
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-24 pt-12 md:grid-cols-2 md:pt-16">
        <div>
          <p className="eyebrow">For MFIs, NGOs, and cooperatives</p>
          <h1 className="mt-4 text-5xl font-extrabold leading-[0.95] text-ink md:text-7xl">
            Trust infrastructure for small lenders.
            <span className="mt-2 block text-gold">Not another lending app.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-stone-500">
            A borrower sees why a file scored the way it did. A loan officer still makes the call. The decision is hashed, and a donor can check that hash without seeing the person.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link className="btn-gold px-6 py-3 text-base" to={desk}>{user ? 'Open the desk' : 'Sign in to the desk'}</Link>
            <Link className="btn-ghost px-6 py-3 text-base" to="/verify">Verify a record</Link>
          </div>
        </div>
        <div
          className="mx-auto w-full max-w-sm"
          onMouseMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const px = (event.clientX - box.left) / box.width - 0.5;
            const py = (event.clientY - box.top) / box.height - 0.5;
            setTilt({ x: py * -8, y: px * 10 });
          }}
          onMouseLeave={() => setTilt({ x: 0, y: 0 })}
        >
          <p className="mb-3 text-center font-mono text-[11px] uppercase tracking-[0.16em] text-stone-400">Move the pointer to tilt</p>
          <div className="[perspective:1200px]">
            <div
              className="rounded-[2rem] border border-ink/10 bg-ink p-3 shadow-[0_30px_60px_-30px_rgba(26,46,36,0.55)] transition-transform duration-200"
              style={{ transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale3d(1.02,1.02,1.02)` }}
            >
              <div className="rounded-[1.4rem] bg-[#f7f6f3] p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
                  <span>FINOVA file</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-950">Low risk</span>
                </div>
                <div className="mt-6 font-display text-6xl font-extrabold tracking-tight">885</div>
                <p className="text-sm text-stone-500">of 900 · recommendation Approve</p>
                <div className="mt-6 space-y-2 text-sm">
                  <Row label="Bills on time" value="Supports" />
                  <Row label="Past repayment" value="Supports" />
                  <Row label="Loan vs income" value="Neutral" />
                </div>
                <p className="mt-5 rounded-2xl bg-white px-3 py-3 text-xs leading-relaxed text-stone-600">A loan officer makes the final decision. This card is a sample, not a live file.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-[#e6e2da] bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 sm:grid-cols-3">
          <Stat to={900} prefix="" suffix="" label="Top of the score range" />
          <Stat to={0} prefix="" suffix="" label="Personal fields written on-chain" />
          <Stat to={1} prefix="" suffix=" officer" label="Person who can approve the loan" />
        </div>
      </section>

      <section id="pillars" className="mx-auto max-w-6xl px-5 py-20">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h2 className="text-3xl font-extrabold md:text-4xl">Three pillars, one desk</h2>
          <div className="flex flex-wrap gap-2">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-full px-4 py-2 text-xs font-semibold ${tab === item.id ? 'bg-ink text-white' : 'border border-[#e6e2da] bg-white text-stone-600'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {visible.map((card, index) => (
            <article key={card.title} className="card card-hover p-6">
              <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-full border border-gold/50 font-mono text-xs text-gold">{String(index + 1).padStart(2, '0')}</div>
              <h3 className="text-lg font-bold">{card.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-stone-500">{card.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="story" className="mx-auto grid max-w-6xl items-start gap-4 px-5 pb-20 md:grid-cols-5">
        <article className="card p-8 md:col-span-3">
          <p className="eyebrow">Why this exists</p>
          <h2 className="mt-4 text-3xl font-extrabold leading-snug tracking-tight md:text-4xl">Rejected, and nobody says why.</h2>
          <p className="mt-4 text-sm leading-relaxed text-stone-600">
            A tailor in Karachi or a shopkeeper in Faisalabad is often turned down with a shrug. The branch file, if it exists, is a spreadsheet any officer can edit after the meeting.
          </p>
          <blockquote className="mt-6 border-l-2 border-gold pl-4 text-sm leading-relaxed text-stone-700">
            What if the borrower could read the reason, in Urdu, and a donor could prove the decision was not rewritten later?
          </blockquote>
        </article>
        <article className="rounded-3xl bg-ink p-8 text-cream md:col-span-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-gold">The book today</p>
          <h3 className="mt-4 text-2xl font-extrabold tracking-tight">Spreadsheets do not remember who changed them.</h3>
          <div className="mt-6 space-y-3">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
              <div className="flex items-center justify-between"><span className="font-semibold">Editable cells</span><span className="text-gold">No anchor</span></div>
              <p className="mt-1 text-cream/70">A loan amount can move after the committee, and the sheet will not say so.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
              <div className="flex items-center justify-between"><span className="font-semibold">FINOVA hash</span><span className="text-emerald-300">Checkable</span></div>
              <p className="mt-1 text-cream/70">Change the live record and Verify turns red. The hash does not contain the person.</p>
            </div>
          </div>
        </article>
      </section>

      <section className="px-5 pb-20">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-6 rounded-3xl bg-white px-8 py-10 md:flex-row md:items-center">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight">Open the demo desk.</h2>
            <p className="mt-2 max-w-xl text-sm text-stone-500">Borrower, loan officer, and admin are already seeded. The three-minute path is on the sign-in screen and in the README.</p>
          </div>
          <Link className="btn-gold px-6 py-3" to={desk}>{user ? 'Open the desk' : 'Sign in'}</Link>
        </div>
      </section>

      <footer className="border-t border-[#e6e2da] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-stone-500 md:flex-row md:items-center md:justify-between">
          <span>FINOVA · synthetic demo book · a human officer decides</span>
          <Link className="font-semibold text-ink" to="/verify">Auditor / donor verify</Link>
        </div>
      </footer>
    </div>
  );
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#1b4332" />
      <path d="M9 23V9h7.2c3 0 4.8 1.7 4.8 4.2S19.2 17.4 16.2 17.4H13" fill="none" stroke="#f7f6f3" strokeWidth="1.8" />
      <path d="M15 17.2h8M19.5 13.6 23 17.2 19.5 20.8" fill="none" stroke="#a67c2d" strokeWidth="1.8" />
    </svg>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
      <span>{label}</span>
      <span className="text-stone-500">{value}</span>
    </div>
  );
}

function Stat({ to, label }) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 900);
      setValue(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return (
    <div>
      <div className="font-display text-4xl font-extrabold tracking-tight">{value}</div>
      <div className="mt-1 text-sm text-stone-500">{label}</div>
    </div>
  );
}
