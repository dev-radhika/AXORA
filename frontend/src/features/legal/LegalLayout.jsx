import { Link } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';

export function LegalLayout({ title, version, lastUpdated, toc = [], children }) {
  return (
    <div className="min-h-screen bg-page text-ink flex flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[760px] px-4 md:px-6 h-14 flex items-center justify-between gap-4">
          <Link to="/" className="axora-wordmark text-[18px] leading-6 no-underline">
            AXORA
          </Link>
          <nav aria-label="Legal navigation" className="flex items-center gap-4 axora-small">
            <Link to="/terms" className="text-muted hover:text-ink">
              Terms
            </Link>
            <Link to="/privacy" className="text-muted hover:text-ink">
              Privacy
            </Link>
            <Link to="/contact" className="text-muted hover:text-ink">
              Contact
            </Link>
            <Link to="/login" className="text-ink font-medium">
              Log in
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[760px] px-4 md:px-6 py-8 flex flex-col gap-6">
        <Banner variant="warning" heading="DRAFT — pending qualified legal review">
          This document is a working draft prepared for development and closed testing. It must be
          reviewed and approved by a qualified legal advisor before public launch.
        </Banner>

        <header className="flex flex-col gap-1 border-b border-line pb-4">
          <h1 className="axora-h1 text-ink m-0">{title}</h1>
          <p className="axora-small text-muted m-0">
            {version ? `Version ${version} · ` : ''}Last updated: {lastUpdated}
          </p>
        </header>

        {toc.length > 0 && (
          <nav
            aria-label="Table of contents"
            className="bg-surface border border-line rounded-[var(--radius-card)] p-4 flex flex-col gap-2"
          >
            <span className="axora-label text-ink">Contents</span>
            <ol className="m-0 pl-5 flex flex-col gap-1 axora-small text-muted">
              {toc.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`} className="text-ink underline">
                    {item.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        <article className="flex flex-col gap-6 max-w-[68ch] axora-body text-ink">
          {children}
        </article>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-[760px] px-4 md:px-6 py-5 flex flex-wrap items-center justify-between gap-4 axora-small text-muted">
          <span>AXORA · For users aged 18 and over</span>
          <div className="flex items-center gap-4">
            <Link to="/terms" className="text-muted hover:text-ink">
              Terms
            </Link>
            <Link to="/privacy" className="text-muted hover:text-ink">
              Privacy
            </Link>
            <Link to="/contact" className="text-muted hover:text-ink">
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
