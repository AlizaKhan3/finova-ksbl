import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Banner } from '../components/Visuals';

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
    setBusy(true);
    setError('');
    try {
      await register(form);
      navigate('/apply');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <Link to="/login" className="text-sm text-forest underline">Back to sign in</Link>
      <h1 className="mt-4 font-display text-4xl">Open a borrower account</h1>
      <p className="mt-2 text-sm text-stone-600">Loan officers and admins are created by the branch. This form always creates a borrower.</p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        {error && <Banner tone="error">{error}</Banner>}
        {[
          ['name', 'Full name', 'text'],
          ['email', 'Email', 'email'],
          ['password', 'Password', 'password'],
          ['phone', 'Phone', 'tel'],
          ['city', 'City', 'text'],
        ].map(([key, label, type]) => (
          <label key={key} className="block">
            <span className="label">{label}</span>
            <input className="field" type={type} value={form[key]} onChange={(event) => set(key, event.target.value)} required />
          </label>
        ))}
        <button className="btn-primary w-full" disabled={busy} type="submit">{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </div>
  );
}
