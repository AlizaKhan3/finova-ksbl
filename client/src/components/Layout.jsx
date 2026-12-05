import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { roleLabel } from '../lib/format';
import Icon, { Logo } from './Icons';

const ALL = ['borrower', 'loan_officer', 'manager', 'admin'];
const STAFF = ['loan_officer', 'manager', 'admin'];

const GROUPS = [
  {
    title: 'Workspace',
    links: [
      { to: '/desk', label: 'Desk', icon: 'desk', end: true, roles: ALL },
      { to: '/apply', label: 'New application', icon: 'plus', roles: ['borrower'] },
      { to: '/applications', label: 'Applications', icon: 'file', roles: ALL },
      { to: '/approvals', label: 'Approvals', icon: 'checkCircle', roles: STAFF },
      { to: '/loans', label: 'Loans', icon: 'wallet', roles: ALL },
      { to: '/what-if', label: 'What-if', icon: 'sliders', roles: ALL },
    ],
  },
  {
    title: 'Oversight',
    links: [
      { to: '/portfolio', label: 'Portfolio', icon: 'chart', roles: STAFF },
      { to: '/audit', label: 'Audit trail', icon: 'hash', roles: STAFF },
      { to: '/fairness', label: 'Fairness', icon: 'scale', roles: ['admin'] },
      { to: '/admin/security', label: 'Security', icon: 'shield', roles: ['admin'] },
    ],
  },
];

const BORROWER_TABS = [
  ['/desk', 'Desk', 'desk'],
  ['/apply', 'Apply', 'plus'],
  ['/what-if', 'What-if', 'sliders'],
  ['/applications', 'Files', 'file'],
  ['/loans', 'Loans', 'wallet'],
];

function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'F';
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const borrower = user?.role === 'borrower';

  useEffect(() => { setOpen(false); }, [location.pathname]);

  function signOut() {
    logout();
    navigate('/');
  }

  const groups = GROUPS
    .map((group) => ({ ...group, links: group.links.filter((link) => link.roles.includes(user?.role)) }))
    .filter((group) => group.links.length);

  const nav = (
    <nav className="space-y-6 px-3">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-2 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-ink-faint">{group.title}</p>
          <div className="space-y-0.5">
            {group.links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) => `group relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${isActive ? 'bg-ink text-white shadow-btn' : 'text-ink-muted hover:bg-ink/[0.04] hover:text-ink'}`}
              >
                {({ isActive }) => (
                  <>
                    <Icon name={link.icon} className={`h-[18px] w-[18px] ${isActive ? 'text-sun' : 'text-ink-faint group-hover:text-ink'}`} />
                    {link.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  const account = (
    <div className="mx-3 rounded-2xl border border-line bg-canvas p-3">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink font-display text-xs font-bold text-sun">{initials(user?.name)}</span>
        <div className="min-w-0 text-sm">
          <div className="truncate font-semibold">{user?.name}</div>
          <div className="truncate text-xs text-ink-faint">{roleLabel(user?.role)}{user?.city ? ` · ${user.city}` : ''}</div>
        </div>
      </div>
      <button type="button" className="btn-ghost btn-sm mt-3 w-full" onClick={signOut}>
        <Icon name="logout" className="h-4 w-4" />
        Sign out
      </button>
    </div>
  );

  return (
    <div className="min-h-screen md:grid md:grid-cols-[260px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-white/80 py-5 backdrop-blur md:flex">
        <div className="px-6 pb-7"><Logo badge="Desk" /></div>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        <p className="mx-6 mb-4 mt-6 text-[11px] leading-relaxed text-ink-faint">
          Scores support a decision, they do not make one. The chain stores a hash, not the person.
        </p>
        {account}
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink/40 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[85%] max-w-xs animate-rise flex-col bg-white py-5 shadow-lift">
            <div className="flex items-center justify-between px-5 pb-6">
              <Logo badge="Desk" />
              <button type="button" className="btn-quiet btn-sm px-2" onClick={() => setOpen(false)} aria-label="Close menu"><Icon name="close" /></button>
            </div>
            <div className="flex-1 overflow-y-auto">{nav}</div>
            {account}
          </div>
        </div>
      )}

      <div className="min-w-0">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-white/85 px-4 py-3 backdrop-blur md:hidden">
          {!borrower
            ? <button type="button" className="btn-ghost btn-sm px-2.5" onClick={() => setOpen(true)} aria-label="Menu"><Icon name="menu" className="h-5 w-5" /></button>
            : <Logo />}
          {!borrower && <Logo />}
          <button type="button" className="btn-ghost btn-sm" onClick={signOut}>Sign out</button>
        </header>

        <main className={`mx-auto w-full max-w-6xl animate-rise px-4 py-6 md:px-10 md:py-10 ${borrower ? 'pb-32 md:pb-10' : ''}`} key={location.pathname}>
          <Outlet />
        </main>

        {borrower && (
          <nav
            className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 gap-1 rounded-2xl bg-ink p-1.5 shadow-lift md:hidden"
            style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
          >
            {BORROWER_TABS.map(([to, label, icon]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/desk'}
                className={({ isActive }) => `flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition ${isActive ? 'bg-sun text-ink' : 'text-white/60 hover:text-white'}`}
              >
                <Icon name={icon} className="h-[18px] w-[18px]" />
                {label}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
