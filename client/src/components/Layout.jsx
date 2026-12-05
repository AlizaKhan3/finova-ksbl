import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { roleLabel } from '../lib/format';

const LINKS = [
  { to: '/desk', label: 'Desk', end: true, roles: ['borrower', 'loan_officer', 'admin'] },
  { to: '/apply', label: 'New application', roles: ['borrower'] },
  { to: '/what-if', label: 'What-if', roles: ['borrower', 'loan_officer', 'admin'] },
  { to: '/applications', label: 'Applications', roles: ['borrower', 'loan_officer', 'admin'] },
  { to: '/loans', label: 'Loans', roles: ['borrower', 'loan_officer', 'admin'] },
  { to: '/portfolio', label: 'Portfolio', roles: ['loan_officer', 'admin'] },
  { to: '/fairness', label: 'Fairness', roles: ['admin'] },
  { to: '/audit', label: 'Audit trail', roles: ['loan_officer', 'admin'] },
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
          A loan officer makes the final decision. The chain stores a hash, not the person.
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
        <main className={`px-4 py-6 md:px-8 md:py-8 ${borrower ? 'pb-24 md:pb-8' : ''}`}>
          <Outlet />
        </main>
        {borrower && (
          <nav className="fixed inset-x-3 bottom-3 z-20 grid grid-cols-5 rounded-full border border-[#e6e2da] bg-white/95 p-1 shadow-[0_12px_40px_-20px_rgba(26,46,36,0.6)] backdrop-blur md:hidden">
            {BORROWER_TABS.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/desk'}
                className={({ isActive }) => `rounded-full px-1 py-2 text-center text-[11px] font-semibold ${isActive ? 'bg-ink text-white' : 'text-stone-500'}`}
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
