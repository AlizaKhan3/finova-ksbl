import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Icon, { Logo } from '../components/Icons';

const TABS = [
  { id: 'all', label: 'All features' },
  { id: 'score', label: 'Explainable score' },
  { id: 'control', label: 'Controls' },
  { id: 'trust', label: 'Trust & fairness' },
];

const FEATURES = [
  { tab: 'score', icon: 'sparkle', title: 'Score from alternative data', body: 'A 300–900 score built from JazzCash and Easypaisa activity, utility bills and cash flow. No salary slip or bank history needed.' },
  { tab: 'score', icon: 'globe', title: 'Reasons in English and Urdu', body: 'Every factor that moved the score, phrased plainly for the officer and the borrower. The LLM phrases, it never judges.' },
  { tab: 'score', icon: 'sliders', title: 'A path to approval', body: 'Up to four concrete moves, each rescored by the model. “Pay three more bills on time: 612 → 701.”' },
  { tab: 'control', icon: 'receipt', title: 'Repayment capacity', body: 'DSCR, debt-to-income and an income cross-check against wallet and utility signals. Low capacity routes to review.' },
  { tab: 'control', icon: 'users', title: 'Maker–checker approvals', body: 'The officer proposes, a manager approves. No one can approve their own file. A human always decides.' },
  { tab: 'control', icon: 'id', title: 'Documents with fraud checks', body: 'CNIC, bills and registrations checked by magic bytes, hash reuse, name match and a simulated company registry.' },
  { tab: 'trust', icon: 'hash', title: 'Tamper-proof audit trail', body: 'A SHA-256 of every decision is anchored on Solana. Change the record and public verification turns red.' },
  { tab: 'trust', icon: 'scale', title: 'Fairness by design', body: 'Gender, religion and city are never model inputs. A paired check proves identical finances get identical scores.' },
  { tab: 'trust', icon: 'chart', title: 'Portfolio and early warnings', body: 'Schedules, repayments, overdue alerts and a live book view, so a branch sees risk before it becomes default.' },
];

const PROBLEMS = [
  ['Cash-only earners', 'No bank account, salary slip or credit history to show.'],
  ['Manual, opaque decisions', 'Rejected with a shrug, and open to bias.'],
  ['Editable paper records', 'A spreadsheet does not remember who changed it.'],
];

const STEPS = [
  ['01', 'Borrower applies', 'Cash flow, wallet and bill history, plus CNIC and a utility bill.'],
  ['02', 'Model scores and explains', '300–900 with factors, Urdu reasons and a path to approval.'],
  ['03', 'Officer proposes', 'Reviews documents, flags and DSCR, then submits for approval.'],
  ['04', 'Manager approves', 'A different person checks. The decision hash goes on-chain.'],
];

