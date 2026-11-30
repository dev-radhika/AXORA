import { useEffect, useId, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { apiClient } from '../lib/apiClient.js';
import { Button } from './Button.jsx';
import { Tag } from './Tag.jsx';
import { useToast } from './toastContext.js';

export function SkillSelect({
  selected = [],
  onChange,
  max = 30,
  label = 'Skills',
  help = 'Choose at least 3 skills from the catalogue. Skills are self-declared.',
  error,
  disabled = false,
}) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef(null);
  const { addToast } = useToast();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [requestingSkill, setRequestingSkill] = useState(false);
  const [requestNotice, setRequestNotice] = useState('');
  const [searchError, setSearchError] = useState('');

  const selectedIds = new Set(selected.map((s) => s.id));
  const atLimit = selected.length >= max;

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setSearchError('');
      try {
        const params = new URLSearchParams({ limit: '12' });
        if (query.trim()) {
          params.set('q', query.trim());
        }
        const res = await apiClient.get(`/skills?${params.toString()}`);
        if (!cancelled) {
          const items = (res?.data || []).filter((skill) => !selectedIds.has(skill.id));
          setResults(items);
          setActiveIndex(items.length > 0 ? 0 : -1);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchError(err?.message || 'Could not load skills.');
          setResults([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open, selected.length]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function addSkill(skill) {
    if (atLimit || selectedIds.has(skill.id)) return;
    onChange([...selected, skill]);
    setQuery('');
    setRequestNotice('');
    setResults((prev) => prev.filter((item) => item.id !== skill.id));
    setActiveIndex(0);
  }

  function removeSkill(skillId) {
    onChange(selected.filter((item) => item.id !== skillId));
  }

  function handleKeyDown(event) {
    if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : -1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : -1
      );
    } else if (event.key === 'Enter' && open && activeIndex >= 0 && results[activeIndex]) {
      event.preventDefault();
      addSkill(results[activeIndex]);
    }
  }

  async function handleRequestMissingSkill() {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setRequestingSkill(true);
    setRequestNotice('');
    try {
      await apiClient.post('/reports', {
        targetType: 'skill_request',
        reason: 'other',
        details: `Requested missing skill: ${trimmed}`,
      });
      setRequestNotice(`Skill request submitted for "${trimmed}".`);
      addToast(`Requested skill: ${trimmed}`);
      setQuery('');
      setOpen(false);
    } catch (err) {
      setRequestNotice(err?.message || 'Could not submit skill request right now.');
    } finally {
      setRequestingSkill(false);
    }
  }

  return (
    <div ref={containerRef} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="axora-label text-ink">
          {label}
        </label>
        <span className="axora-small text-muted tabular-nums">
          {selected.length} of {max}
        </span>
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Selected skills">
          {selected.map((skill) => (
            <Tag
              key={skill.id}
              onRemove={disabled ? undefined : () => removeSkill(skill.id)}
              removeLabel={`Remove ${skill.name}`}
            >
              {skill.name}
            </Tag>
          ))}
        </div>
      )}

      <div className="relative">
        <Search
          size={16}
          strokeWidth={1.75}
          aria-hidden="true"
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && activeIndex >= 0 && results[activeIndex]
              ? `${listboxId}-opt-${results[activeIndex].id}`
              : undefined
          }
          disabled={disabled || atLimit}
          value={query}
          placeholder={
            atLimit
              ? `Maximum of ${max} skills selected`
              : 'Search skills (for example JS, Python, Figma, C++)'
          }
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full h-10 pl-9 pr-3 bg-surface text-ink placeholder:text-muted rounded-[var(--radius-control)] border text-[16px] md:text-[15px] disabled:bg-sidebar disabled:text-muted disabled:border-dashed ${
            error ? 'border-danger' : 'border-control'
          }`}
        />

        {open && !atLimit && (
          <div
            id={listboxId}
            role="listbox"
            aria-label="Skill suggestions"
            className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto bg-surface border border-line rounded-[var(--radius-card)] shadow-[var(--shadow-overlay)] p-1"
          >
            {loading ? (
              <div className="px-3 py-2 axora-small text-muted">Searching catalogue...</div>
            ) : searchError ? (
              <div className="px-3 py-2 axora-small text-danger">{searchError}</div>
            ) : results.length > 0 ? (
              results.map((skill, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={skill.id}
                    id={`${listboxId}-opt-${skill.id}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => addSkill(skill)}
                    className={`w-full text-left px-3 py-2 rounded-[var(--radius-control)] flex items-center justify-between gap-2 cursor-pointer ${
                      isActive ? 'bg-selected text-ink font-medium' : 'text-ink hover:bg-subtle'
                    }`}
                  >
                    <span className="axora-body">{skill.name}</span>
                    {skill.aliases?.length > 0 && (
                      <span className="axora-small text-muted truncate">
                        {skill.aliases.slice(0, 3).join(', ')}
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="p-2 flex flex-col gap-2">
                <span className="axora-small text-muted px-1">
                  {query.trim()
                    ? `No catalogue skill matched "${query.trim()}".`
                    : 'Type to search the skill catalogue.'}
                </span>
                {query.trim().length >= 2 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={requestingSkill}
                    onClick={handleRequestMissingSkill}
                    className="self-start"
                  >
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                    Request this skill
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {help && <p className="axora-small text-muted m-0">{help}</p>}
      {requestNotice && <p className="axora-small text-ink m-0">{requestNotice}</p>}
      {error && (
        <p role="alert" className="axora-small text-danger m-0">
          {error}
        </p>
      )}
    </div>
  );
}
