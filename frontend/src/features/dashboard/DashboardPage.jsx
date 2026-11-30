import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { ProfileChecklist } from '../../components/ProfileChecklist.jsx';
import { ProjectCard } from '../../components/ProjectCard.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { apiClient } from '../../lib/apiClient.js';
import { useAuth } from '../auth/authContext.js';

/**
 * Dashboard (/dashboard) per design.md §11.5 & user_flow.md §6.
 * No statistic tiles or charts in v1.
 */
export function DashboardPage() {
  const { user } = useAuth();

  const [recommended, setRecommended] = useState([]);
  const [recEngine, setRecEngine] = useState('nlp');
  const [myProjects, setMyProjects] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const isVerified = Boolean(user?.emailVerified);
  const isComplete = Boolean(user?.isComplete);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      if (!isVerified) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const calls = [
          apiClient.get('/me/projects?limit=5'),
          apiClient.get('/me/requests?limit=5'),
          isComplete ? apiClient.get('/projects/recommended?limit=5') : Promise.resolve(null),
        ];
        const [projRes, reqRes, recRes] = await Promise.all(calls);
        if (!active) return;

        const activeOnly = (projRes?.data || []).filter(
          (p) => p.status === 'open' || p.status === 'in_progress'
        );
        setMyProjects(activeOnly);
        setPendingRequests(reqRes?.data || []);
        if (recRes) {
          setRecommended(recRes.data || []);
          setRecEngine(recRes.meta?.engine || 'nlp');
        } else {
          setRecommended([]);
        }
      } catch (err) {
        if (!active) return;
        setError(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, [isVerified, isComplete, reloadTick]);

  const recommendedSection = (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="axora-h2 text-ink m-0">Recommended projects</h2>
        <Link to="/projects" className="axora-small text-ink underline">
          Explore all
        </Link>
      </div>

      {!isVerified ? (
        <EmptyState
          heading="Verify your email to see recommendations"
          description="Once verified and your profile is complete, matching projects will appear here."
        />
      ) : !isComplete ? (
        <EmptyState
          heading="Complete your profile"
          description="Add your skills, interests, experience, and weekly hours to receive project recommendations."
          action={
            <Link to="/profile/edit" className="no-underline">
              <Button variant="secondary" size="sm">
                Complete profile
              </Button>
            </Link>
          }
        />
      ) : loading ? (
        <LoadingState count={2} />
      ) : recommended.length === 0 ? (
        <EmptyState
          heading="No matches yet"
          description="Explore all open projects to find teams looking for your skills."
          action={
            <Link to="/projects" className="no-underline">
              <Button variant="secondary" size="sm">
                Explore all projects
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {recEngine === 'basic' && (
            <Banner variant="info">
              Text matching is unavailable right now. These results use basic ranking.
            </Banner>
          )}
          {recommended.map((project) => (
            <ProjectCard key={project.id} project={project} showMatchScore />
          ))}
        </div>
      )}
    </section>
  );

  const myProjectsSection = (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="axora-h2 text-ink m-0">My active projects</h2>
        <Link to="/me/projects" className="axora-small text-ink underline">
          View all
        </Link>
      </div>

      {loading && isVerified ? (
        <LoadingState count={2} />
      ) : myProjects.length === 0 ? (
        <EmptyState
          heading="No active projects"
          description="Create a project or join an existing team to start collaborating."
          action={
            isVerified ? (
              <Link to="/projects/new" className="no-underline">
                <Button variant="secondary" size="sm">
                  Create your first project
                </Button>
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {myProjects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </section>
  );

  const pendingRequestsSection = (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="axora-h2 text-ink m-0">Pending requests and invites</h2>
        <Link to="/me/requests" className="axora-small text-ink underline">
          View all
        </Link>
      </div>

      {loading && isVerified ? (
        <LoadingState count={1} />
      ) : pendingRequests.length === 0 ? (
        <EmptyState
          heading="Nothing waiting"
          description="Pending join requests and invitations will appear here."
        />
      ) : (
        <Card className="flex flex-col gap-3">
          {pendingRequests.map((item, idx) => (
            <div key={item.id} className="flex flex-col gap-1">
              {idx > 0 && <div className="h-px bg-line my-1" />}
              <div className="flex items-center justify-between gap-2">
                <Link
                  to={`/projects/${item.projectId}`}
                  className="axora-label text-ink underline truncate"
                >
                  {item.project?.title || 'Project'}
                </Link>
                <StatusBadge status={item.joinStatus} />
              </div>
              <span className="axora-small text-muted">
                {item.joinStatus === 'invited' ? 'Invitation to you' : 'Your join request'}
              </span>
            </div>
          ))}
        </Card>
      )}
    </section>
  );

  const assignedTasksSection = (
    <section className="flex flex-col gap-3">
      <h2 className="axora-h2 text-ink m-0">My assigned tasks</h2>
      <EmptyState
        heading="No tasks assigned"
        description="Tasks assigned to you in active projects will appear here."
      />
    </section>
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="axora-h1 text-ink m-0">Dashboard</h1>
        {isVerified && (
          <Link to="/projects/new" className="no-underline">
            <Button variant="primary">New project</Button>
          </Link>
        )}
      </div>

      {user && !user.isComplete && (
        <ProfileChecklist missingFields={user.missingFields || []} />
      )}

      {error && (
        <ErrorState
          message={error.message || "We couldn't load your dashboard."}
          requestId={error.requestId}
          onRetry={() => setReloadTick((t) => t + 1)}
        />
      )}

      {/* Desktop: 2/3 main (recommended, my projects) + 1/3 side (requests, tasks).
          Mobile order (design.md §11.5): checklist, requests, tasks, my projects, recommended */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="order-2 lg:order-1 lg:col-span-2 flex flex-col gap-8">
          <div className="hidden lg:flex flex-col gap-8">
            {recommendedSection}
            {myProjectsSection}
          </div>
          <div className="flex lg:hidden flex-col gap-8">
            {myProjectsSection}
            {recommendedSection}
          </div>
        </div>

        <div className="order-1 lg:order-2 flex flex-col gap-8">
          {pendingRequestsSection}
          {assignedTasksSection}
        </div>
      </div>
    </div>
  );
}
