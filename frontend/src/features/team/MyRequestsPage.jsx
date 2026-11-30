import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { TabBar, TabPanel } from '../../components/ProjectTabs.jsx';
import { RequestRow } from '../../components/RequestRow.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { useToast } from '../../components/toastContext.js';
import { apiClient } from '../../lib/apiClient.js';

/**
 * Current user's requests and invitations screen (/me/requests) per design.md §11.10.
 */
export function MyRequestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'invites' ? 'invite' : 'request';
  const [tab, setTab] = useState(initialTab);
  const { showToast } = useToast();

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
        const res = await apiClient.get(`/me/requests?type=${tab}&limit=50`);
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

  function handleTabChange(nextTab) {
    setTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'invite') nextParams.set('tab', 'invites');
    else nextParams.delete('tab');
    setSearchParams(nextParams, { replace: true });
  }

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

  const listContent = loading ? (
    <LoadingState count={3} />
  ) : error ? (
    <ErrorState
      message={error.message || "We couldn't load your requests."}
      requestId={error.requestId}
      onRetry={reload}
    />
  ) : items.length === 0 ? (
    tab === 'request' ? (
      <EmptyState
        heading="No join requests"
        description="Explore open projects and send a join request to collaborate."
        action={
          <Link to="/projects" className="no-underline">
            <Button variant="secondary">Explore projects</Button>
          </Link>
        }
      />
    ) : (
      <EmptyState
        heading="No invitations"
        description="Project owners can invite you when your profile is complete and discoverable."
        action={
          <Link to="/profile/edit" className="no-underline">
            <Button variant="secondary">Review profile</Button>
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
          mode={tab === 'request' ? 'user-outgoing' : 'user-incoming'}
          busy={busyId === item.id}
          onAccept={(id) => handleAction(id, 'accept', 'Invitation accepted')}
          onDecline={(id) => handleAction(id, 'decline', 'Invitation declined')}
          onWithdraw={(id) => handleAction(id, 'withdraw', 'Request withdrawn')}
        />
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="axora-h1 text-ink m-0">Requests and invitations</h1>

      <TabBar
        value={tab}
        onValueChange={handleTabChange}
        items={[
          { value: 'request', label: 'My requests' },
          { value: 'invite', label: 'Invitations to me' },
        ]}
      >
        <TabPanel value="request" className="pt-4">
          {tab === 'request' && listContent}
        </TabPanel>
        <TabPanel value="invite" className="pt-4">
          {tab === 'invite' && listContent}
        </TabPanel>
      </TabBar>
    </div>
  );
}
