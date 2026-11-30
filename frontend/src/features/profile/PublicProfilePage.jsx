import { useCallback, useEffect, useState } from 'react';
import { Ban, ExternalLink, MoreHorizontal, Star } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar } from '../../components/Avatar.jsx';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Menu } from '../../components/Menu.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { Tag } from '../../components/Tag.jsx';
import { useToast } from '../../components/toastContext.js';
import {
  AVAILABILITY_LABELS,
  DOMAIN_LABELS,
  EXPERIENCE_LABELS,
  GOAL_LABELS,
  USER_TYPE_LABELS,
} from '../../constants/enums.js';
import { apiClient } from '../../lib/apiClient.js';
import { useAuth } from '../auth/authContext.js';

export function PublicProfilePage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();

  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(Boolean(user?.emailVerified));
  const [error, setError] = useState(null);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const isOwnProfile = Boolean(user?.id && String(user.id) === String(userId));

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, reviewsRes] = await Promise.all([
        apiClient.get(`/users/${userId}`),
        apiClient.get(`/users/${userId}/reviews?page=1&limit=20`),
      ]);
      setProfile(profileRes.data);
      setReviews(reviewsRes.data || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!user?.emailVerified) return undefined;
    let active = true;
    Promise.all([
      apiClient.get(`/users/${userId}`),
      apiClient.get(`/users/${userId}/reviews?page=1&limit=20`),
    ])
      .then(([profileRes, reviewsRes]) => {
        if (!active) return;
        setProfile(profileRes.data);
        setReviews(reviewsRes.data || []);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, user?.emailVerified]);

  async function handleConfirmBlock() {
    setBlocking(true);
    try {
      await apiClient.put(`/users/${userId}/block`);
      setBlockDialogOpen(false);
      addToast('User blocked');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      addToast(err?.message || 'Could not block user.');
    } finally {
      setBlocking(false);
    }
  }

  if (!user?.emailVerified) {
    return (
      <Banner variant="warning" heading="Verify your email to view public profiles">
        Public member profiles are available after you verify your email address.
      </Banner>
    );
  }

  if (loading) {
    return <LoadingState label="Loading member profile" rows={3} />;
  }

  if (error) {
    return (
      <ErrorState
        heading={error.status === 404 ? 'Profile not found' : 'Could not load profile'}
        message={
          error.status === 404
            ? 'This profile does not exist or is not visible to your account.'
            : error.message
        }
        requestId={error.requestId}
        onRetry={error.status === 404 ? undefined : fetchProfile}
      />
    );
  }

  if (!profile) return null;

  const reputationLabel =
    profile.reputation?.count > 0 && profile.reputation?.score != null
      ? `${profile.reputation.score.toFixed(2)} (${profile.reputation.count} ${
          profile.reputation.count === 1 ? 'review' : 'reviews'
        })`
      : 'New';

  const linkEntries = [
    { label: 'GitHub', url: profile.links?.github },
    { label: 'LinkedIn', url: profile.links?.linkedin },
    { label: 'Portfolio', url: profile.links?.portfolio },
  ].filter((item) => Boolean(item.url));

  return (
    <div className="flex flex-col gap-6">
      {/* ProfileHeader per design.md §10.3 */}
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <Avatar name={profile.name} size={64} />
            <div className="flex flex-col gap-1 min-w-0">
              <h1 className="axora-h1 text-ink m-0 break-words">{profile.name}</h1>
              {profile.headline && (
                <p className="axora-body text-muted m-0">{profile.headline}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 axora-small text-muted pt-1">
                {profile.userType && <span>{USER_TYPE_LABELS[profile.userType]}</span>}
                {profile.experienceLevel && (
                  <span>{EXPERIENCE_LABELS[profile.experienceLevel]}</span>
                )}
                <span>{AVAILABILITY_LABELS[profile.availability] || profile.availability}</span>
                {profile.hoursPerWeek && (
                  <span className="tabular-nums">{profile.hoursPerWeek} hrs/week</span>
                )}
                <span className="inline-flex items-center gap-1 text-ink font-medium tabular-nums">
                  <Star size={14} strokeWidth={1.75} aria-hidden="true" />
                  {reputationLabel}
                </span>
              </div>
            </div>
          </div>

          {isOwnProfile ? (
            <Link to="/profile/edit" className="no-underline shrink-0">
              <Button variant="secondary" size="sm">
                Edit profile
              </Button>
            </Link>
          ) : (
            <Menu
              trigger={
                <Button variant="ghost" size="sm" aria-label="Profile actions">
                  <MoreHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
                </Button>
              }
              items={[
                {
                  label: 'Block user',
                  icon: Ban,
                  destructive: true,
                  onSelect: () => setBlockDialogOpen(true),
                },
              ]}
            />
          )}
        </div>

        {profile.bio && (
          <p className="axora-body text-ink m-0 pt-2 border-t border-line max-w-[70ch] whitespace-pre-line">
            {profile.bio}
          </p>
        )}
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6 flex flex-col gap-3">
          <h2 className="axora-h3 text-ink m-0">Self-declared skills</h2>
          {profile.skills?.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {profile.skills.map((skill) => (
                <Tag key={skill.id}>{skill.name}</Tag>
              ))}
            </div>
          ) : (
            <p className="axora-small text-muted m-0">No skills listed yet.</p>
          )}
        </Card>

        <Card className="p-6 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h2 className="axora-h3 text-ink m-0">Interests</h2>
            {profile.interests?.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {profile.interests.map((domain) => (
                  <Tag key={domain}>{DOMAIN_LABELS[domain] || domain}</Tag>
                ))}
              </div>
            ) : (
              <p className="axora-small text-muted m-0">No interests listed yet.</p>
            )}
          </div>

          {profile.goals?.length > 0 && (
            <div className="flex flex-col gap-2 pt-3 border-t border-line">
              <h3 className="axora-label text-ink m-0">Goals</h3>
              <div className="flex flex-wrap gap-1.5">
                {profile.goals.map((goal) => (
                  <Tag key={goal}>{GOAL_LABELS[goal] || goal}</Tag>
                ))}
              </div>
            </div>
          )}

          {linkEntries.length > 0 && (
            <div className="flex flex-col gap-2 pt-3 border-t border-line">
              <h3 className="axora-label text-ink m-0">External links</h3>
              <ul className="list-none m-0 p-0 flex flex-col gap-1.5">
                {linkEntries.map((item) => (
                  <li key={item.label}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 axora-small text-ink underline break-all"
                    >
                      <span>{item.label}</span>
                      <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="axora-h2 text-ink m-0">Peer reviews</h2>
        {reviews.length === 0 ? (
          <EmptyState
            heading="No reviews yet"
            description="Peer reviews appear here after completed projects."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {reviews.map((review) => (
              <Card key={review.id} className="p-4 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="axora-label text-ink">{review.reviewer?.name || 'Member'}</span>
                  <span className="axora-small text-ink font-medium tabular-nums">
                    Rating: {review.rating} / 5
                  </span>
                </div>
                {review.comment && <p className="axora-body text-ink m-0">{review.comment}</p>}
                {review.project?.title && (
                  <span className="axora-small text-muted">Project: {review.project.title}</span>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      <Dialog
        open={blockDialogOpen}
        onOpenChange={setBlockDialogOpen}
        title={`Block ${profile.name}?`}
        description="Blocking cancels pending requests and invitations between you, hides both profiles from each other, and removes you from each other's recommendations. Existing shared projects keep working."
        confirmLabel="Block user"
        destructive
        confirmLoading={blocking}
        onConfirm={handleConfirmBlock}
      />
    </div>
  );
}
