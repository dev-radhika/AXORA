import { Link } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-page text-ink flex items-center justify-center p-4">
      <Card className="max-w-[440px] w-full p-6 flex flex-col gap-3 items-start">
        <span className="axora-wordmark text-[16px]">AXORA</span>
        <h1 className="axora-h1 text-ink m-0">Page not found</h1>
        <p className="axora-body text-muted m-0">
          This page is not available or the address may be wrong.
        </p>
        <div className="flex items-center gap-3 pt-2">
          <Link to="/dashboard" className="no-underline">
            <Button variant="primary">Go to Dashboard</Button>
          </Link>
          <Link to="/" className="axora-label text-ink underline">
            Home
          </Link>
        </div>
      </Card>
    </div>
  );
}
