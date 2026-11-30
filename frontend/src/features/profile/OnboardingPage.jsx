import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { Card } from '../../components/Card.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Field, Input, Select, Textarea } from '../../components/Field.jsx';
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

const STEPS = [
  { id: 1, title: 'About you' },
  { id: 2, title: 'Skills' },
  { id: 3, title: 'Interests and goals' },
  { id: 4, title: 'Experience and hours' },
  { id: 5, title: 'Links and visibility' },
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const { reloadUser } = useAuth();
  const { addToast } = useToast();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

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

  function buildPayload() {
    const parsedHours = hoursPerWeek.trim() === '' ? null : Number(hoursPerWeek);
    return {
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
    };
  }

  async function persistCurrentStep() {
    setFormError('');
    setSaving(true);
    try {
      const res = await apiClient.put('/me/profile', buildPayload());
      await reloadUser();
      return res.data;
    } catch (err) {
      const detailText = Array.isArray(err?.details) && err.details[0]?.issue;
      setFormError(detailText || err?.message || 'Could not save your profile.');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleNext() {
    const saved = await persistCurrentStep();
    if (!saved) return;
    if (step < STEPS.length) {
      setStep((s) => s + 1);
    } else {
      addToast('Profile saved');
      navigate('/dashboard', { replace: true });
    }
  }

  async function handleSaveAndExit() {
    const saved = await persistCurrentStep();
    if (saved) {
      addToast('Progress saved');
      navigate('/dashboard');
    }
  }

  function toggleItem(list, setter, value, max) {
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else if (list.length < max) {
      setter([...list, value]);
    }
  }

  if (loading) {
    return <LoadingState label="Loading onboarding wizard" rows={3} />;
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
    <div className="max-w-[640px] mx-auto w-full flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="axora-small text-muted tabular-nums">
            Step {step} of {STEPS.length}
          </span>
          <h1 className="axora-h1 text-ink m-0">{STEPS[step - 1].title}</h1>
        </div>
        <button
          type="button"
          onClick={handleSaveAndExit}
          disabled={saving}
          className="axora-small text-ink underline cursor-pointer bg-transparent border-0 p-0"
        >
          Save and continue later
        </button>
      </div>

      {formError && <Banner variant="error">{formError}</Banner>}

      <Card className="p-6 flex flex-col gap-5">
        {step === 1 && (
          <>
            <Field label="Role" optional>
              {({ id }) => (
                <Select id={id} value={userType} onChange={(e) => setUserType(e.target.value)}>
                  <option value="">Select role</option>
                  {USER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {USER_TYPE_LABELS[t]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Headline" optional help="Up to 120 characters.">
              {({ id }) => (
                <Input
                  id={id}
                  maxLength={120}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Frontend developer focused on accessible web apps"
                />
              )}
            </Field>
            <Field label="Bio" optional help="Up to 1000 characters. Used for project text matching.">
              {({ id }) => (
                <Textarea
                  id={id}
                  maxLength={1000}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe the projects you enjoy building and how you like to collaborate."
                />
              )}
            </Field>
          </>
        )}

        {step === 2 && (
          <SkillSelect
            selected={selectedSkills}
            onChange={setSelectedSkills}
            max={30}
            label="Self-declared skills"
            help="Select at least 3 skills (up to 30) to complete your profile."
          />
        )}

        {step === 3 && (
          <div className="flex flex-col gap-6">
            <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
              <legend className="axora-label text-ink">
                Domain interests (choose 1 to 8) — {interests.length} selected
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DOMAINS.map((domain) => {
                  const checked = interests.includes(domain);
                  return (
                    <label
                      key={domain}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-control)] border cursor-pointer ${
                        checked ? 'bg-selected border-ink' : 'bg-surface border-line hover:bg-subtle'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(interests, setInterests, domain, 8)}
                        className="w-4 h-4 accent-[#111111]"
                      />
                      <span className="axora-body text-ink">{DOMAIN_LABELS[domain]}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
              <legend className="axora-label text-ink">
                Collaboration goals (optional, up to 6)
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {GOALS.map((goal) => {
                  const checked = goals.includes(goal);
                  return (
                    <label
                      key={goal}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-control)] border cursor-pointer ${
                        checked ? 'bg-selected border-ink' : 'bg-surface border-line hover:bg-subtle'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(goals, setGoals, goal, 6)}
                        className="w-4 h-4 accent-[#111111]"
                      />
                      <span className="axora-body text-ink">{GOAL_LABELS[goal]}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
        )}

        {step === 4 && (
          <>
            <Field label="Experience level">
              {({ id }) => (
                <Select
                  id={id}
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                >
                  <option value="">Select experience level</option>
                  {EXPERIENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {EXPERIENCE_LABELS[lvl]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <Field label="Weekly availability (hours)" help="Whole number from 1 to 80.">
              {({ id }) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  max={80}
                  step={1}
                  value={hoursPerWeek}
                  onChange={(e) => setHoursPerWeek(e.target.value)}
                  placeholder="10"
                />
              )}
            </Field>

            <Field label="Availability status">
              {({ id }) => (
                <Select
                  id={id}
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value)}
                >
                  {AVAILABILITIES.map((av) => (
                    <option key={av} value={av}>
                      {AVAILABILITY_LABELS[av]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}

        {step === 5 && (
          <>
            <Field label="GitHub URL" optional help="Must start with https://">
              {({ id }) => (
                <Input
                  id={id}
                  type="url"
                  value={github}
                  onChange={(e) => setGithub(e.target.value)}
                  placeholder="https://github.com/username"
                />
              )}
            </Field>

            <Field label="LinkedIn URL" optional help="Must start with https://">
              {({ id }) => (
                <Input
                  id={id}
                  type="url"
                  value={linkedin}
                  onChange={(e) => setLinkedin(e.target.value)}
                  placeholder="https://linkedin.com/in/username"
                />
              )}
            </Field>

            <Field label="Portfolio URL" optional help="Must start with https://">
              {({ id }) => (
                <Input
                  id={id}
                  type="url"
                  value={portfolio}
                  onChange={(e) => setPortfolio(e.target.value)}
                  placeholder="https://example.com"
                />
              )}
            </Field>

            <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDiscoverable}
                onChange={(e) => setIsDiscoverable(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#111111]"
              />
              <span className="axora-body text-ink">
                Show my profile in teammate recommendations when available
              </span>
            </label>
          </>
        )}

        <div className="flex items-center justify-between gap-3 pt-4 border-t border-line">
          {step > 1 ? (
            <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>
              Back
            </Button>
          ) : (
            <Link to="/dashboard" className="axora-small text-muted hover:text-ink">
              Skip for now
            </Link>
          )}

          <Button type="button" variant="primary" loading={saving} onClick={handleNext}>
            {step < STEPS.length ? 'Save and continue' : 'Finish profile'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
