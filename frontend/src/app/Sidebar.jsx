import {
  Bell,
  Compass,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  User as UserIcon,
  UserPen,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar.jsx';
import { Menu } from '../components/Menu.jsx';

const PRIMARY_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Explore', icon: Compass },
  { to: '/me/projects', label: 'My Projects', icon: FolderKanban },
  { to: '/me/requests', label: 'Requests', icon: Inbox },
  { to: '/notifications', label: 'Notifications', icon: Bell },
];

export function Sidebar({
  unreadCount = 0,
  isAdmin = false,
  user = null,
  onLogout,
  onNavigate,
}) {
  const navigate = useNavigate();
  const formattedUnread = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <div className="flex flex-col h-full bg-sidebar border-r border-line w-[208px] shrink-0">
      <div className="px-4 h-14 flex items-center border-b border-line">
        <NavLink
          to={user ? '/dashboard' : '/'}
          onClick={onNavigate}
          className="axora-wordmark text-[18px] leading-6 no-underline whitespace-nowrap shrink-0"
        >
          AXORA
        </NavLink>
      </div>

      <nav aria-label="Main navigation" className="flex-1 p-2 flex flex-col gap-1 overflow-y-auto">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const isNotifications = item.to === '/notifications';
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                [
                  'no-underline flex items-center justify-between gap-2 px-3 h-10 rounded-[var(--radius-control)] axora-label transition-colors duration-[120ms] ease-out whitespace-nowrap',
                  isActive
                    ? 'bg-selected text-ink font-semibold'
                    : 'text-ink hover:bg-subtle font-normal',
                ].join(' ')
              }
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {isNotifications && unreadCount > 0 && (
                <span
                  aria-label={`${formattedUnread} unread notifications`}
                  className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-action text-on-action text-[12px] font-medium tabular-nums"
                >
                  {formattedUnread}
                </span>
              )}
            </NavLink>
          );
        })}

        {isAdmin && (
          <div className="mt-4 pt-4 border-t border-line flex flex-col gap-1">
            <span className="px-3 axora-small text-muted">Admin</span>
            <NavLink
              to="/admin/reports"
              onClick={onNavigate}
              className={({ isActive }) =>
                [
                  'no-underline flex items-center gap-2.5 px-3 h-10 rounded-[var(--radius-control)] axora-label transition-colors duration-[120ms] ease-out',
                  isActive
                    ? 'bg-selected text-ink font-semibold'
                    : 'text-ink hover:bg-subtle font-normal',
                ].join(' ')
              }
            >
              <Shield size={20} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              <span>Moderation</span>
            </NavLink>
          </div>
        )}
      </nav>

      <div className="p-2 border-t border-line">
        {user ? (
          <Menu
            align="start"
            trigger={
              <button
                type="button"
                aria-label="Account menu"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-control)] text-ink hover:bg-subtle cursor-pointer bg-transparent border-0 text-left"
              >
                <Avatar name={user.name} size={24} />
                <span className="axora-label truncate">{user.name}</span>
              </button>
            }
            items={[
              {
                label: 'View profile',
                icon: UserIcon,
                onSelect: () => {
                  onNavigate?.();
                  navigate(`/users/${user.id}`);
                },
              },
              {
                label: 'Edit profile',
                icon: UserPen,
                onSelect: () => {
                  onNavigate?.();
                  navigate('/profile/edit');
                },
              },
              {
                label: 'Settings',
                icon: Settings,
                onSelect: () => {
                  onNavigate?.();
                  navigate('/settings');
                },
              },
              {
                label: 'Log out',
                icon: LogOut,
                destructive: true,
                onSelect: async () => {
                  onNavigate?.();
                  await onLogout?.();
                  navigate('/login', { replace: true });
                },
              },
            ]}
          />
        ) : (
          <NavLink
            to="/login"
            onClick={onNavigate}
            className="no-underline flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] axora-small text-muted hover:bg-subtle hover:text-ink"
          >
            <span>Log in</span>
          </NavLink>
        )}
      </div>
    </div>
  );
}
