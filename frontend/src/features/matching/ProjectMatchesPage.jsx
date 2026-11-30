import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Textarea } from '../../components/Field.jsx';
import { MatchCard } from '../../components/MatchCard.jsx';
import { ProjectTabs } from '../../components/ProjectTabs.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { useToast } from '../../components/toastContext.js';
import { apiClient } from '../../lib/apiClient.js';
import { buildProjectTabs } from '../projects/projectTabsHelper.js';

/**
 * Owner-only candidate recommendations screen (/projects/:projectId/matches) per design.md §11.9.
 */
export function ProjectMatchesPage() {
  const { projectId } = useParams();
  const { showToast } = useToast();

  const [project, setProject] = useState(null);
  const [matches, setMatches] = useState([]);
  const [meta, setMeta] = useState({ engine: 'nlp', scoringVersion: 'v1', poolSize: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [inviteTarget, setInviteTarget] = useState(null);
  const [inviteNote, setInviteNote] = useState('');
  const [actionBusyId, setActionBusyId] = useState(null);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const projRes = await apiClient.get(`/projects/${projectId}`);
        if (!active) return;
        setProject(projRes.data);

        const recRes = await apiClient.get(`/projects/${projectId}/recommendations?limit=20`);
        if (!active) return;
        setMatches(recRes.data || []);
        setMeta(recRes.meta || { engine: 'nlp', scoringVersion: 'v1', poolSize: 0 });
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
  }, [projectId, reloadTick]);

  const reload = () => setReloadTick((t) => t + 1);

  async function handleInviteSubmit(event) {
    event.preventDefault();
    if (!inviteTarget?.user?.id) return;
    setActionBusyId(inviteTarget.user.id);
    try {
      await apiClient.post(`/projects/${projectId}/invitations`, {
        userId: inviteTarget.user.id,
        ...(inviteNote.trim() ? { message: inviteNote.trim() } : {}),
      });
      setInviteTarget(null);
      setInviteNote('');
      showToast({ message: 'Invitation sent', variant: 'success' });
      reload();
    } catch (err) {
      showToast({ message: err.message || 'Could not send invitation.', variant: 'error' });
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleMembershipAction(membershipId, actionPath, successMsg) {
    if (!membershipId) return;
    setActionBusyId(membershipId);
    try {
      await apiClient.post(`/memberships/${membershipId}/${actionPath}`);
      showToast({ message: successMsg, variant: 'success' });
      reload();
    } catch (err) {
      showToast({ message: err.message || 'Action failed.', variant: 'error' });
      reload();
    } finally {
      setActionBusyId(null);
    }
  }

  if (loading) return <LoadingState count={3} />;

  const relation = project?.viewer?.relation || 'none';
  const tabs = project ? buildProjectTabs(project.id, relation, project.status) : [];

  return (
    <div className="flex flex-col gap-6">
      {project && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="axora-h1 text-ink m-0 break-words">{project.title}</h1>
            <StatusBadge status={project.status} />
          </div>
          <ProjectTabs tabs={tabs} />
        </div>
      )}

      {!project && <h1 className="axora-h1 text-ink m-0">Teammate matches</h1>}

      {error ? (
        error.code === 'PROJECT_CLOSED' ? (
          <EmptyState
            heading="Matches are unavailable right now"
            description="Recommendations are shown only while the project is open, recruiting, and has open seats."
            action={
              <Link to={`/projects/${projectId}`} className="no-underline">
                <Button variant="secondary">Back to overview</Button>
              </Link>
            }
          />
        ) : (
          <ErrorState
            message={error.message || "We couldn't load matches."}
            requestId={error.requestId}
            onRetry={error.status === 403 || error.status === 404 ? undefined : reload}
          />
        )
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="axora-small text-muted m-0">
              Ranked by match score · {matches.length}{' '}
              {matches.length === 1 ? 'candidate' : 'candidates'}
            </p>
            <button
              type="button"
              onClick={() => setHowItWorksOpen(true)}
              className="axora-small text-ink underline bg-transparent border-0 p-0 cursor-pointer"
            >
              How is the match score calculated?
            </button>
          </div>

          {meta.engine === 'basic' && (
            <Banner variant="info">
              Text matching is unavailable right now. These results use basic ranking.
            </Banner>
          )}

          {matches.length === 0 ? (
            <EmptyState
              heading="No matches yet"
              description="Try broader required skills or share your project link with teammates."
              action={
                <Link to={`/projects/${projectId}/edit`} className="no-underline">
                  <Button variant="secondary">Edit required skills</Button>
                </Link>
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              {matches.map((match) => (
                <MatchCard
                  key={match.user.id}
                  match={match}
                  engine={meta.engine}
                  actionBusyId={actionBusyId}
                  onInvite={(m) => {
                    setInviteTarget(m);
                    setInviteNote('');
                  }}
                  onWithdraw={(mid) =>
                    handleMembershipAction(mid, 'withdraw', 'Invitation withdrawn')
                  }
                  onAccept={(mid) =>
                    handleMembershipAction(mid, 'accept', 'Join request accepted')
                  }
                  onReject={(mid) =>
                    handleMembershipAction(mid, 'reject', 'Join request rejected')
                  }
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Invite dialog */}
      <Dialog
        open={Boolean(inviteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setInviteTarget(null);
            setInviteNote('');
          }
        }}
        title={`Invite ${inviteTarget?.user?.name || 'candidate'}`}
        description="They will receive an invitation and must accept before joining the team."
      >
        <form onSubmit={handleInviteSubmit} className="flex flex-col gap-4">
          <Textarea
            id="invite-note"
            label="Note"
            optional
            rows={4}
            maxLength={500}
            value={inviteNote}
            onChange={(e) => setInviteNote(e.target.value)}
            help={`${inviteNote.length} of 500 characters.`}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setInviteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={Boolean(actionBusyId)}
            >
              Send invitation
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Score explanation dialog */}
      <Dialog
        open={howItWorksOpen}
        onOpenChange={setHowItWorksOpen}
        title="How the match score works"
        description="The match score compares a candidate's structured profile and project text against your project requirements. It is a ranking aid, not a prediction of project success."
      >
        <div className="flex flex-col gap-3 axora-small text-ink">
          <ul className="m-0 pl-5 flex flex-col gap-1.5">
            <li>Required skills overlap: 45%</li>
            <li>Profile and project text similarity (TF-IDF): 20%</li>
            <li>Interest in the project domain: 15%</li>
            <li>Experience level fit: 10%</li>
            <li>Weekly hours availability: 10%</li>
          </ul>
          <p className="m-0 text-muted">
            Names, email addresses, and peer reputation are never sent to the ranking service. If text matching is temporarily unavailable, basic ranking re-weights the remaining four factors.
          </p>
          <div className="flex justify-end pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setHowItWorksOpen(false)}
            >
              Close
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