export default function Landing() {
  const { user } = useAuth();
  const [tab, setTab] = useState('all');
  const [menu, setMenu] = useState(false);
  const visible = FEATURES.filter((card) => tab === 'all' || card.tab === tab);
  const desk = user ? '/desk' : '/login';
  const deskLabel = user ? 'Open the desk' : 'Sign in';

  return (
    <div className="min-h-screen overflow-x-hidden text-ink">
      {/* Floating nav */}
      <header className="sticky top-3 z-40 px-3 md:top-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-2xl border border-line bg-white/85 py-2 pl-4 pr-2 shadow-card backdrop-blur-md">
          <Link to="/" onClick={() => setMenu(false)}><Logo badge="Desk" /></Link>
          <nav className="hidden items-center gap-1 text-sm font-medium text-ink-muted md:flex">
            <a className="rounded-lg px-3 py-2 transition hover:bg-ink/5 hover:text-ink" href="#problem">Problem</a>
            <a className="rounded-lg px-3 py-2 transition hover:bg-ink/5 hover:text-ink" href="#features">Features</a>
            <a className="rounded-lg px-3 py-2 transition hover:bg-ink/5 hover:text-ink" href="#how">How it works</a>
            <Link className="rounded-lg px-3 py-2 transition hover:bg-ink/5 hover:text-ink" to="/verify">Verify</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Link className="btn-primary btn-sm hidden md:inline-flex" to={desk}>{deskLabel}<Icon name="arrowRight" className="h-4 w-4" /></Link>
            <button type="button" className="btn-ghost btn-sm px-2.5 md:hidden" aria-label={menu ? 'Close menu' : 'Menu'} onClick={() => setMenu((open) => !open)}>
              <Icon name={menu ? 'close' : 'menu'} />
            </button>
          </div>
        </div>
        {menu && (
          <div className="mx-auto mt-2 max-w-5xl animate-rise rounded-2xl border border-line bg-white p-2 shadow-lift md:hidden">
            {[['#problem', 'Problem'], ['#features', 'Features'], ['#how', 'How it works']].map(([href, label]) => (
              <a key={href} href={href} onClick={() => setMenu(false)} className="block rounded-xl px-4 py-3 font-medium hover:bg-canvas">{label}</a>
            ))}
            <Link to="/verify" onClick={() => setMenu(false)} className="block rounded-xl px-4 py-3 font-medium hover:bg-canvas">Verify a record</Link>
            <Link className="btn-primary mt-1 w-full" to={desk} onClick={() => setMenu(false)}>{deskLabel}</Link>
          </div>
        )}
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 md:grid-cols-[1.15fr_1fr] md:pt-20">
        <div className="animate-rise">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted shadow-card">
            <span className="h-1.5 w-1.5 rounded-full bg-sun" />For MFIs, NGOs and cooperatives
          </span>
          <h1 className="mt-6 text-balance font-display text-[2.75rem] font-bold leading-[1.02] tracking-[-0.035em] md:text-[4.25rem]">
            Fair credit for the cash economy.
            <span className="grad-sun mt-1 block">Explained. Checked. Proven.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-muted">
            FINOVA turns <strong className="font-semibold text-ink">wallet activity, utility bills and cash flow</strong> into an explainable score,
            routes every decision through <strong className="font-semibold text-ink">maker–checker</strong>, and anchors a hash of it on
            <strong className="font-semibold text-ink"> Solana</strong> so anyone can verify it was never rewritten.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link className="btn-gold btn-lg" to={desk}>{user ? 'Open the desk' : 'Sign in to the desk'}<Icon name="arrowRight" className="h-4 w-4" /></Link>
            <Link className="btn-ghost btn-lg" to="/verify"><Icon name="shieldCheck" className="h-[18px] w-[18px]" />Verify a record</Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-ink-muted">
            {['A human always decides', 'No protected attributes', 'Hash-only on-chain'].map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5"><Icon name="check" className="h-4 w-4 text-good" />{item}</span>
            ))}
          </div>
        </div>
        <HeroCard />
      </section>

      {/* Proof strip */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-8 md:grid-cols-4">
          <Stat to={900} label="Top of the score range" />
          <Stat to={14} label="Model features, zero protected" />
          <Stat to={0} label="Personal fields on-chain" />
          <Stat to={2} label="People per approved loan" />
        </div>
      </section>

      {/* Problem */}
      <section id="problem" className="mx-auto max-w-6xl scroll-mt-28 px-5 py-20">
        <div className="grid items-start gap-6 md:grid-cols-5">
          <article className="card p-8 md:col-span-3 md:p-10">
            <p className="eyebrow">$ the problem</p>
            <h2 className="mt-4 text-balance font-display text-3xl font-bold leading-tight tracking-tight md:text-[2.5rem]">
              Good borrowers get rejected, and nobody says why.
            </h2>
            <p className="mt-5 max-w-xl leading-relaxed text-ink-muted">
              Millions of Pakistani small businesses are cash-only. Small lenders cannot assess them fairly or quickly, so a tailor in Karachi
              or a shopkeeper in Faisalabad is turned away and pushed to a costly moneylender.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {PROBLEMS.map(([title, body]) => (
                <div key={title} className="tile">
                  <div className="text-sm font-semibold">{title}</div>
                  <div className="mt-1 text-xs leading-relaxed text-ink-muted">{body}</div>
                </div>
              ))}
            </div>
          </article>
          <article className="card-dark dot-grid-dark relative overflow-hidden p-8 md:col-span-2 md:p-10">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-sun">● The FINOVA answer</p>
            <h3 className="mt-4 font-display text-2xl font-bold tracking-tight">Trust infrastructure, not another lending app.</h3>
            <div className="mt-6 space-y-3">
              <Compare title="Spreadsheet book" tag="Editable" tagClass="text-sun" body="An amount can move after the committee and the sheet will not say so." />
              <Compare title="FINOVA hash" tag="Verifiable" tagClass="text-emerald-300" body="Change the live record and Verify turns red. The hash never contains the person." />
            </div>
          </article>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-28 border-t border-line bg-white/60">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="eyebrow">MVP scope</p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight md:text-[2.5rem]">Engineered for honest lending</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`rounded-full px-4 py-2 text-[13px] font-semibold transition ${tab === item.id ? 'bg-ink text-white shadow-btn' : 'border border-line bg-white text-ink-muted hover:border-line-strong hover:text-ink'}`}
                >
                  {item.label}{item.id === 'all' ? ` (${FEATURES.length})` : ''}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((card) => (
              <article key={card.title} className="card card-hover animate-rise p-6">
                <span className="icon-chip"><Icon name={card.icon} /></span>
                <h3 className="mt-5 text-lg font-semibold">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{card.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-28 px-5 py-20">
        <p className="eyebrow">How it works</p>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight md:text-[2.5rem]">From application to anchored decision</h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-4">
          {STEPS.map(([num, title, body]) => (
            <li key={num} className="card relative p-6">
              <span className="font-mono text-xs font-medium text-gold">{num} /</span>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* CTA */}
      <section className="px-5 pb-20">
        <div className="card-dark dot-grid-dark mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-8 py-12 md:flex-row md:items-center md:px-12">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight">Open the demo desk.</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/65">Borrower, loan officer, manager and admin are seeded. Sign in with one click and follow a loan end to end.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link className="btn-gold btn-lg" to={desk}>{deskLabel}<Icon name="arrowRight" className="h-4 w-4" /></Link>
            <Link className="btn btn-lg border border-white/15 text-white hover:bg-white/10" to="/verify">Verify a record</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-ink-muted md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3"><Logo /><span className="hidden text-ink-faint sm:inline">·</span><span>Synthetic demo book. A human officer decides.</span></div>
          <Link className="link" to="/verify">Auditor / donor verify</Link>
        </div>
      </footer>
    </div>
  );
}

function HeroCard() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  return (
    <div
      className="relative mx-auto w-full max-w-[380px] animate-rise [animation-delay:120ms]"
      onMouseMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        setTilt({ x: ((event.clientY - box.top) / box.height - 0.5) * -6, y: ((event.clientX - box.left) / box.width - 0.5) * 8 });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <div className="absolute -inset-10 -z-10 rounded-full bg-sun/25 blur-3xl" />
      <div
        className="rounded-[2.25rem] bg-ink p-2.5 shadow-lift transition-transform duration-200"
        style={{ transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}
      >
        <div className="overflow-hidden rounded-[1.8rem] bg-canvas">
          <div className="bg-sun px-5 pb-16 pt-5">
            <div className="flex items-center justify-between text-xs font-semibold text-ink">
              <span>Sample file · Tailoring</span>
              <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] text-sun">Demo</span>
            </div>
            <div className="mt-1 text-sm text-ink/70">Ayesha Khan, Karachi</div>
          </div>
          <div className="-mt-12 px-4 pb-5">
            <div className="rounded-2xl bg-ink p-5 text-white shadow-lift">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">Credit score</div>
                  <div className="mt-1 font-display text-5xl font-bold tracking-tight">742</div>
                </div>
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">Low risk</span>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full w-[74%] rounded-full bg-gradient-to-r from-sun-deep to-sun" /></div>
              <div className="mt-2 flex justify-between font-mono text-[10px] text-white/40"><span>300</span><span>900</span></div>
            </div>
            <div className="mt-3 space-y-2">
              <Row icon="bolt" label="Bills paid on time" value="Supports" good />
              <Row icon="wallet" label="Wallet activity" value="Supports" good />
              <Row icon="receipt" label="DSCR 1.62" value="Comfortable" good />
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-xs text-ink-muted">
              <Icon name="shieldCheck" className="h-4 w-4 text-good" />
              Anchored on Solana · <span className="font-semibold text-good">Intact</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ icon, label, value, good }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-line bg-white px-3 py-2.5 text-sm">
      <span className="flex items-center gap-2.5"><span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sun-soft text-sun-ink"><Icon name={icon} className="h-4 w-4" /></span>{label}</span>
      <span className={`text-xs font-semibold ${good ? 'text-good' : 'text-ink-muted'}`}>{value}</span>
    </div>
  );
}

function Compare({ title, tag, tagClass, body }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm">
      <div className="flex items-center justify-between"><span className="font-semibold">{title}</span><span className={`font-mono text-[11px] uppercase tracking-wider ${tagClass}`}>{tag}</span></div>
      <p className="mt-1.5 leading-relaxed text-white/60">{body}</p>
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
      <div className="font-display text-4xl font-bold tracking-tight tabular-nums">{value}</div>
      <div className="mt-1 text-[13px] text-ink-muted">{label}</div>
    </div>
  );
}
