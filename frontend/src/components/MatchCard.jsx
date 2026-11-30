import { useState } from 'react';
import { ChevronDown, ChevronUp, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar } from './Avatar.jsx';
import { Button } from './Button.jsx';
import { Card } from './Card.jsx';
import { Tag } from './Tag.jsx';

const MAX_VISIBLE_SKILLS = 6;

const INVITABLE_RELATIONS = new Set([
  'none',
  'withdrawn',
  'left',
  'declined',
  'cancelled',
  'rejected',
  'removed',
]);

export function ScoreBreakdown({
  breakdown,
  matchedCount,
  totalRequired,
  engine = 'nlp',
}) {
  const isBasic = engine === 'basic';
  const rows = [
    {
      label: 'Required skills',
      valueText: `${matchedCount} of ${totalRequired} matched`,
      ratio: Number(breakdown?.skill ?? 0),
      weight: isBasic ? null : '45%',
    },
    {
      label: 'Profile text similarity',
      valueText: isBasic || breakdown?.text === null ? 'Not available' : String(Math.round(Number(breakdown.text) * 100)),
      ratio: isBasic || breakdown?.text === null ? 0 : Number(breakdown.text),
      weight: isBasic ? null : '20%',
    },
    {
      label: 'Interest in this domain',
      valueText: Number(breakdown?.interest ?? 0) >= 1 ? 'Yes' : 'No',
      ratio: Number(breakdown?.interest ?? 0),
      weight: isBasic ? null : '15%',
    },
    {
      label: 'Experience fit',
      valueText: String(Math.round(Number(breakdown?.experience ?? 0) * 100)),
      ratio: Number(breakdown?.experience ?? 0),
      weight: isBasic ? null : '10%',
    },
    {
      label: 'Weekly availability',
      valueText: String(Math.round(Number(breakdown?.availability ?? 0) * 100)),
      ratio: Number(breakdown?.availability ?? 0),
      weight: isBasic ? null : '10%',
    },
  ];

  return (
    <div className="mt-3 pt-3 border-t border-line flex flex-col gap-2.5">
      {rows.map((row) => {
        const pct = Math.max(0, Math.min(100, Math.round(row.ratio * 100)));
        return (
          <div key={row.label} className="grid grid-cols-1 sm:grid-cols-[180px_1fr_auto] items-center gap-2">
            <span className="axora-small text-ink">{row.label}</span>
            <div className="flex items-center gap-3 min-w-0">
              <div
                aria-hidden="true"
                className="flex-1 h-[5px] bg-subtle rounded-[2px] overflow-hidden"
              >
                <div
                  className="h-full bg-muted"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="axora-small text-muted tabular-nums shrink-0">
                {row.valueText}
              </span>
            </div>
            {row.weight && (
              <span className="axora-small text-muted tabular-nums sm:text-right">
                {row.weight}
              </span>
            )}
          </div>
        );
      })}
      {isBasic && (
        <p className="axora-small text-muted m-0">
          Basic ranking adjusts the remaining factors.
        </p>
      )}
    </div>
  );
}

/**
 * Candidate match card per design.md §10.1.
 * Score is always labelled "match score" (never "%" or "chance of success").
 */
