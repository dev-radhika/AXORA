import { Compass, FolderKanban, Inbox, LayoutDashboard } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const MOBILE_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Explore', icon: Compass },
  { to: '/me/projects', label: 'Projects', icon: FolderKanban },
  { to: '/me/requests', label: 'Requests', icon: Inbox },
];

export function BottomNav({ hidden = false }) {
  if (hidden) return null;

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-10 bg-surface border-t border-line h-14 grid grid-cols-4"
    >
      {MOBILE_NAV.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              [
                'no-underline flex flex-col items-center justify-center gap-0.5 text-[11px] leading-4 min-h-[44px]',
                isActive ? 'text-ink font-semibold bg-selected' : 'text-muted',
              ].join(' ')
            }
          >
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
