import { Link } from 'react-router-dom';
import { Button } from '../components/Button.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

export function SectionEmptyPage({ title, heading, description }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="axora-h1 text-ink m-0">{title}</h1>
      <EmptyState
        heading={heading}
        description={description}
        action={
          <Link to="/dashboard" className="no-underline">
            <Button variant="secondary">Back to Dashboard</Button>
          </Link>
        }
      />
    </div>
  );
}
