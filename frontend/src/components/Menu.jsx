import * as DropdownMenu from '@radix-ui/react-dropdown-menu';

export function Menu({ trigger, items = [], align = 'end' }) {
  const regularItems = items.filter((item) => !item.destructive);
  const destructiveItems = items.filter((item) => item.destructive);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={4}
          className="z-30 min-w-[180px] bg-surface border border-line rounded-[var(--radius-card)] p-1 shadow-[var(--shadow-overlay)]"
        >
          {regularItems.map((item) => {
            const Icon = item.icon;
            return (
              <DropdownMenu.Item
                key={item.label}
                disabled={item.disabled}
                onSelect={item.onSelect}
                className="flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] axora-label text-ink cursor-pointer outline-none data-[highlighted]:bg-subtle data-[disabled]:text-muted data-[disabled]:cursor-not-allowed"
              >
                {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden="true" />}
                <span>{item.label}</span>
              </DropdownMenu.Item>
            );
          })}

          {regularItems.length > 0 && destructiveItems.length > 0 && (
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
          )}

          {destructiveItems.map((item) => {
            const Icon = item.icon;
            return (
              <DropdownMenu.Item
                key={item.label}
                disabled={item.disabled}
                onSelect={item.onSelect}
                className="flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] axora-label text-danger cursor-pointer outline-none data-[highlighted]:bg-danger-bg data-[disabled]:text-muted data-[disabled]:cursor-not-allowed"
              >
                {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden="true" />}
                <span>{item.label}</span>
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
