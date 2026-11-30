import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { ProjectTabs, TabBar, TabPanel } from '../../components/ProjectTabs.jsx';
import { RequestRow } from '../../components/RequestRow.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { useToast } from '../../components/toastContext.js';
import { apiClient } from '../../lib/apiClient.js';
import { buildProjectTabs } from '../projects/projectTabsHelper.js';

/**
 * Owner project requests & invitations screen (/projects/:projectId/requests) per design.md §11.10.
 */
export function ProjectRequestsPage() {
  const { projectId } = useParams();
  const { showToast } = useToast();

  const [tab, setTab] = useState('requested');
  const [project, setProject] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [projRes, reqRes] = await Promise.all([
          apiClient.get(`/projects/${projectId}`),
          apiClient.get(`/projects/${projectId}/requests?status=${tab}&limit=50`),
        ]);
        if (!active) return;
        setProject(projRes.data);
        setItems(reqRes.data || []);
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
  }, [projectId, tab, reloadTick]);

  const reload = () => setReloadTick((t) => t + 1);

  async function handleAction(membershipId, actionPath, successMsg) {
    setBusyId(membershipId);
    try {
      await apiClient.post(`/memberships/${membershipId}/${actionPath}`);
      showToast({ message: successMsg, variant: 'success' });
      reload();
    } catch (err) {
      showToast({
        message: err.code === 'PROJECT_FULL' ? 'Team is full.' : err.message || 'Action failed.',
        variant: 'error',
      });
      reload();
    } finally {
      setBusyId(null);
    }
  }

  const relation = project?.viewer?.relation || 'none';
  const tabs = project ? buildProjectTabs(project.id, relation, project.status) : [];

  const listContent = loading ? (
    <LoadingState count={3} />
  ) : error ? (
    <ErrorState
      message={error.message || "We couldn't load requests."}
      requestId={error.requestId}
      onRetry={error.status === 403 || error.status === 404 ? undefined : reload}
    />
  ) : items.length === 0 ? (
    tab === 'requested' ? (
      <EmptyState
        heading="No requests received"
        description="Incoming join requests from users will appear here."
        action={
          <Link to={`/projects/${projectId}/matches`} className="no-underline">
            <Button variant="secondary">Find teammates</Button>
          </Link>
        }
      />
    ) : (
      <EmptyState
        heading="No pending invitations"
        description="Invite candidates from the Matches tab to build your team."
        action={
          <Link to={`/projects/${projectId}/matches`} className="no-underline">
            <Button variant="secondary">Open Matches</Button>
          </Link>
        }
      />
    )
  ) : (
    <div className="flex flex-col gap-3">
      {items.map((item) => (
        <RequestRow
          key={item.id}
          item={item}
          mode={tab === 'requested' ? 'owner-incoming' : 'owner-outgoing'}
          busy={busyId === item.id}
          onAccept={(id) => handleAction(id, 'accept', 'Member added to the team')}
          onReject={(id) => handleAction(id, 'reject', 'Request rejected')}
          onWithdraw={(id) => handleAction(id, 'withdraw', 'Invitation withdrawn')}
        />
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {project ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="axora-h1 text-ink m-0 break-words">{project.title}</h1>
            <StatusBadge status={project.status} />
          </div>
          <ProjectTabs tabs={tabs} />
        </div>
      ) : (
        <h1 className="axora-h1 text-ink m-0">Project requests</h1>
      )}

      <TabBar
        value={tab}
        onValueChange={setTab}
        items={[
          { value: 'requested', label: 'Requests received' },
          { value: 'invited', label: 'Invitations sent' },
        ]}
      >
        <TabPanel value="requested" className="pt-4">
          {tab === 'requested' && listContent}
        </TabPanel>
        <TabPanel value="invited" className="pt-4">
          {tab === 'invited' && listContent}
        </TabPanel>
      </TabBar>
    </div>
  );
}
