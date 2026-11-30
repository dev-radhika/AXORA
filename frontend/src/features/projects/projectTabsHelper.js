/**
 * Builds role-specific project navigation tabs per design.md §8
 * for the modules implemented so far (Overview, Matches, Requests).
 * Board, Chat, and Reviews tabs will be added when those sprints are built.
 */
export function buildProjectTabs(projectId, relation) {
  const base = `/projects/${projectId}`;
  const tabs = [{ to: base, label: 'Overview', end: true }];

  if (relation === 'owner') {
    tabs.push(
      { to: `${base}/matches`, label: 'Matches' },
      { to: `${base}/requests`, label: 'Requests' }
    );
  }

  return tabs;
}
