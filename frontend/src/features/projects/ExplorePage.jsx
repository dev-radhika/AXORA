import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { Input, Select } from '../../components/Field.jsx';
import { ProjectCard } from '../../components/ProjectCard.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { SkillSelect } from '../../components/SkillSelect.jsx';
import { DOMAIN_LABELS, DOMAINS } from '../../constants/enums.js';
import { apiClient } from '../../lib/apiClient.js';

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Open and in progress' },
  { value: 'open', label: 'Open only' },
  { value: 'in_progress', label: 'In progress only' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [selectedSkills, setSelectedSkills] = useState([]);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [projects, setProjects] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const q = searchParams.get('q') || '';
  const domain = searchParams.get('domain') || '';
  const status = searchParams.get('status') || '';
  const recruiting = searchParams.get('recruiting') === 'true';
  const sort = searchParams.get('sort') || 'newest';
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const skillIdsParam = searchParams.getAll('skillId').filter(Boolean);
  const skillKey = skillIdsParam.join(',');

  const activeFilterCount =
    (q ? 1 : 0) +
    (domain ? 1 : 0) +
    (status ? 1 : 0) +
    (recruiting ? 1 : 0) +
    skillIdsParam.length;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (domain) params.set('domain', domain);
        if (status) params.set('status', status);
        if (recruiting) params.set('recruiting', 'true');
        if (sort) params.set('sort', sort);
        params.set('page', String(page));
        params.set('limit', '20');
        for (const sid of skillIdsParam) {
          params.append('skillId', sid);
        }

        const res = await apiClient.get(`/projects?${params.toString()}`);
        if (!active) return;
        setProjects(res.data || []);
        setMeta(res.meta || { page, limit: 20, total: 0 });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, domain, status, recruiting, sort, page, skillKey, reloadTick]);

  function updateParams(mutator) {
    const next = new URLSearchParams(searchParams);
    mutator(next);
    next.set('page', '1');
    setSearchParams(next);
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    updateParams((next) => {
      const trimmed = searchInput.trim();
      if (trimmed) next.set('q', trimmed);
      else next.delete('q');
    });
  }

  function handleSkillsChange(nextSkills) {
    setSelectedSkills(nextSkills);
    updateParams((next) => {
      next.delete('skillId');
      for (const s of nextSkills) {
        next.append('skillId', s.id);
      }
    });
  }

  function handleClearFilters() {
    setSearchInput('');
    setSelectedSkills([]);
    setSearchParams(new URLSearchParams());
  }

  function goToPage(nextPage) {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(nextPage));
    setSearchParams(next);
  }

  const totalPages = Math.max(1, Math.ceil((meta.total || 0) / (meta.limit || 20)));

  const filterControls = (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Select
          id="explore-domain"
          label="Domain"
          value={domain}
          onChange={(e) =>
            updateParams((next) => {
              if (e.target.value) next.set('domain', e.target.value);
              else next.delete('domain');
            })
          }
        >
          <option value="">All domains</option>
          {DOMAINS.map((d) => (
            <option key={d} value={d}>
              {DOMAIN_LABELS[d] || d}
            </option>
          ))}
        </Select>

        <Select
          id="explore-status"
          label="Status"
          value={status}
          onChange={(e) =>
            updateParams((next) => {
              if (e.target.value) next.set('status', e.target.value);
              else next.delete('status');
            })
          }
        >
          {STATUS_FILTER_OPTIONS.map((opt) => (
            <option key={opt.value || 'default'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>

        <Select
          id="explore-sort"
          label="Sort"
          value={sort}
          onChange={(e) =>
            updateParams((next) => {
              next.set('sort', e.target.value);
            })
          }
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
        </Select>
      </div>

      <SkillSelect
        id="explore-skills"
        label="Required skills"
        optional
        max={5}
        selected={selectedSkills}
        onChange={handleSkillsChange}
      />

      <label className="inline-flex items-center gap-2 axora-label text-ink cursor-pointer self-start">
        <input
          type="checkbox"
          checked={recruiting}
          onChange={(e) =>
            updateParams((next) => {
              if (e.target.checked) next.set('recruiting', 'true');
              else next.delete('recruiting');
            })
          }
          className="w-4 h-4 accent-[#434343]"
        />
        <span>Recruiting only</span>
      </label>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="axora-h1 text-ink m-0">Explore projects</h1>
        <Link to="/projects/new" className="no-underline">
          <Button variant="primary">New project</Button>
        </Link>
      </div>

      {/* Search bar + mobile filter toggle */}
      <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
        <div className="flex-1">
          <Input
            id="explore-search"
            label="Search projects"
            type="search"
            placeholder="Search by title or description"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" variant="secondary">
            Search
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="md:hidden"
            onClick={() => setMobileFiltersOpen(true)}
          >
            <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </Button>
        </div>
      </form>

      {/* Desktop & tablet inline filters */}
      <div className="hidden md:block p-4 bg-surface border border-line rounded-[var(--radius-card)]">
        {filterControls}
      </div>

      {/* Mobile bottom sheet for filters */}
      {mobileFiltersOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex items-end">
          <div
            aria-hidden="true"
            onClick={() => setMobileFiltersOpen(false)}
            className="fixed inset-0 bg-overlay"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filter projects"
            className="relative z-40 w-full max-h-[85vh] overflow-y-auto bg-surface border-t border-line rounded-t-[var(--radius-card)] p-4 shadow-[var(--shadow-overlay)] flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="axora-h2 text-ink m-0">Filters</h2>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-[var(--radius-control)] text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer"
              >
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            {filterControls}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <Button type="button" variant="secondary" onClick={handleClearFilters}>
                Clear filters
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => setMobileFiltersOpen(false)}
              >
                Show results
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Result summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 axora-small text-muted">
        <span className="tabular-nums">
          {meta.total} {meta.total === 1 ? 'result' : 'results'}
        </span>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="axora-small text-ink underline bg-transparent border-0 p-0 cursor-pointer"
          >
            Clear filters
          </button>
        )}
      </div>

      {loading ? (
        <LoadingState count={3} />
      ) : error ? (
        <ErrorState
          message={error.message || "We couldn't load projects."}
          requestId={error.requestId}
          onRetry={() => setReloadTick((t) => t + 1)}
        />
      ) : projects.length === 0 ? (
        activeFilterCount > 0 ? (
          <EmptyState
            heading="No projects match these filters"
            description="Try removing a filter or searching with different keywords."
            action={
              <Button type="button" variant="secondary" onClick={handleClearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            heading="No projects yet"
            description="Create the first project to start finding teammates."
            action={
              <Link to="/projects/new" className="no-underline">
                <Button variant="primary">Create your first project</Button>
              </Link>
            }
          />
        )
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="flex items-center justify-between gap-4 pt-2"
            >
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
              >
                <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Previous</span>
              </Button>
              <span className="axora-small text-muted tabular-nums">
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
              >
                <span>Next</span>
                <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
