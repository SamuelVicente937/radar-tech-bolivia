import { NavLink, Outlet, ScrollRestoration } from 'react-router';
import { cn } from '../../lib/cn';
import { THEME, useTheme } from '../../lib/theme';

const IS_DEMO = import.meta.env.VITE_DEMO_MODE === 'true';

const NAV_ITEMS = [
  { to: '/', label: 'Panorama', end: true },
  { to: '/jobs', label: 'Ofertas', end: false },
  { to: '/match', label: 'Match de CV', end: false },
];

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === THEME.DARK;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark}
      className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-night-raised"
    >
      {isDark ? 'Modo claro' : 'Modo oscuro'}
    </button>
  );
}

function DemoBanner() {
  return (
    <p className="bg-aguayo-saffron px-4 py-2 text-center text-sm font-medium text-ink">
      Datos de demostración: las ofertas de esta instancia no son reales.
    </p>
  );
}

export function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      {IS_DEMO && <DemoBanner />}
      <header>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4">
          <NavLink to="/" className="font-wide text-lg font-extrabold tracking-tight">
            Radar Tech Bolivia
          </NavLink>
          <nav aria-label="Principal" className="flex gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-ink dark:text-slate-300 dark:hover:text-white',
                    isActive && 'bg-ink text-white hover:text-white dark:bg-white dark:text-ink',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
        <div className="aguayo-band" />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <footer className="mx-auto w-full max-w-6xl px-4 py-6 text-xs text-slate-500 dark:text-slate-400">
        Fuente: ofertas públicas de Get on Board abiertas a Bolivia, procesadas con IA local.
      </footer>
      <ScrollRestoration />
    </div>
  );
}