export function MatchCard({
  match,
  engine = 'nlp',
  onInvite,
  onWithdraw,
  onAccept,
  onReject,
  actionBusyId = null,
}) {
  const [expanded, setExpanded] = useState(false);

  const user = match.user || {};
  const matched = match.matchedSkills || [];
  const missing = match.missingSkills || [];
  const totalRequired = matched.length + missing.length;
  const visibleMatched = matched.slice(0, MAX_VISIBLE_SKILLS);
  const hiddenMatched = Math.max(0, matched.length - MAX_VISIBLE_SKILLS);
  const visibleMissing = missing.slice(0, MAX_VISIBLE_SKILLS);
  const hiddenMissing = Math.max(0, missing.length - MAX_VISIBLE_SKILLS);
  const scorePct = Math.max(0, Math.min(100, Number(match.matchScore ?? 0)));
  const isBusy = actionBusyId === user.id || actionBusyId === match.membershipId;

  const reputationCount = user.reputation?.count ?? 0;
  const reputationScore = user.reputation?.score;

  const relation = match.relation || 'none';

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <Avatar name={user.name} size={32} />
          <div className="min-w-0 flex flex-col gap-0.5">
            <Link
              to={`/users/${user.id}`}
              className="axora-h3 text-ink underline decoration-line hover:decoration-ink break-words"
            >
              {user.name}
            </Link>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 axora-small text-muted">
              {user.headline && <span className="break-words">{user.headline}</span>}
              {user.headline && <span aria-hidden="true">·</span>}
              {reputationCount > 0 && reputationScore !== null ? (
                <span className="inline-flex items-center gap-1 text-ink">
                  <Star size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span className="tabular-nums">
                    {Number(reputationScore).toFixed(1)} · {reputationCount}{' '}
                    {reputationCount === 1 ? 'review' : 'reviews'}
                  </span>
                </span>
              ) : (
                <span>New</span>
              )}
              {(relation === 'declined' || relation === 'rejected') && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{relation === 'declined' ? 'Previously declined' : 'Previously rejected'}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0 text-right flex flex-col items-end">
          <span className="axora-score text-ink">{match.matchScore}</span>
          <span className="axora-small text-muted">match score</span>
        </div>
      </div>

      {/* Decorative neutral bar; number & label carry meaning (design.md §15) */}
      <div aria-hidden="true" className="w-full h-[5px] bg-subtle rounded-[2px] overflow-hidden">
        <div className="h-full bg-muted" style={{ width: `${scorePct}%` }} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {visibleMatched.map((skill) => (
          <Tag key={skill.id || skill.name}>{skill.name}</Tag>
        ))}
        {hiddenMatched > 0 && (
          <span className="axora-small text-muted">+{hiddenMatched} more</span>
        )}

        {missing.length === 0 ? (
          <span className="axora-small text-muted ml-1">No missing skills</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 ml-1">
            <span className="axora-small text-muted">Missing:</span>
            {visibleMissing.map((skill) => (
              <Tag key={skill.id || skill.name} variant="missing">
                {skill.name}
              </Tag>
            ))}
            {hiddenMissing > 0 && (
              <span className="axora-small text-muted">+{hiddenMissing} more</span>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 axora-label text-ink bg-transparent border-0 p-0 cursor-pointer hover:underline self-start"
        >
          <span>Why this match?</span>
          {expanded ? (
            <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <Link to={`/users/${user.id}`} className="no-underline">
            <Button variant="secondary" size="sm" className="w-full sm:w-auto">
              View profile
            </Button>
          </Link>

          {INVITABLE_RELATIONS.has(relation) && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={isBusy}
              onClick={() => onInvite?.(match)}
              className="w-full sm:w-auto"
            >
              Invite
            </Button>
          )}

          {relation === 'invited' && (
            <>
              <span className="axora-small text-muted px-1">Invited</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={isBusy}
                onClick={() => onWithdraw?.(match.membershipId)}
                className="w-full sm:w-auto"
              >
                Withdraw
              </Button>
            </>
          )}

          {relation === 'requested' && (
            <>
              <span className="axora-small text-muted px-1">Requested to join</span>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={isBusy}
                onClick={() => onAccept?.(match.membershipId)}
                className="w-full sm:w-auto"
              >
                Accept
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => onReject?.(match.membershipId)}
                className="w-full sm:w-auto"
              >
                Reject
              </Button>
            </>
          )}

          {(relation === 'active' || relation === 'owner') && (
            <span className="axora-small text-muted px-2">Member</span>
          )}
        </div>
      </div>

      {expanded && (
        <ScoreBreakdown
          breakdown={match.breakdown}
          matchedCount={matched.length}
          totalRequired={totalRequired}
          engine={engine}
        />
      )}
    </Card>
  );
}
