import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Banner } from '../../components/Banner.jsx';
import { Button } from '../../components/Button.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Input, Select, Textarea } from '../../components/Field.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { SkillSelect } from '../../components/SkillSelect.jsx';
import { useToast } from '../../components/toastContext.js';
import {
  DOMAIN_LABELS,
  DOMAINS,
  EXPERIENCE_LABELS,
  PREFERRED_EXPERIENCES,
} from '../../constants/enums.js';
import { apiClient } from '../../lib/apiClient.js';

/**
 * Create (/projects/new) and Edit (/projects/:projectId/edit) project form per design.md §11.7.
 */
export function ProjectFormPage() {
  const { projectId } = useParams();
  const isEdit = Boolean(projectId);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [memberCount, setMemberCount] = useState(1);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [domain, setDomain] = useState('web');
  const [skills, setSkills] = useState([]);
  const [preferredExperience, setPreferredExperience] = useState('any');
  const [hoursPerWeek, setHoursPerWeek] = useState('8');
  const [teamSize, setTeamSize] = useState('4');
  const [isRecruiting, setIsRecruiting] = useState(true);

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isEdit) return undefined;
    let active = true;
    async function loadProject() {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await apiClient.get(`/projects/${projectId}`);
        if (!active) return;
        const p = res.data;
        if (p.viewer?.relation !== 'owner') {
          setLoadError({ message: 'Only the project owner can edit this project.' });
          return;
        }
        setTitle(p.title || '');
        setDescription(p.description || '');
        setDomain(p.domain || 'web');
        setSkills(p.requiredSkills || []);
        setPreferredExperience(p.preferredExperience || 'any');
        setHoursPerWeek(String(p.hoursPerWeek ?? 8));
        setTeamSize(String(p.teamSize ?? 4));
        setMemberCount(p.memberCount ?? 1);
        setIsRecruiting(Boolean(p.isRecruiting));
      } catch (err) {
        if (!active) return;
        setLoadError(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProject();
    return () => {
      active = false;
    };
  }, [isEdit, projectId]);

  function validateForm() {
    const errors = {};
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const hours = Number(hoursPerWeek);
    const size = Number(teamSize);

    if (trimmedTitle.length < 5 || trimmedTitle.length > 100) {
      errors.title = 'Enter a title between 5 and 100 characters.';
    }
    if (trimmedDesc.length < 30 || trimmedDesc.length > 3000) {
      errors.description = 'Enter a description between 30 and 3000 characters.';
    }
    if (!DOMAINS.includes(domain)) {
      errors.domain = 'Select a project domain.';
    }
    if (skills.length < 1 || skills.length > 15) {
      errors.requiredSkillIds = 'Select between 1 and 15 required skills.';
    }
    if (!Number.isInteger(hours) || hours < 1 || hours > 80) {
      errors.hoursPerWeek = 'Enter a whole number between 1 and 80 hours per week.';
    }
    if (!Number.isInteger(size) || size < 2 || size > 10) {
      errors.teamSize = 'Enter a team size between 2 and 10 members.';
    } else if (isEdit && size < memberCount) {
      errors.teamSize = `Team size cannot be smaller than the current member count (${memberCount}).`;
    }

    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    const errors = validateForm();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstKey = Object.keys(errors)[0];
      const targetEl = document.getElementById(`project-${firstKey}`);
      targetEl?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        domain,
        requiredSkillIds: skills.map((s) => s.id),
        preferredExperience,
        hoursPerWeek: Number(hoursPerWeek),
        teamSize: Number(teamSize),
      };
      if (isEdit) {
        payload.isRecruiting = isRecruiting;
        await apiClient.patch(`/projects/${projectId}`, payload);
        showToast({ message: 'Project updated', variant: 'success' });
        navigate(`/projects/${projectId}`);
      } else {
        const res = await apiClient.post('/projects', payload);
        showToast({ message: 'Project created', variant: 'success' });
        navigate(`/projects/${res.data.id}`);
      }
    } catch (err) {
      if (Array.isArray(err.details) && err.details.length > 0) {
        const mapped = {};
        for (const item of err.details) {
          if (item.field) mapped[item.field] = item.issue;
        }
        setFieldErrors(mapped);
      }
      setFormError(err.message || 'Could not save project. Check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-[640px]">
        <LoadingState count={3} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-[640px]">
        <ErrorState
          message={loadError.message || "We couldn't load this project."}
          requestId={loadError.requestId}
        />
      </div>
    );
  }

  return (
    <div className="max-w-[640px] flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="axora-h1 text-ink m-0">
          {isEdit ? 'Edit project' : 'Create a project'}
        </h1>
        <p className="axora-small text-muted m-0">
          Describe what you are building and the skills you need so teammates can find it.
        </p>
      </div>

      {formError && <Banner variant="error">{formError}</Banner>}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <Input
          id="project-title"
          label="Project title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={100}
          help="5 to 100 characters."
          error={fieldErrors.title}
        />

        <div className="flex flex-col gap-1">
          <Textarea
            id="project-description"
            label="Description"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={3000}
            help={`30 to 3000 characters. ${description.trim().length} of 3000 used.`}
            error={fieldErrors.description}
          />
        </div>

        <Select
          id="project-domain"
          label="Domain"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          error={fieldErrors.domain}
        >
          {DOMAINS.map((d) => (
            <option key={d} value={d}>
              {DOMAIN_LABELS[d] || d}
            </option>
          ))}
        </Select>

        <SkillSelect
          id="project-requiredSkillIds"
          label="Required skills"
          max={15}
          selected={skills}
          onChange={setSkills}
          help="Select 1 to 15 catalogue skills."
          error={fieldErrors.requiredSkillIds}
        />

        <Select
          id="project-preferredExperience"
          label="Preferred experience"
          value={preferredExperience}
          onChange={(e) => setPreferredExperience(e.target.value)}
        >
          {PREFERRED_EXPERIENCES.map((level) => (
            <option key={level} value={level}>
              {level === 'any' ? 'Any experience level' : EXPERIENCE_LABELS[level] || level}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            id="project-hoursPerWeek"
            label="Hours per week"
            type="number"
            min={1}
            max={80}
            value={hoursPerWeek}
            onChange={(e) => setHoursPerWeek(e.target.value)}
            help="Expected weekly commitment (1 to 80)."
            error={fieldErrors.hoursPerWeek}
          />

          <Input
            id="project-teamSize"
            label="Team size (includes you)"
            type="number"
            min={isEdit ? Math.max(2, memberCount) : 2}
            max={10}
            value={teamSize}
            onChange={(e) => setTeamSize(e.target.value)}
            help={
              isEdit
                ? `Between ${Math.max(2, memberCount)} and 10 members.`
                : 'Between 2 and 10 members, including you.'
            }
            error={fieldErrors.teamSize}
          />
        </div>

        {isEdit && (
          <div className="p-4 bg-surface border border-line rounded-[var(--radius-card)] flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <span className="axora-label text-ink">Recruiting new teammates</span>
              <span className="axora-small text-muted">
                When off, new join requests and invitations are paused. Existing ones can still be accepted.
              </span>
            </div>
            <label className="inline-flex items-center gap-2 axora-label text-ink cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={isRecruiting}
                onChange={(e) => setIsRecruiting(e.target.checked)}
                className="w-4 h-4 accent-[#434343]"
              />
              <span>{isRecruiting ? 'On' : 'Off'}</span>
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-line">
          <Link to={isEdit ? `/projects/${projectId}` : '/projects'} className="no-underline">
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </Link>
          <Button type="submit" variant="primary" loading={submitting}>
            {isEdit ? 'Save changes' : 'Create project'}
          </Button>
        </div>
      </form>
    </div>
  );
}
