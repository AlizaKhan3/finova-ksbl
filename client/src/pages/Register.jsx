import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Banner } from '../components/Visuals';
import Icon, { Logo } from '../components/Icons';
import { AuthAside } from './Login';

const FIELDS = [
  ['name', 'Full name', 'text', 'Ayesha Khan', 'name'],
  ['email', 'Email', 'email', 'you@example.com', 'email'],
  ['password', 'Password', 'password', 'At least 8 characters', 'new-password'],
  ['phone', 'Phone', 'tel', '0300-1234567', 'tel'],
  ['city', 'City', 'text', 'Karachi', 'address-level2'],
];

function validate(form) {
  if (form.name.trim().length < 2) return 'Full name must be at least 2 characters.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Enter a valid email address.';
  if (form.password.length < 8) return 'Password must be at least 8 characters.';
  const digits = form.phone.replace(/\D/g, '');
  if (digits.length < 7 || form.phone.trim().length > 20) return 'Enter a phone number with at least 7 digits.';
  if (form.city.trim().length < 2) return 'Enter your city.';
  return '';
}

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', city: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/desk" replace />;

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    const problem = validate(form);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    try {
      await register({ ...form, name: form.name.trim(), email: form.email.trim(), city: form.city.trim() });
      navigate('/apply');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1fr_1.05fr]">
      <AuthAside />
      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:py-12">
        <div className="flex items-center justify-between">
          <Link to="/" className="lg:hidden"><Logo badge="Desk" /></Link>
          <Link to="/login" className="btn-quiet btn-sm"><Icon name="arrowLeft" className="h-4 w-4" />Back to sign in</Link>
        </div>
        <div className="mx-auto my-auto w-full max-w-md animate-rise py-10">
          <h1 className="font-display text-3xl font-bold tracking-tight">Open a borrower account</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">Takes a minute. Next you’ll fill in your business figures and upload your CNIC and a utility bill. Staff accounts are created by the branch.</p>
          <form className="mt-8 grid gap-4" onSubmit={submit} noValidate>
            {error && <Banner tone="error">{error}</Banner>}
            {FIELDS.map(([key, label, type, placeholder, autoComplete]) => (
              <label key={key} className="block">
                <span className="label">{label}</span>
                <input className="field" type={type} placeholder={placeholder} autoComplete={autoComplete} value={form[key]} onChange={(event) => set(key, event.target.value)} required />
              </label>
            ))}
            <button className="btn-primary btn-lg mt-2 w-full" disabled={busy} type="submit">{busy ? 'Creating account…' : 'Create account'}</button>
            <p className="text-center text-xs text-ink-faint">Your city and phone are never used by the scoring model.</p>
          </form>
        </div>
      </section>
    </div>
  );
}
