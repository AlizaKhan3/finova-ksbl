import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { roleLabel } from '../lib/format';

const LINKS = [
  { to: '/', label: 'Desk', end: true, roles: ['borrower', 'loan_officer', 'admin'] },
  { to: '/apply', label: 'New application', roles: ['borrower'] },
  { to: '/applications', label: 'Applications', roles: ['borrower', 'loan_officer', 'admin'] },
  { to: '/loans', label: 'Loans', roles: ['borrower', 'loan_officer', 'admin'] },
  { to: '/portfolio', label: 'Portfolio', roles: ['loan_officer', 'admin'] },
  { to: '/audit', label: 'Audit trail', roles: ['loan_officer', 'admin'] },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const links = LINKS.filter((link) => link.roles.includes(user?.role));

  function signOut() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className={`${open ? 'block' : 'hidden'} border-b border-white/10 bg-forest text-cream md:block md:min-h-screen`}>
        <div className="flex items-center justify-between px-5 py-5">
          <div>
            <div className="text-xs uppercase tracking-[0.22em] text-gold">Finova desk</div>
            <div className="font-display text-2xl leading-none">FINOVA</div>
          </div>
          <button type="button" className="text-sm text-cream/80 md:hidden" onClick={() => setOpen(false)}>Close</button>
        </div>
        <nav className="space-y-1 px-3 pb-6">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-white/15 text-white' : 'text-cream/75 hover:bg-white/10 hover:text-white'}`}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden px-5 pb-6 text-xs leading-relaxed text-cream/60 md:block">
          Synthetic demo book. Scores support a decision; they do not make one.
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-3 border-b border-sand bg-paper/80 px-4 py-3 md:px-8">
          <button type="button" className="btn-ghost px-3 py-1.5 md:hidden" onClick={() => setOpen((value) => !value)}>Menu</button>
          <div className="min-w-0 text-sm">
            <div className="truncate font-medium">{user?.name}</div>
            <div className="truncate text-stone-500">{roleLabel(user?.role)}{user?.city ? ` · ${user.city}` : ''}</div>
          </div>
          <button type="button" className="btn-ghost" onClick={signOut}>Sign out</button>
        </header>
        <main className="px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
