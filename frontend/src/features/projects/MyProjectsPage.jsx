import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { ProjectCard } from '../../components/ProjectCard.jsx';
import { TabBar, TabPanel } from '../../components/ProjectTabs.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { apiClient } from '../../lib/apiClient.js';

/**
 * My projects (/me/projects) per design.md §11.14.
 */
export function MyProjectsPage() {
  const [tab, setTab] = useState('owned');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.get(`/me/projects?relation=${tab}&limit=50`);
        if (!active) return;
        setItems(res.data || []);
      } catch (err) {
        if (!active) return;
        setError(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [tab, reloadTick]);

  const content = loading ? (
    <LoadingState count={3} />
  ) : error ? (
    <ErrorState
      message={error.message || "We couldn't load your projects."}
      requestId={error.requestId}
      onRetry={() => setReloadTick((t) => t + 1)}
    />
  ) : items.length === 0 ? (
    tab === 'owned' ? (
      <EmptyState
        heading="No owned projects yet"
        description="Create a project to start finding teammates who fit your skills and schedule."
        action={
          <Link to="/projects/new" className="no-underline">
            <Button variant="primary">Create your first project</Button>
          </Link>
        }
      />
    ) : (
      <EmptyState
        heading="No joined projects yet"
        description="Explore open projects and send a join request to start collaborating."
        action={
          <Link to="/projects" className="no-underline">
            <Button variant="secondary">Explore projects</Button>
          </Link>
        }
      />
    )
  ) : (
    <div className="flex flex-col gap-3">
      {items.map((project) => (
        <ProjectCard key={project.id} project={project} />
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="axora-h1 text-ink m-0">My projects</h1>
        <Link to="/projects/new" className="no-underline">
          <Button variant="primary">New project</Button>
        </Link>
      </div>

      <TabBar
        value={tab}
        onValueChange={setTab}
        items={[
          { value: 'owned', label: 'Owned' },
          { value: 'member', label: 'Joined' },
        ]}
      >
        <TabPanel value="owned" className="pt-4">
          {tab === 'owned' && content}
        </TabPanel>
        <TabPanel value="member" className="pt-4">
          {tab === 'member' && content}
        </TabPanel>
      </TabBar>
    </div>
  );
}
