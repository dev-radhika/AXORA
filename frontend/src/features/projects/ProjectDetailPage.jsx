import { useEffect, useState } from 'react';
import { MoreHorizontal, UserMinus } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar.jsx';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Input, Textarea } from '../../components/Field.jsx';
import { Menu } from '../../components/Menu.jsx';
import { ProjectTabs } from '../../components/ProjectTabs.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { Tag } from '../../components/Tag.jsx';
import { useToast } from '../../components/toastContext.js';
import { DOMAIN_LABELS, EXPERIENCE_LABELS } from '../../constants/enums.js';
import { apiClient } from '../../lib/apiClient.js';
import { formatDate } from '../../lib/formatDate.js';
import { useAuth } from '../auth/authContext.js';
import { buildProjectTabs } from './projectTabsHelper.js';

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Action dialogs
  const [joinDialogOpen, setJoinDialogOpen] = useState(false);
  const [joinMessage, setJoinMessage] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelConfirmTitle, setCancelConfirmTitle] = useState('');

  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [projRes, memRes] = await Promise.all([
          apiClient.get(`/projects/${projectId}`),
          apiClient.get(`/projects/${projectId}/members`),
        ]);
        if (!active) return;
        setProject(projRes.data);
        setMembers(memRes.data || []);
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

  async function handleJoinSubmit(event) {
    event.preventDefault();
    setActionBusy(true);
    try {
      await apiClient.post(`/projects/${projectId}/join-requests`, {
        ...(joinMessage.trim() ? { message: joinMessage.trim() } : {}),
      });
      setJoinDialogOpen(false);
      setJoinMessage('');
      showToast({ message: 'Join request sent', variant: 'success' });
      reload();
    } catch (err) {
      showToast({ message: err.message || 'Could not send request.', variant: 'error' });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleMembershipAction(actionPath, successMessage) {
    if (!project?.viewer?.membershipId) return;
    setActionBusy(true);
    try {
      await apiClient.post(`/memberships/${project.viewer.membershipId}/${actionPath}`);
      showToast({ message: successMessage, variant: 'success' });
      reload();
    } catch (err) {
      showToast({ message: err.message || 'Action failed.', variant: 'error' });
      reload();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleStatusChange(nextStatus, successMessage) {
    setActionBusy(true);
    try {
      await apiClient.post(`/projects/${projectId}/status`, { status: nextStatus });
      setCompleteDialogOpen(false);
      setCancelDialogOpen(false);
      setCancelConfirmTitle('');
      showToast({ message: successMessage, variant: 'success' });
      reload();
    } catch (err) {
      showToast({ message: err.message || 'Could not update project status.', variant: 'error' });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLeave() {
    setActionBusy(true);
    try {
      await apiClient.post(`/projects/${projectId}/leave`);
      setLeaveDialogOpen(false);
      showToast({ message: 'You left the project', variant: 'success' });
      reload();
    } catch (err) {
      showToast({ message: err.message || 'Could not leave project.', variant: 'error' });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRemoveMember() {
    if (!removeTarget) return;
    setActionBusy(true);
    try {
      await apiClient.delete(`/projects/${projectId}/members/${removeTarget.userId}`);
      setRemoveTarget(null);
      showToast({ message: 'Member removed', variant: 'success' });
      reload();
    } catch (err) {
      showToast({ message: err.message || 'Could not remove member.', variant: 'error' });
    } finally {
      setActionBusy(false);
    }
  }

  if (loading) return <LoadingState count={3} />;
  if (error) {
    return (
      <ErrorState
        message={
          error.status === 404
            ? "This page isn't available."
            : error.message || "We couldn't load this project."
        }
        requestId={error.requestId}
        onRetry={error.status === 404 ? undefined : reload}
      />
    );
  }
  if (!project) return null;

  const viewer = project.viewer || { relation: 'none' };
  const isOwner = viewer.relation === 'owner';
  const isActiveMember = viewer.relation === 'active';
  const isClosed = project.status === 'completed' || project.status === 'cancelled';
  const isFull = project.memberCount >= project.teamSize;
  const tabs = buildProjectTabs(project.id, viewer.relation, project.status);

  function renderMainAction() {
    if (isOwner) {
      if (isClosed) return null;
      return (
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/projects/${project.id}/edit`} className="no-underline">
            <Button variant="secondary" size="sm">
              Edit project
            </Button>
          </Link>
          {project.isRecruiting && !isFull && (
            <Link to={`/projects/${project.id}/matches`} className="no-underline">
              <Button variant="primary" size="sm">
                Find teammates
              </Button>
            </Link>
          )}
        </div>
      );
    }

    if (isActiveMember) {
      return (
        <Menu
          trigger={
            <Button type="button" variant="secondary" size="sm" aria-label="Member actions">
              <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Options</span>
            </Button>
          }
          items={[
            {
              label: 'Leave project',
              icon: UserMinus,
              destructive: true,
              onSelect: () => setLeaveDialogOpen(true),
            },
          ]}
        />
      );
    }

    if (viewer.relation === 'invited') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={actionBusy}
            onClick={() => handleMembershipAction('accept', 'Invitation accepted')}
          >
            Accept invitation
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={actionBusy}
            onClick={() => handleMembershipAction('decline', 'Invitation declined')}
          >
            Decline
          </Button>
        </div>
      );
    }

    if (viewer.relation === 'requested') {
      return (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={actionBusy}
          onClick={() => handleMembershipAction('withdraw', 'Request withdrawn')}
        >
          Withdraw request
        </Button>
      );
    }

    if (!user?.isComplete) {
      return (
        <Link to="/profile/edit" className="no-underline">
          <Button variant="primary" size="sm">
            Finish profile to join
          </Button>
        </Link>
      );
    }

    if (viewer.inviteRequired) {
      return (
        <div className="flex flex-col items-end gap-1">
          <Button type="button" variant="primary" size="sm" disabled>
            Request to join
          </Button>
          <span className="axora-small text-muted">Joining requires an invitation.</span>
        </div>
      );
    }

    if (viewer.canRequestAt) {
      return (
        <div className="flex flex-col items-end gap-1">
          <Button type="button" variant="primary" size="sm" disabled>
            Request to join
          </Button>
          <span className="axora-small text-muted">
            You can request again on {formatDate(viewer.canRequestAt)}.
          </span>
        </div>
      );
    }

    if (isClosed || !project.isRecruiting || isFull) {
      const reason = isClosed
        ? 'This project is closed.'
        : isFull
          ? 'Team is full.'
          : 'This project is not recruiting right now.';
      return (
        <div className="flex flex-col items-end gap-1">
          <Button type="button" variant="primary" size="sm" disabled>
            Request to join
          </Button>
          <span className="axora-small text-muted">{reason}</span>
        </div>
      );
    }

    return (
      <Button
        type="button"
        variant="primary"
        size="sm"
        onClick={() => setJoinDialogOpen(true)}
      >
        Request to join
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="axora-h1 text-ink m-0 break-words">{project.title}</h1>
              <StatusBadge status={project.status} />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 axora-small text-muted">
              <span>
                Owner:{' '}
                <Link to={`/users/${project.owner.id}`} className="text-ink underline">
                  {project.owner.name}
                </Link>
              </span>
              <span aria-hidden="true">·</span>
              <span>{DOMAIN_LABELS[project.domain] || project.domain}</span>
              <span aria-hidden="true">·</span>
              <span>
                {project.memberCount} of {project.teamSize} members
              </span>
            </div>
          </div>

          <div className="shrink-0">{renderMainAction()}</div>
        </div>

        <ProjectTabs tabs={tabs} />
      </div>

      {isClosed && (
        <Banner variant="info">
          {project.status === 'completed'
            ? `This project was completed on ${formatDate(project.completedAt)}. Tasks and chat are read-only.`
            : `This project was cancelled on ${formatDate(project.cancelledAt)}. Tasks and chat are read-only.`}
        </Banner>
      )}

      {/* Two-column body */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card className="flex flex-col gap-4">
            <h2 className="axora-h2 text-ink m-0">About this project</h2>
            <p className="axora-body text-ink m-0 whitespace-pre-line break-words max-w-[70ch]">
              {project.description}
            </p>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="axora-h2 text-ink m-0">Required skills</h2>
            <div className="flex flex-wrap gap-1.5">
              {(project.requiredSkills || []).map((skill) => (
                <Tag key={skill.id}>{skill.name}</Tag>
              ))}
            </div>
          </Card>

          {isOwner && !isClosed && (
            <Card className="flex flex-col gap-3">
              <h2 className="axora-h2 text-ink m-0">Project lifecycle</h2>
              <p className="axora-small text-muted m-0">
                Move this project through its stages as your team starts or wraps up work.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {project.status === 'open' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={actionBusy}
                    onClick={() => handleStatusChange('in_progress', 'Project marked in progress')}
                  >
                    Mark in progress
                  </Button>
                )}
                {project.status === 'in_progress' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setCompleteDialogOpen(true)}
                  >
                    Complete project
                  </Button>
                )}
                <Button
                  type="button"
                  variant="danger-outline"
                  size="sm"
                  onClick={() => setCancelDialogOpen(true)}
                >
                  Cancel project
                </Button>
              </div>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-3">
            <h2 className="axora-h2 text-ink m-0">Details</h2>
            <dl className="m-0 flex flex-col gap-2 axora-small">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Weekly commitment</dt>
                <dd className="m-0 text-ink font-medium">{project.hoursPerWeek} h/week</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Preferred experience</dt>
                <dd className="m-0 text-ink font-medium">
                  {project.preferredExperience === 'any'
                    ? 'Any'
                    : EXPERIENCE_LABELS[project.preferredExperience] ||
                      project.preferredExperience}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Recruiting</dt>
                <dd className="m-0 text-ink font-medium">
                  {project.isRecruiting && !isClosed && !isFull ? 'Open' : 'Paused'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Created</dt>
                <dd className="m-0 text-ink font-medium">{formatDate(project.createdAt)}</dd>
              </div>
            </dl>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="axora-h2 text-ink m-0">
              Team ({members.length} of {project.teamSize})
            </h2>
            <ul className="m-0 p-0 list-none flex flex-col gap-3">
              {members.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={m.user?.name} size={24} />
                    <div className="min-w-0 flex flex-col">
                      <Link
                        to={`/users/${m.userId}`}
                        className="axora-label text-ink underline truncate"
                      >
                        {m.user?.name || 'Member'}
                      </Link>
                      <span className="axora-small text-muted">
                        {m.role === 'owner' ? 'Owner' : 'Member'}
                      </span>
                    </div>
                  </div>
                  {isOwner && m.role !== 'owner' && !isClosed && (
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      onClick={() => setRemoveTarget(m)}
                    >
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {/* Request to join dialog */}
      <Dialog
        open={joinDialogOpen}
        onOpenChange={setJoinDialogOpen}
        title="Request to join project"
        description="Add a short note introducing your skills or how you can help."
      >
        <form onSubmit={handleJoinSubmit} className="flex flex-col gap-4">
          <Textarea
            id="join-request-note"
            label="Note"
            optional
            rows={4}
            maxLength={500}
            value={joinMessage}
            onChange={(e) => setJoinMessage(e.target.value)}
            help={`${joinMessage.length} of 500 characters.`}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setJoinDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={actionBusy}>
              Send request
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Complete project confirmation */}
      <Dialog
        open={completeDialogOpen}
        onOpenChange={setCompleteDialogOpen}
        title="Complete project"
        description={`Confirm the final team (${members.length} ${members.length === 1 ? 'member' : 'members'}). Pending requests and invitations will be cancelled, and tasks and chat will become read-only.`}
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setCompleteDialogOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={actionBusy}
            onClick={() => handleStatusChange('completed', 'Project marked completed')}
          >
            Complete project
          </Button>
        </div>
      </Dialog>

      {/* Cancel project destructive confirmation requiring exact title (design.md §11.8) */}
      <Dialog
        open={cancelDialogOpen}
        onOpenChange={(open) => {
          setCancelDialogOpen(open);
          if (!open) setCancelConfirmTitle('');
        }}
        title="Cancel project"
        description="Cancelling closes the project permanently, cancels pending requests and invitations, makes tasks and chat read-only, and does not unlock peer reviews."
        destructive
      >
        <div className="flex flex-col gap-4">
          <Input
            id="cancel-confirm-title"
            label={`Type "${project.title}" to confirm`}
            value={cancelConfirmTitle}
            onChange={(e) => setCancelConfirmTitle(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCancelDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={cancelConfirmTitle.trim() !== project.title}
              loading={actionBusy}
              onClick={() => handleStatusChange('cancelled', 'Project cancelled')}
            >
              Cancel project
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Leave project confirmation (user_flow.md §12) */}
      <Dialog
        open={leaveDialogOpen}
        onOpenChange={setLeaveDialogOpen}
        title="Leave project"
        description="Your access to this project's board and chat will end immediately, your open tasks will become unassigned, and you will not be able to review or be reviewed if you leave before completion."
        destructive
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setLeaveDialogOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={actionBusy}
            onClick={handleLeave}
          >
            Leave project
          </Button>
        </div>
      </Dialog>

      {/* Remove member confirmation */}
      <Dialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title={`Remove ${removeTarget?.user?.name || 'member'}`}
        description="Their access to the board and chat will end immediately, their open tasks will be unassigned, and they will need an invitation to rejoin."
        destructive
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setRemoveTarget(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={actionBusy}
            onClick={handleRemoveMember}
          >
            Remove member
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
