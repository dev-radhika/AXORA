import * as Tabs from '@radix-ui/react-tabs';
import { NavLink } from 'react-router-dom';

export function ProjectTabs({ tabs = [] }) {
  return (
    <nav
      aria-label="Project sections"
      className="border-b border-line overflow-x-auto"
    >
      <div className="flex items-center gap-6 min-w-max">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              [
                'no-underline py-3 border-b-2 whitespace-nowrap shrink-0 transition-colors duration-[120ms] ease-out axora-label',
                isActive
                  ? 'border-ink text-ink font-semibold'
                  : 'border-transparent text-muted hover:text-ink',
              ].join(' ')
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function TabBar({ value, onValueChange, items = [], children }) {
  return (
    <Tabs.Root value={value} onValueChange={onValueChange}>
      <Tabs.List className="flex items-center gap-6 border-b border-line overflow-x-auto">
        {items.map((item) => (
          <Tabs.Trigger
            key={item.value}
            value={item.value}
            className="py-3 border-b-2 border-transparent text-muted hover:text-ink data-[state=active]:border-ink data-[state=active]:text-ink data-[state=active]:font-semibold axora-label whitespace-nowrap shrink-0 cursor-pointer bg-transparent"
          >
            {item.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {children}
    </Tabs.Root>
  );
}

export const TabPanel = Tabs.Content;
