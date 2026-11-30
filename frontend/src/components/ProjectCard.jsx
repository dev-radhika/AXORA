import { Link } from 'react-router-dom';
import { DOMAIN_LABELS, EXPERIENCE_LABELS } from '../constants/enums.js';
import { Card } from './Card.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { Tag } from './Tag.jsx';

const MAX_VISIBLE_SKILLS = 6;

function formatPreferredExperience(pref) {
  if (!pref || pref === 'any') return 'Any experience';
  return `${EXPERIENCE_LABELS[pref] || pref} experience`;
}

/**
 * Project card per design.md §10.2.
 * Title is the link; card gets control border on hover. No nested card links.
 */
export function ProjectCard({ project, showMatchScore = false }) {
  const skills = project.requiredSkills || [];
  const visibleSkills = skills.slice(0, MAX_VISIBLE_SKILLS);
  const hiddenCount = Math.max(0, skills.length - MAX_VISIBLE_SKILLS);
  const domainLabel = DOMAIN_LABELS[project.domain] || project.domain;

  return (
    <Card interactive className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/projects/${project.id}`}
              className="axora-h3 text-ink underline decoration-line hover:decoration-ink break-words"
            >
              {project.title}
            </Link>
            <StatusBadge status={project.status} />
            {!project.isRecruiting &&
              (project.status === 'open' || project.status === 'in_progress') && (
                <span className="axora-small text-muted">Not recruiting</span>
              )}
          </div>
          <p className="axora-body text-muted m-0 line-clamp-2 break-words">
            {project.description}
          </p>
        </div>

        {showMatchScore && typeof project.matchScore === 'number' && (
          <div className="shrink-0 text-right flex flex-col items-end">
            <span className="axora-score text-ink">{project.matchScore}</span>
            <span className="axora-small text-muted">match score</span>
          </div>
        )}
      </div>

      {visibleSkills.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleSkills.map((skill) => (
            <Tag key={skill.id || skill.name}>{skill.name}</Tag>
          ))}
          {hiddenCount > 0 && (
            <span className="axora-small text-muted">+{hiddenCount} more</span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 axora-small text-muted">
        <span>{domainLabel}</span>
        <span aria-hidden="true">·</span>
        <span>
          {project.memberCount} of {project.teamSize} members
        </span>
        <span aria-hidden="true">·</span>
        <span>{project.hoursPerWeek} h/week</span>
        <span aria-hidden="true">·</span>
        <span>{formatPreferredExperience(project.preferredExperience)}</span>
      </div>
    </Card>
  );
}
