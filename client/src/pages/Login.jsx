import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Banner } from '../components/Visuals';
import Icon, { Logo } from '../components/Icons';

const DEMOS = [
  ['Borrower', 'borrower@finova.pk', 'Borrower@123', 'Ayesha Khan · tailoring, Karachi', 'store'],
  ['Loan officer', 'officer@finova.pk', 'Officer@123', 'Bilal Hussain · maker, Lahore branch', 'file'],
  ['Manager', 'manager@finova.pk', 'Manager@123', 'Farah Malik · checker', 'checkCircle'],
  ['Admin', 'admin@finova.pk', 'Admin@123', 'Sana Qureshi · fairness, security, audit', 'shield'],
];

export function AuthAside() {
  return (
    <section className="dot-grid-dark relative hidden overflow-hidden bg-ink px-12 py-12 text-white lg:flex lg:flex-col">
      <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sun/20 blur-3xl" />
      <Link to="/"><Logo dark badge="Desk" /></Link>
      <div className="my-auto max-w-md py-12">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-sun">● Trust infrastructure for small lenders</p>
        <h1 className="mt-5 font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight">
          Credit files for work the banks do not underwrite.
        </h1>
        <p className="mt-5 leading-relaxed text-white/65">
          A score from cash flow and alternative data, reasons in English and Urdu, and a hash of every decision that anyone can check later.
        </p>
        <ul className="mt-8 space-y-3 text-sm">
          {[
            ['sparkle', 'Score 300–900 with the factors that moved it'],
            ['users', 'Officer proposes, manager approves'],
            ['hash', 'Every decision anchored on Solana devnet'],
          ].map(([icon, text]) => (
            <li key={text} className="flex items-center gap-3 text-white/85">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.08] text-sun"><Icon name={icon} className="h-4 w-4" /></span>
              {text}
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-white/40">Synthetic demo data. Scores support a decision, they do not make one.</p>
    </section>
  );
}

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  if (user) return <Navigate to="/desk" replace />;

  async function submit(event, credentials) {
    event?.preventDefault();
    const nextEmail = credentials?.email || email;
    const nextPassword = credentials?.password || password;
    if (!nextEmail.trim() || !nextPassword) {
      setError('Enter your email and password, or pick a demo account below.');
      return;
    }
    setBusy(credentials?.email || 'form');
    setError('');
    try {
      await login(nextEmail.trim(), nextPassword);
      navigate('/desk');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1fr_1.05fr]">
      <AuthAside />
      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:py-12">
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="lg:hidden"><Logo badge="Desk" /></Link>
          <Link to="/verify" className="btn-quiet btn-sm"><Icon name="shieldCheck" className="h-4 w-4" />Verify a record</Link>
        </div>
        <div className="mx-auto my-auto w-full max-w-md animate-rise py-10">
          <h2 className="font-display text-3xl font-bold tracking-tight">Welcome back</h2>
          <p className="mt-2 text-sm text-ink-muted">Branch staff and borrowers use the same desk.</p>

          <form className="mt-8 space-y-4" onSubmit={submit} noValidate>
            {error && <Banner tone="error">{error}</Banner>}
            <label className="block">
              <span className="label">Email</span>
              <input className="field" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <div className="relative">
                <input className="field pr-12" type={show ? 'text' : 'password'} placeholder="••••••••" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
                <button type="button" onClick={() => setShow((value) => !value)} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-faint hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
                  <Icon name="eye" className="h-[18px] w-[18px]" />
                </button>
              </div>
            </label>
            <button className="btn-primary btn-lg w-full" type="submit" disabled={Boolean(busy)}>
              {busy === 'form' ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="my-8 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.16em] text-ink-faint">
            <span className="h-px flex-1 bg-line" />One-click demo<span className="h-px flex-1 bg-line" />
          </div>

          <div className="grid gap-2.5">
            {DEMOS.map(([label, demoEmail, demoPassword, detail, icon]) => (
              <button
                key={demoEmail}
                type="button"
                className="group flex w-full items-center gap-3.5 rounded-xl border border-line bg-white p-3 text-left shadow-card transition hover:-translate-y-0.5 hover:border-ink/25 hover:shadow-lift disabled:opacity-50"
                onClick={(event) => submit(event, { email: demoEmail, password: demoPassword })}
                disabled={Boolean(busy)}
              >
                <span className="icon-chip transition group-hover:bg-ink group-hover:text-sun"><Icon name={icon} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">Enter as {label.toLowerCase()}</span>
                  <span className="block truncate text-xs text-ink-muted">{detail}</span>
                </span>
                {busy === demoEmail
                  ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink/15 border-t-ink" />
                  : <Icon name="arrowRight" className="h-4 w-4 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-ink" />}
              </button>
            ))}
          </div>

          <p className="mt-8 text-center text-sm text-ink-muted">
            New borrower? <Link className="link" to="/register">Open an account</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
