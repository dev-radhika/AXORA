import { Link } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';
import { useOptionalAuth } from '../auth/authContext.js';

const MATCH_FACTORS = [
  {
    label: 'Required skills',
    weight: '45%',
    detail: 'Proportion of project required skills matched against the normalised skill catalogue.',
  },
  {
    label: 'Profile text similarity',
    weight: '20%',
    detail: 'TF-IDF cosine similarity between project description and candidate profile text.',
  },
  {
    label: 'Interest in this domain',
    weight: '15%',
    detail: 'Whether the project domain is included in the candidate interests.',
  },
  {
    label: 'Experience fit',
    weight: '10%',
    detail: 'Distance between preferred project experience and candidate experience level.',
  },
  {
    label: 'Weekly availability',
    weight: '10%',
    detail: 'Ratio of candidate weekly hours to project weekly hours, capped at 1.',
  },
];

export function LandingPage() {
  const auth = useOptionalAuth();
  const isAuthenticated = Boolean(auth?.isAuthenticated);

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-surface focus:text-ink focus:px-3 focus:py-2 focus:rounded-[var(--radius-control)] focus:border focus:border-ink"
      >
        Skip to content
      </a>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[880px] px-4 md:px-6 h-16 flex items-center justify-between gap-6">
          <Link
            to="/"
            className="axora-wordmark text-[18px] leading-6 no-underline whitespace-nowrap shrink-0"
          >
            AXORA
          </Link>

          <nav aria-label="Public navigation" className="hidden sm:flex items-center gap-6">
            <a
              href="#how-it-works"
              className="axora-label text-muted hover:text-ink no-underline hover:underline whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#how-matching-works"
              className="axora-label text-muted hover:text-ink no-underline hover:underline whitespace-nowrap shrink-0"
            >
              How matching works
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <Link to="/dashboard" className="no-underline">
                <Button variant="primary">Open workspace</Button>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="axora-label text-ink no-underline hover:underline px-2 py-2 whitespace-nowrap"
                >
                  Log in
                </Link>
                <Link to="/register" className="no-underline">
                  <Button variant="primary">Create account</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        <section className="mx-auto max-w-[880px] px-4 md:px-6 py-12 md:py-16">
          <div className="max-w-[65ch] flex flex-col gap-4 items-start">
            <h1 className="axora-display text-ink m-0">
              Find teammates for your next project.
            </h1>
            <p className="axora-body text-muted m-0">
              Create a profile, see who fits your project and why, then plan tasks and chat in one
              place.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              {isAuthenticated ? (
                <Link to="/dashboard" className="no-underline">
                  <Button variant="primary">Open workspace</Button>
                </Link>
              ) : (
                <>
                  <Link to="/register" className="no-underline">
                    <Button variant="primary">Create account</Button>
                  </Link>
                  <Link to="/login" className="no-underline">
                    <Button variant="secondary">Log in</Button>
                  </Link>
                </>
              )}
              <a href="#how-matching-works" className="axora-label text-ink underline">
                How matching works
              </a>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-[880px] px-4 md:px-6 py-12 flex flex-col gap-6">
            <h2 className="axora-h2 text-ink m-0">How it works</h2>
            <ol className="grid grid-cols-1 md:grid-cols-3 gap-6 list-none p-0 m-0">
              <li className="flex flex-col gap-1.5">
                <span className="axora-small text-muted tabular-nums">1</span>
                <h3 className="axora-h3 text-ink m-0">Build a profile</h3>
                <p className="axora-body text-muted m-0">
                  Add normalised skills, domain interests, experience level, and weekly hours.
                </p>
              </li>
              <li className="flex flex-col gap-1.5">
                <span className="axora-small text-muted tabular-nums">2</span>
                <h3 className="axora-h3 text-ink m-0">Post or find a project</h3>
                <p className="axora-body text-muted m-0">
                  Review ranked teammate recommendations with a full factor breakdown, or request to
                  join open teams.
                </p>
              </li>
              <li className="flex flex-col gap-1.5">
                <span className="axora-small text-muted tabular-nums">3</span>
                <h3 className="axora-h3 text-ink m-0">Work together</h3>
                <p className="axora-body text-muted m-0">
                  Track tasks on a shared board, coordinate in project chat, and leave peer reviews
                  after completion.
                </p>
              </li>
            </ol>
          </div>
        </section>

        <section id="how-matching-works" className="border-t border-line">
          <div className="mx-auto max-w-[880px] px-4 md:px-6 py-12 flex flex-col gap-6">
            <div className="max-w-[70ch] flex flex-col gap-2">
              <h2 className="axora-h2 text-ink m-0">How matching works</h2>
              <p className="axora-body text-muted m-0">
                Each recommendation shows a match score out of 100 along with its five factors. Name,
                email, and reputation are excluded from ranking. The score orders candidates by
                profile fit; it does not predict project success.
              </p>
            </div>

            <Card className="p-0 overflow-hidden">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-sidebar">
                    <th className="py-2.5 px-4 axora-label text-ink">Factor</th>
                    <th className="py-2.5 px-4 axora-label text-ink">Weight</th>
                    <th className="py-2.5 px-4 axora-label text-ink">Definition</th>
                  </tr>
                </thead>
                <tbody>
                  {MATCH_FACTORS.map((row) => (
                    <tr key={row.label} className="border-b border-line last:border-b-0">
                      <td className="py-3 px-4 axora-label text-ink whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-3 px-4 axora-body text-ink tabular-nums whitespace-nowrap">
                        {row.weight}
                      </td>
                      <td className="py-3 px-4 axora-body text-muted">{row.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-[880px] px-4 md:px-6 py-6 flex flex-wrap items-center justify-between gap-4 axora-small text-muted">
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
