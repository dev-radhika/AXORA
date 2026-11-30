import { Link } from 'react-router-dom';
import { Card } from '../../components/Card.jsx';

export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-page text-ink flex flex-col justify-between px-4 py-8">
      <div className="w-full max-w-[400px] mx-auto flex flex-col gap-6 my-auto">
        <div className="flex flex-col items-start gap-2">
          <Link to="/" className="axora-wordmark text-[20px] leading-6 no-underline">
            AXORA
          </Link>
        </div>

        <Card className="p-6 flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="axora-h1 text-ink m-0">{title}</h1>
            {subtitle && <p className="axora-body text-muted m-0">{subtitle}</p>}
          </div>

          {children}
        </Card>

        {footer && <div className="axora-small text-muted text-center">{footer}</div>}
      </div>

      <footer className="w-full max-w-[400px] mx-auto pt-8 flex flex-wrap items-center justify-center gap-4 axora-small text-muted">
        <Link to="/terms" className="text-muted hover:text-ink">
          Terms
        </Link>
        <Link to="/privacy" className="text-muted hover:text-ink">
          Privacy
        </Link>
        <Link to="/contact" className="text-muted hover:text-ink">
          Contact
        </Link>
      </footer>
    </div>
  );
}
