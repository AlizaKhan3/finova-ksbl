import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { roleLabel } from '../lib/format';

const LINKS = [
  { to: '/desk', label: 'Desk', end: true, roles: ['borrower', 'loan_officer', 'manager', 'admin'] },
  { to: '/apply', label: 'New application', roles: ['borrower'] },
  { to: '/what-if', label: 'What-if', roles: ['borrower', 'loan_officer', 'manager', 'admin'] },
  { to: '/applications', label: 'Applications', roles: ['borrower', 'loan_officer', 'manager', 'admin'] },
  { to: '/loans', label: 'Loans', roles: ['borrower', 'loan_officer', 'manager', 'admin'] },
  { to: '/approvals', label: 'Approvals', roles: ['loan_officer', 'manager', 'admin'] },
  { to: '/portfolio', label: 'Portfolio', roles: ['loan_officer', 'manager', 'admin'] },
  { to: '/fairness', label: 'Fairness', roles: ['admin'] },
  { to: '/admin/security', label: 'Security', roles: ['admin'] },
  { to: '/audit', label: 'Audit trail', roles: ['loan_officer', 'manager', 'admin'] },
];

const BORROWER_TABS = [
  ['/desk', 'Desk'],
  ['/apply', 'Apply'],
  ['/what-if', 'What-if'],
  ['/applications', 'Files'],
  ['/loans', 'Loans'],
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const links = LINKS.filter((link) => link.roles.includes(user?.role));

  function signOut() {
    logout();
    navigate('/');
  }
  const borrower = user?.role === 'borrower';

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className={`${open ? 'fixed inset-0 z-30 block overflow-y-auto' : 'hidden'} border-b border-white/10 bg-forest text-cream md:static md:z-auto md:block md:min-h-screen md:overflow-visible`}>
        <div className="flex items-center justify-between px-5 py-5">
          <div>
            <div className="text-xs uppercase tracking-[0.22em] text-gold">Finova desk</div>
            <div className="font-display text-2xl leading-none">FINOVA</div>
          </div>
          <button type="button" className="min-h-12 min-w-12 rounded-full px-4 text-sm font-semibold text-cream md:hidden" onClick={() => setOpen(false)}>Close</button>
        </div>
        <nav className="space-y-1 px-3 pb-6">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => `flex min-h-12 items-center rounded-lg px-3 text-sm ${isActive ? 'bg-white/15 text-white' : 'text-cream/75 hover:bg-white/10 hover:text-white'}`}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden px-5 pb-6 text-xs leading-relaxed text-cream/60 md:block">
          Scores support a decision, they do not make one. The chain stores a hash, not the person.
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-3 border-b border-sand bg-paper/80 px-4 py-3 md:px-8">
          {!borrower && <button type="button" className="btn-ghost px-3 py-1.5 md:hidden" onClick={() => setOpen((value) => !value)}>Menu</button>}
          {borrower && <span className="text-sm font-extrabold tracking-tight md:hidden">FINOVA</span>}
          <div className="min-w-0 text-sm">
            <div className="truncate font-medium">{user?.name}</div>
            <div className="truncate text-stone-500">{roleLabel(user?.role)}{user?.city ? ` · ${user.city}` : ''}</div>
          </div>
          <button type="button" className="btn-ghost" onClick={signOut}>Sign out</button>
        </header>
        <main className={`px-4 py-6 md:px-8 md:py-8 ${borrower ? 'pb-28 md:pb-8' : ''}`}>
          <Outlet />
        </main>
        {borrower && (
          <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-[#e6e2da] bg-white/95 px-1 pt-1 shadow-[0_-12px_40px_-24px_rgba(26,46,36,0.45)] backdrop-blur md:hidden" style={{ paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))' }}>
            {BORROWER_TABS.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/desk'}
                className={({ isActive }) => `flex min-h-12 items-center justify-center rounded-2xl px-1 text-center text-xs font-semibold ${isActive ? 'bg-ink text-white' : 'text-stone-500'}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
