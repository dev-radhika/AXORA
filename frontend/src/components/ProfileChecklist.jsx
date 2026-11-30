import { Check, Circle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from './Button.jsx';
import { Card } from './Card.jsx';

const CHECKLIST_ITEMS = [
  { key: 'skillIds', label: 'Add at least 3 skills' },
  { key: 'interests', label: 'Select at least 1 domain interest' },
  { key: 'experienceLevel', label: 'Choose your experience level' },
  { key: 'hoursPerWeek', label: 'Set your weekly availability hours' },
];

/**
 * Plain profile completeness checklist per docs/design.md §10.9.
 * Uses plain list + "N of 4 done" rather than progress bars or gamified rings.
 */
export function ProfileChecklist({ missingFields = [], showAction = true }) {
  const missingSet = new Set(missingFields);
  const doneCount = CHECKLIST_ITEMS.length - CHECKLIST_ITEMS.filter((item) => missingSet.has(item.key)).length;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="axora-h3 text-ink m-0">Complete your profile</h2>
          <p className="axora-small text-muted m-0">
            Finish these four items to join projects and appear in teammate recommendations.
          </p>
        </div>
        <span className="axora-label text-ink tabular-nums">
          {doneCount} of {CHECKLIST_ITEMS.length} done
        </span>
      </div>

      <ul className="list-none m-0 p-0 flex flex-col gap-2">
        {CHECKLIST_ITEMS.map((item) => {
          const isDone = !missingSet.has(item.key);
          return (
            <li key={item.key} className="flex items-center gap-2.5 axora-body">
              {isDone ? (
                <Check size={16} strokeWidth={2} aria-hidden="true" className="text-ink shrink-0" />
              ) : (
                <Circle size={16} strokeWidth={1.75} aria-hidden="true" className="text-muted shrink-0" />
              )}
              <span className={isDone ? 'text-muted line-through' : 'text-ink'}>{item.label}</span>
            </li>
          );
        })}
      </ul>

      {showAction && doneCount < CHECKLIST_ITEMS.length && (
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/onboarding" className="no-underline">
            <Button variant="primary" size="sm">
              Continue setup
            </Button>
          </Link>
          <Link to="/profile/edit" className="axora-small text-ink underline">
            Edit all fields
          </Link>
        </div>
      )}
    </Card>
  );
}
