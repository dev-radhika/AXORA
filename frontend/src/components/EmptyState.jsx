import { Card } from './Card.jsx';

export function EmptyState({ heading, description, action, className = '' }) {
  return (
    <Card className={`py-8 px-6 ${className}`}>
      <div className="max-w-[60ch] flex flex-col gap-2 items-start">
        <h2 className="axora-h2 text-ink m-0">{heading}</h2>
        <p className="axora-body text-muted m-0">{description}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </Card>
  );
}
