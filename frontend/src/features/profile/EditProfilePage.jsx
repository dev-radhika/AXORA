import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Field, Input, Select, Textarea } from '../../components/Field.jsx';
import { ProfileChecklist } from '../../components/ProfileChecklist.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { SkillSelect } from '../../components/SkillSelect.jsx';
import { useToast } from '../../components/toastContext.js';
import {
  AVAILABILITIES,
  AVAILABILITY_LABELS,
  DOMAINS,
  DOMAIN_LABELS,
  EXPERIENCE_LABELS,
  EXPERIENCE_LEVELS,
  GOALS,
  GOAL_LABELS,
  USER_TYPES,
  USER_TYPE_LABELS,
} from '../../constants/enums.js';
import { apiClient } from '../../lib/apiClient.js';
import { useAuth } from '../auth/authContext.js';

export function EditProfilePage() {
  const { user, reloadUser } = useAuth();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);

  const [profileMeta, setProfileMeta] = useState({
    isComplete: false,
    matchEligible: false,
    missingFields: [],
  });

  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [userType, setUserType] = useState('');
  const [selectedSkills, setSelectedSkills] = useState([]);
  const [interests, setInterests] = useState([]);
  const [goals, setGoals] = useState([]);
  const [experienceLevel, setExperienceLevel] = useState('');
  const [availability, setAvailability] = useState('available');
  const [hoursPerWeek, setHoursPerWeek] = useState('');
  const [github, setGithub] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [portfolio, setPortfolio] = useState('');
  const [isDiscoverable, setIsDiscoverable] = useState(true);

  function applyProfileData(p) {
    setHeadline(p.headline || '');
    setBio(p.bio || '');
    setUserType(p.userType || '');
    setSelectedSkills(p.skills || []);
    setInterests(p.interests || []);
    setGoals(p.goals || []);
    setExperienceLevel(p.experienceLevel || '');
    setAvailability(p.availability || 'available');
    setHoursPerWeek(p.hoursPerWeek ? String(p.hoursPerWeek) : '');
    setGithub(p.links?.github || '');
    setLinkedin(p.links?.linkedin || '');
    setPortfolio(p.links?.portfolio || '');
    setIsDiscoverable(Boolean(p.isDiscoverable));
    setProfileMeta({
      isComplete: Boolean(p.isComplete),
      matchEligible: Boolean(p.matchEligible),
      missingFields: p.missingFields || [],
    });
    setIsDirty(false);
  }

  async function loadProfile() {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiClient.get('/me/profile');
      applyProfileData(res.data);
    } catch (err) {
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiClient
      .get('/me/profile')
      .then((res) => {
        if (active) applyProfileData(res.data);
      })
      .catch((err) => {
        if (active) setLoadError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isDirty) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  function markDirty(setter) {
    return (value) => {
      setter(value);
      setIsDirty(true);
    };
  }

  function toggleItem(list, setter, value, max) {
    setIsDirty(true);
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else if (list.length < max) {
      setter([...list, value]);
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});
    setSaving(true);

    const parsedHours = hoursPerWeek.trim() === '' ? null : Number(hoursPerWeek);

    try {
      const res = await apiClient.put('/me/profile', {
        headline: headline.trim(),
        bio: bio.trim(),
        userType: userType || null,
        skillIds: selectedSkills.map((s) => s.id),
        interests,
        goals,
        experienceLevel: experienceLevel || null,
        availability,
        hoursPerWeek: Number.isNaN(parsedHours) ? null : parsedHours,
        links: {
          github: github.trim(),
          linkedin: linkedin.trim(),
          portfolio: portfolio.trim(),
        },
        isDiscoverable,
      });

      const saved = res.data;
      setSelectedSkills(saved.skills || []);
      setProfileMeta({
        isComplete: Boolean(saved.isComplete),
        matchEligible: Boolean(saved.matchEligible),
        missingFields: saved.missingFields || [],
      });
      setIsDirty(false);
      await reloadUser();
      addToast('Profile saved');
    } catch (err) {
      if (Array.isArray(err?.details)) {
        const mapped = {};
        for (const item of err.details) {
          if (item.field) mapped[item.field] = item.issue;
        }
        setFieldErrors(mapped);
      }
      setFormError(err?.message || 'Could not save your profile. Check the highlighted fields.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading profile editor" rows={3} />;
  }

  if (loadError) {
    return (
      <ErrorState
        heading="Could not load your profile"
        message={loadError.message}
        requestId={loadError.requestId}
        onRetry={loadProfile}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="axora-h1 text-ink m-0">Edit profile</h1>
          <p className="axora-small text-muted m-0">
            {profileMeta.matchEligible
              ? 'Your profile is complete and eligible for teammate recommendations.'
              : 'Complete the required fields and verify your email to appear in recommendations.'}
          </p>
        </div>
        {user?.id && (
          <Link to={`/users/${user.id}`} className="no-underline">
            <Button variant="secondary" size="sm">
              View public profile
            </Button>
          </Link>
        )}
      </div>

      {!profileMeta.isComplete && (
        <ProfileChecklist missingFields={profileMeta.missingFields} showAction={false} />
      )}

      {formError && <Banner variant="error">{formError}</Banner>}

      <form onSubmit={handleSave} noValidate className="flex flex-col gap-6">
        <Card className="p-6 flex flex-col gap-4">
          <h2 className="axora-h2 text-ink m-0">Basics</h2>

          <Field label="Role" optional error={fieldErrors.userType}>
            {({ id, describedBy, invalid }) => (
              <Select
                id={id}
                value={userType}
                onChange={(e) => markDirty(setUserType)(e.target.value)}
                aria-describedby={describedBy}
                invalid={invalid}
              >
                <option value="">Select role</option>
                {USER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {USER_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field
            label="Headline"
            optional
            help="Up to 120 characters."
            error={fieldErrors.headline}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                maxLength={120}
                value={headline}
                onChange={(e) => markDirty(setHeadline)(e.target.value)}
                aria-describedby={describedBy}
                invalid={invalid}
              />
            )}
          </Field>

          <Field label="Bio" optional help="Up to 1000 characters." error={fieldErrors.bio}>
            {({ id, describedBy, invalid }) => (
              <Textarea
                id={id}
                maxLength={1000}
                value={bio}
                onChange={(e) => markDirty(setBio)(e.target.value)}
                aria-describedby={describedBy}
                invalid={invalid}
              />
            )}
          </Field>
        </Card>

        <Card className="p-6 flex flex-col gap-4">
          <h2 className="axora-h2 text-ink m-0">Self-declared skills</h2>
          <SkillSelect
            selected={selectedSkills}
            onChange={(next) => {
              setSelectedSkills(next);
              setIsDirty(true);
            }}
            max={30}
            error={fieldErrors.skillIds}
          />
        </Card>

        <Card className="p-6 flex flex-col gap-5">
          <h2 className="axora-h2 text-ink m-0">Interests and goals</h2>

          <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
            <legend className="axora-label text-ink">
              Domain interests (1 to 8) — {interests.length} selected
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {DOMAINS.map((domain) => {
                const checked = interests.includes(domain);
                return (
                  <label
                    key={domain}
                    className={`flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] border cursor-pointer ${
                      checked ? 'bg-selected border-ink' : 'bg-surface border-line hover:bg-subtle'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(interests, setInterests, domain, 8)}
                      className="w-4 h-4 accent-[#111111]"
                    />
                    <span className="axora-small text-ink">{DOMAIN_LABELS[domain]}</span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.interests && (
              <span role="alert" className="axora-small text-danger">
                {fieldErrors.interests}
              </span>
            )}
          </fieldset>

          <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
            <legend className="axora-label text-ink">Goals (optional, up to 6)</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {GOALS.map((goal) => {
                const checked = goals.includes(goal);
                return (
                  <label
                    key={goal}
                    className={`flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] border cursor-pointer ${
                      checked ? 'bg-selected border-ink' : 'bg-surface border-line hover:bg-subtle'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(goals, setGoals, goal, 6)}
                      className="w-4 h-4 accent-[#111111]"
                    />
                    <span className="axora-small text-ink">{GOAL_LABELS[goal]}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </Card>

        <Card className="p-6 flex flex-col gap-4">
          <h2 className="axora-h2 text-ink m-0">Experience and availability</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Experience level" error={fieldErrors.experienceLevel}>
              {({ id, describedBy, invalid }) => (
                <Select
                  id={id}
                  value={experienceLevel}
                  onChange={(e) => markDirty(setExperienceLevel)(e.target.value)}
                  aria-describedby={describedBy}
                  invalid={invalid}
                >
                  <option value="">Select level</option>
                  {EXPERIENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {EXPERIENCE_LABELS[lvl]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <Field label="Weekly hours" help="1 to 80" error={fieldErrors.hoursPerWeek}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  max={80}
                  step={1}
                  value={hoursPerWeek}
                  onChange={(e) => markDirty(setHoursPerWeek)(e.target.value)}
                  aria-describedby={describedBy}
                  invalid={invalid}
                />
              )}
            </Field>

            <Field label="Availability" error={fieldErrors.availability}>
              {({ id, describedBy, invalid }) => (
                <Select
                  id={id}
                  value={availability}
                  onChange={(e) => markDirty(setAvailability)(e.target.value)}
                  aria-describedby={describedBy}
                  invalid={invalid}
                >
                  {AVAILABILITIES.map((av) => (
                    <option key={av} value={av}>
                      {AVAILABILITY_LABELS[av]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>

          <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isDiscoverable}
              onChange={(e) => markDirty(setIsDiscoverable)(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#111111]"
            />
            <span className="axora-body text-ink">
              Include my profile in teammate recommendations
            </span>
          </label>
        </Card>

        <Card className="p-6 flex flex-col gap-4">
          <h2 className="axora-h2 text-ink m-0">External links</h2>
          <Field
            label="GitHub"
            optional
            help="Must use https://"
            error={fieldErrors['links.github']}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                type="url"
                value={github}
                onChange={(e) => markDirty(setGithub)(e.target.value)}
                placeholder="https://github.com/username"
                aria-describedby={describedBy}
                invalid={invalid}
              />
            )}
          </Field>
          <Field
            label="LinkedIn"
            optional
            help="Must use https://"
            error={fieldErrors['links.linkedin']}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                type="url"
                value={linkedin}
                onChange={(e) => markDirty(setLinkedin)(e.target.value)}
                placeholder="https://linkedin.com/in/username"
                aria-describedby={describedBy}
                invalid={invalid}
              />
            )}
          </Field>
          <Field
            label="Portfolio"
            optional
            help="Must use https://"
            error={fieldErrors['links.portfolio']}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                type="url"
                value={portfolio}
                onChange={(e) => markDirty(setPortfolio)(e.target.value)}
                placeholder="https://example.com"
                aria-describedby={describedBy}
                invalid={invalid}
              />
            )}
          </Field>
        </Card>

        {/* Sticky save bar */}
        <div className="sticky bottom-16 md:bottom-4 z-10 bg-surface border border-line rounded-[var(--radius-card)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[var(--shadow-overlay)]">
          <span className="axora-small text-muted">
            {isDirty ? 'You have unsaved changes.' : 'All changes saved.'}
          </span>
          <Button type="submit" variant="primary" loading={saving}>
            Save profile
          </Button>
        </div>
      </form>
    </div>
  );
}
