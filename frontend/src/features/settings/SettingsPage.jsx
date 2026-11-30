import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { Field, Input, PasswordInput } from '../../components/Field.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { useToast } from '../../components/toastContext.js';
import { apiClient } from '../../lib/apiClient.js';
import { useAuth } from '../auth/authContext.js';

export function SettingsPage() {
  const { user, reloadUser, logoutAll } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const googleParam = searchParams.get('google');
  const errorParam = searchParams.get('error');

  // Display name (null means follow user.name until edited)
  const [nameDraft, setNameDraft] = useState(null);
  const name = nameDraft !== null ? nameDraft : user?.name || '';
  const [savingName, setSavingName] = useState(false);

  // Change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [sendingSetupEmail, setSendingSetupEmail] = useState(false);

  // Visibility switch
  const [isDiscoverable, setIsDiscoverable] = useState(true);
  const [loadingVisibility, setLoadingVisibility] = useState(true);
  const [savingVisibility, setSavingVisibility] = useState(false);

  // Google link / unlink
  const [googleDialogMode, setGoogleDialogMode] = useState(null); // 'link' | 'unlink' | null
  const [googlePassword, setGooglePassword] = useState('');
  const [googleActionError, setGoogleActionError] = useState('');
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  // Logout all dialog
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Blocked users
  const [blocks, setBlocks] = useState([]);
  const [loadingBlocks, setLoadingBlocks] = useState(Boolean(user?.emailVerified));
  const [unblockingId, setUnblockingId] = useState(null);

  useEffect(() => {
    let active = true;

    apiClient
      .get('/me/profile')
      .then((profileRes) => {
        if (active) setIsDiscoverable(Boolean(profileRes.data?.isDiscoverable));
      })
      .catch(() => {
        // Keep current state
      })
      .finally(() => {
        if (active) setLoadingVisibility(false);
      });

    if (user?.emailVerified) {
      apiClient
        .get('/me/blocks')
        .then((blocksRes) => {
          if (active) setBlocks(blocksRes.data || []);
        })
        .catch(() => {
          // Handled cleanly
        })
        .finally(() => {
          if (active) setLoadingBlocks(false);
        });
    }

    return () => {
      active = false;
    };
  }, [user?.emailVerified]);

  async function handleSaveName(event) {
    event.preventDefault();
    if (name.trim().length < 2) {
      addToast('Name must be at least 2 characters.');
      return;
    }
    setSavingName(true);
    try {
      await apiClient.patch('/me', { name: name.trim() });
      await reloadUser();
      addToast('Display name updated');
    } catch (err) {
      addToast(err?.message || 'Could not update name.');
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(event) {
    event.preventDefault();
    setPasswordError('');
    if (newPassword.length < 10 || newPassword.length > 128) {
      setPasswordError('New password must be between 10 and 128 characters.');
      return;
    }
    setChangingPassword(true);
    try {
      await apiClient.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      addToast('Password changed. Other sessions have been signed out.');
    } catch (err) {
      setPasswordError(err?.message || 'Could not change password.');
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleSendPasswordSetup() {
    if (!user?.email) return;
    setSendingSetupEmail(true);
    try {
      await apiClient.post(
        '/auth/forgot-password',
        { email: user.email },
        { skipAuthHeader: true, skipRefresh: true }
      );
      addToast('Password setup link sent to your email.');
    } catch (err) {
      addToast(err?.message || 'Could not send reset link right now.');
    } finally {
      setSendingSetupEmail(false);
    }
  }

  async function handleToggleDiscoverable() {
    const next = !isDiscoverable;
    setSavingVisibility(true);
    try {
      const res = await apiClient.put('/me/profile', { isDiscoverable: next });
      setIsDiscoverable(Boolean(res.data?.isDiscoverable));
      await reloadUser();
      addToast(next ? 'Profile visible in recommendations' : 'Profile hidden from recommendations');
    } catch (err) {
      addToast(err?.message || 'Could not update visibility.');
    } finally {
      setSavingVisibility(false);
    }
  }

  async function handleGoogleConfirm() {
    if (!googlePassword) {
      setGoogleActionError('Enter your current password.');
      return;
    }
    setGoogleActionError('');
    setGoogleSubmitting(true);
    try {
      if (googleDialogMode === 'link') {
        const res = await apiClient.post(
          '/auth/google/link/start',
          { password: googlePassword },
          { csrf: true }
        );
        if (res?.data?.url) {
          window.location.assign(res.data.url);
        }
      } else if (googleDialogMode === 'unlink') {
        await apiClient.delete(
          '/auth/google/link',
          { password: googlePassword },
          { csrf: true }
        );
        setGoogleDialogMode(null);
        setGooglePassword('');
        await reloadUser();
        addToast('Google account disconnected');
      }
    } catch (err) {
      setGoogleActionError(err?.message || 'Action failed. Check your password and try again.');
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleLogoutAllConfirm() {
    setLoggingOutAll(true);
    try {
      await logoutAll();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOutAll(false);
      setLogoutAllOpen(false);
    }
  }

  async function handleUnblock(targetUserId) {
    setUnblockingId(targetUserId);
    try {
      await apiClient.delete(`/users/${targetUserId}/block`);
      setBlocks((prev) => prev.filter((item) => item.id !== targetUserId));
      addToast('User unblocked');
    } catch (err) {
      addToast(err?.message || 'Could not unblock user.');
    } finally {
      setUnblockingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="axora-h1 text-ink m-0">Settings</h1>
        <p className="axora-small text-muted m-0">
          Manage your account, security, connected Google login, recommendation visibility, and
          blocked users.
        </p>
      </div>

      {googleParam === 'linked' && (
        <Banner variant="info">Your Google account is now connected.</Banner>
      )}
      {errorParam === 'google_in_use' && (
        <Banner variant="error">
          That Google account is already connected to another AXORA account.
        </Banner>
      )}
      {errorParam === 'google_cancelled' && (
        <Banner variant="warning">Connecting Google was cancelled.</Banner>
      )}
      {errorParam === 'google_failed' && (
        <Banner variant="error">Could not connect Google. Please try again.</Banner>
      )}

      {/* Account */}
      <Card className="p-6 flex flex-col gap-4">
        <h2 className="axora-h2 text-ink m-0">Account</h2>
        <form onSubmit={handleSaveName} className="flex flex-col gap-4 max-w-[440px]">
          <Field label="Display name">
            {({ id }) => (
              <Input
                id={id}
                value={name}
                onChange={(e) => setNameDraft(e.target.value)}
                minLength={2}
                maxLength={80}
              />
            )}
          </Field>
          <div className="flex flex-col gap-0.5">
            <span className="axora-small text-muted">Email</span>
            <span className="axora-body text-ink">{user?.email}</span>
          </div>
          <div>
            <Button type="submit" variant="primary" size="sm" loading={savingName}>
              Save name
            </Button>
          </div>
        </form>
      </Card>

      {/* Password and sessions */}
      <Card className="p-6 flex flex-col gap-4">
        <h2 className="axora-h2 text-ink m-0">Password and sessions</h2>

        {user?.hasPassword ? (
          <form onSubmit={handleChangePassword} className="flex flex-col gap-4 max-w-[440px]">
            {passwordError && <Banner variant="error">{passwordError}</Banner>}
            <Field label="Current password">
              {({ id }) => (
                <PasswordInput
                  id={id}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              )}
            </Field>
            <Field label="New password" help="Use 10 to 128 characters.">
              {({ id }) => (
                <PasswordInput
                  id={id}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              )}
            </Field>
            <div>
              <Button type="submit" variant="primary" size="sm" loading={changingPassword}>
                Change password
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-3 max-w-[540px]">
            <p className="axora-body text-muted m-0">
              This account currently signs in only with Google and has no password set. Set a
              password via email reset before disconnecting Google, exporting data, or deleting your
              account.
            </p>
            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={sendingSetupEmail}
                onClick={handleSendPasswordSetup}
              >
                Send password setup email
              </Button>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="axora-label text-ink">Log out everywhere</span>
            <span className="axora-small text-muted">
              Revokes all active sessions and disconnects open real-time connections.
            </span>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setLogoutAllOpen(true)}>
            Log out everywhere
          </Button>
        </div>
      </Card>

      {/* Connected Google account */}
      <Card className="p-6 flex flex-col gap-4">
        <h2 className="axora-h2 text-ink m-0">Connected accounts</h2>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="axora-label text-ink">Google</span>
            <span className="axora-small text-muted">
              {user?.googleLinked
                ? 'Connected for sign-in.'
                : 'Not connected. Confirm your password to link a Google account.'}
            </span>
          </div>

          {user?.googleLinked ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!user?.hasPassword}
              onClick={() => {
                setGooglePassword('');
                setGoogleActionError('');
                setGoogleDialogMode('unlink');
              }}
            >
              Disconnect Google
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!user?.hasPassword}
              onClick={() => {
                setGooglePassword('');
                setGoogleActionError('');
                setGoogleDialogMode('link');
              }}
            >
              Connect Google
            </Button>
          )}
        </div>
        {!user?.hasPassword && user?.googleLinked && (
          <p className="axora-small text-muted m-0">
            Set a password first before disconnecting Google so you do not lose access to your
            account.
          </p>
        )}
      </Card>

      {/* Visibility */}
      <Card className="p-6 flex flex-col gap-4">
        <h2 className="axora-h2 text-ink m-0">Recommendation visibility</h2>
        {loadingVisibility ? (
          <LoadingState label="Loading visibility preference" rows={1} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <span className="axora-label text-ink">Show my profile in recommendations</span>
              <span className="axora-small text-muted">
                Turning this off excludes you from teammate recommendations without deleting your
                profile.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isDiscoverable}
              disabled={savingVisibility}
              onClick={handleToggleDiscoverable}
              className="inline-flex items-center gap-2.5 px-3 h-9 rounded-[var(--radius-control)] border border-control bg-surface text-ink axora-label cursor-pointer disabled:opacity-50"
            >
              <span
                aria-hidden="true"
                className={`inline-flex items-center w-9 h-5 rounded-full p-0.5 transition-colors ${
                  isDiscoverable ? 'bg-action justify-end' : 'bg-line justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-surface" />
              </span>
              <span>{isDiscoverable ? 'On' : 'Off'}</span>
            </button>
          </div>
        )}
      </Card>

      {/* Blocked users */}
      <Card className="p-6 flex flex-col gap-4">
        <h2 className="axora-h2 text-ink m-0">Blocked users</h2>
        {!user?.emailVerified ? (
          <p className="axora-small text-muted m-0">
            Verify your email address to view and manage blocked users.
          </p>
        ) : loadingBlocks ? (
          <LoadingState label="Loading blocked users" rows={1} />
        ) : blocks.length === 0 ? (
          <EmptyState
            heading="No blocked users"
            description="People you block will appear here. Unblocking restores new contact without restoring cancelled requests."
          />
        ) : (
          <ul className="list-none m-0 p-0 flex flex-col divide-y divide-line">
            {blocks.map((item) => (
              <li key={item.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="axora-label text-ink truncate">{item.name}</span>
                  <span className="axora-small text-muted">
                    Blocked {new Date(item.blockedAt).toLocaleDateString()}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={unblockingId === item.id}
                  onClick={() => handleUnblock(item.id)}
                >
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Dialog
        open={Boolean(googleDialogMode)}
        onOpenChange={(open) => {
          if (!open) setGoogleDialogMode(null);
        }}
        title={googleDialogMode === 'link' ? 'Connect Google account' : 'Disconnect Google account'}
        description={
          googleDialogMode === 'link'
            ? 'Confirm your AXORA password before redirecting to Google.'
            : 'Confirm your AXORA password to disconnect Google sign-in.'
        }
        confirmLabel={googleDialogMode === 'link' ? 'Continue to Google' : 'Disconnect'}
        destructive={googleDialogMode === 'unlink'}
        confirmLoading={googleSubmitting}
        onConfirm={handleGoogleConfirm}
      >
        <div className="flex flex-col gap-3">
          {googleActionError && <Banner variant="error">{googleActionError}</Banner>}
          <Field label="Current password">
            {({ id }) => (
              <PasswordInput
                id={id}
                autoComplete="current-password"
                value={googlePassword}
                onChange={(e) => setGooglePassword(e.target.value)}
              />
            )}
          </Field>
        </div>
      </Dialog>

      <Dialog
        open={logoutAllOpen}
        onOpenChange={setLogoutAllOpen}
        title="Log out everywhere?"
        description="This ends your current session and all other devices immediately."
        confirmLabel="Log out everywhere"
        destructive
        confirmLoading={loggingOutAll}
        onConfirm={handleLogoutAllConfirm}
      />
    </div>
  );
}
