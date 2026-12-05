import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Banner } from '../components/Visuals';

const DEMOS = [
  ['Borrower', 'borrower@finova.pk', 'Borrower@123', 'Ayesha Khan · tailoring, Karachi'],
  ['Loan officer', 'officer@finova.pk', 'Officer@123', 'Bilal Hussain · Lahore branch'],
  ['Admin', 'admin@finova.pk', 'Admin@123', 'Sana Qureshi · portfolio and audit'],
  ['Manager', 'manager@finova.pk', 'Manager@123', 'Farah Malik · checker'],
];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('borrower@finova.pk');
  const [password, setPassword] = useState('Borrower@123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/desk" replace />;

  async function submit(event, credentials) {
    event?.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(credentials?.email || email, credentials?.password || password);
      navigate('/desk');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <section className="bg-forest px-6 py-10 text-cream lg:px-12 lg:py-16">
        <div className="text-xs uppercase tracking-[0.22em] text-gold">Finova</div>
        <h1 className="mt-4 max-w-md font-display text-4xl leading-tight md:text-5xl">
          Credit files for work the banks do not underwrite.
        </h1>
        <p className="mt-5 max-w-md text-sm leading-relaxed text-cream/80">
          A loan officer sees a score from cash-flow and alternative data, a plain-language explanation in English or Urdu, and a hash of the decision that can be checked later.
        </p>
        <ul className="mt-8 space-y-3 text-sm text-cream/85">
          <li>Score from 300 to 900, with the factors that moved it.</li>
          <li>Gemini writes the explanation when a key is set. A template covers the demo without one.</li>
          <li>Each submit, decision, disbursement, and repayment is anchored. Solana devnet when a key is funded, local hash otherwise.</li>
        </ul>
      </section>
      <section className="flex items-center px-6 py-10 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <h2 className="font-display text-3xl">Sign in</h2>
          <p className="mt-1 text-sm text-stone-600">Branch staff and borrowers use the same desk.</p>
          <form className="mt-6 space-y-4" onSubmit={submit}>
            {error && <Banner tone="error">{error}</Banner>}
            <label className="block">
              <span className="label">Email</span>
              <input className="field" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <input className="field" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
            </label>
            <button className="btn-primary w-full" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <div className="mt-6">
            <div className="text-xs uppercase tracking-wider text-stone-500">Demo accounts</div>
            <div className="mt-2 space-y-2">
              {DEMOS.map(([label, demoEmail, demoPassword, detail]) => (
                <button
                  key={demoEmail}
                  type="button"
                  className="flex min-h-14 w-full flex-col items-start gap-1 rounded-2xl border border-[#e6e2da] bg-white px-4 py-3 text-left hover:border-gold sm:flex-row sm:items-center sm:justify-between"
                  onClick={(event) => {
                    setEmail(demoEmail);
                    setPassword(demoPassword);
                    submit(event, { email: demoEmail, password: demoPassword });
                  }}
                  disabled={busy}
                >
                  <span>
                    <span className="block text-base font-semibold">Enter as {label.toLowerCase()}</span>
                    <span className="block text-sm text-stone-500">{detail}</span>
                  </span>
                  <span className="break-all text-xs text-stone-500">{demoEmail}</span>
                </button>
              ))}
            </div>
          </div>
          <p className="mt-6 text-sm text-stone-600">
            New borrower? <Link className="font-medium text-forest underline" to="/register">Open an account</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
