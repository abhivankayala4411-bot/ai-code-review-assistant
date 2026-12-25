import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileCode2,
  FilePlus2,
  History as HistoryIcon,
  Loader2,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '@/api/client';
import ConfirmDialog from '@/components/ConfirmDialog';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  PageHeader,
  PageLoader,
  buttonClasses,
} from '@/components/ui';
import { aiStatusMeta, formatDate, scoreClasses } from '@/utils/format';
import { cn } from '@/utils/cn';

const PAGE_SIZE = 8;
const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'score_desc', label: 'Highest score' },
  { value: 'score_asc', label: 'Lowest score' },
];

function Dot() {
  return <span className="text-slate-300">·</span>;
}

function ScoreChip({ score, grade }) {
  const tone = scoreClasses(score);
  return (
    <span
      className={cn(
        'flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl ring-1 ring-inset',
        tone.bg,
        tone.ring
      )}
    >
      <span className={cn('text-base font-bold leading-none', tone.text)}>{score}</span>
      <span className={cn('mt-0.5 text-[10px] font-bold uppercase leading-none opacity-70', tone.text)}>
        {grade}
      </span>
    </span>
  );
}

export default function History() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [filters, setFilters] = useState(() => {
    const sort = searchParams.get('sort');
    return {
      search: searchParams.get('search') || '',
      project_id: searchParams.get('project_id') || '',
      min_score: searchParams.get('min_score') || '',
      max_score: searchParams.get('max_score') || '',
      sort: SORT_OPTIONS.some((option) => option.value === sort) ? sort : 'newest',
      page: Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1),
    };
  });
  const [searchInput, setSearchInput] = useState(filters.search);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [projects, setProjects] = useState([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');

  // Keep the URL in sync so filtered views can be bookmarked or shared.
  useEffect(() => {
    const next = new URLSearchParams();
    if (filters.search) next.set('search', filters.search);
    if (filters.project_id) next.set('project_id', filters.project_id);
    if (filters.min_score !== '') next.set('min_score', String(filters.min_score));
    if (filters.max_score !== '') next.set('max_score', String(filters.max_score));
    if (filters.sort !== 'newest') next.set('sort', filters.sort);
    if (filters.page > 1) next.set('page', String(filters.page));
    setSearchParams(next, { replace: true });
  }, [filters, setSearchParams]);

  // Debounce the search box before hitting the API.
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      setFilters((current) => (current.search === trimmed ? current : { ...current, search: trimmed, page: 1 }));
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadProjects = useCallback(async () => {
    try {
      const response = await api.get('/projects');
      setProjects(response.data);
    } catch {
      setProjects([]);
    } finally {
      setProjectsLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  // If the selected project was removed (for example after deleting its last review), clear it.
  useEffect(() => {
    if (!projectsLoaded) return;
    if (filters.project_id && !projects.some((project) => project.id === filters.project_id)) {
      setFilters((current) => ({ ...current, project_id: '', page: 1 }));
    }
  }, [projects, projectsLoaded, filters.project_id]);

  const minScore = useMemo(() => {
    if (filters.min_score === '') return null;
    const value = Number(filters.min_score);
    return Number.isFinite(value) ? value : null;
  }, [filters.min_score]);

  const maxScore = useMemo(() => {
    if (filters.max_score === '') return null;
    const value = Number(filters.max_score);
    return Number.isFinite(value) ? value : null;
  }, [filters.max_score]);

  const invalidRange = minScore != null && maxScore != null && minScore > maxScore;

  useEffect(() => {
    if (invalidRange) {
      setLoading(false);
      setError('Minimum score cannot be greater than maximum score.');
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError('');

    const params = { page: filters.page, page_size: PAGE_SIZE, sort: filters.sort };
    if (filters.search) params.search = filters.search;
    if (filters.project_id) params.project_id = filters.project_id;
    if (minScore != null) params.min_score = Math.round(minScore);
    if (maxScore != null) params.max_score = Math.round(maxScore);

    api
      .get('/reviews', { params })
      .then((response) => {
        if (cancelled) return;
        setData(response.data);
        if (response.data.pages > 0 && filters.page > response.data.pages) {
          setFilters((current) => ({ ...current, page: response.data.pages }));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setData(null);
        setError(getErrorMessage(err, 'Could not load your review history.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters.search, filters.project_id, filters.sort, filters.page, minScore, maxScore, invalidRange, refreshKey]);

  const hasFilters = Boolean(filters.search || filters.project_id || filters.min_score !== '' || filters.max_score !== '');

  const clearFilters = () => {
    setSearchInput('');
    setNotice('');
    setFilters({ search: '', project_id: '', min_score: '', max_score: '', sort: 'newest', page: 1 });
  };

  const handleScoreChange = (field) => (event) => {
    const raw = event.target.value;
    let next = raw;
    if (raw !== '') {
      const value = Number(raw);
      if (!Number.isFinite(value)) return;
      next = String(Math.max(0, Math.min(100, Math.round(value))));
    }
    setNotice('');
    setFilters((current) => ({ ...current, [field]: next, page: 1 }));
  };

  const updateFilter = (field) => (event) => {
    setNotice('');
    setFilters((current) => ({ ...current, [field]: event.target.value, page: 1 }));
  };

  const reload = () => {
    setRefreshKey((key) => key + 1);
    loadProjects();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const deletedCount = data?.items?.length ?? 0;
      await api.delete(`/reviews/${deleteTarget.id}`);
      setDeleteTarget(null);
      setNotice(`Deleted the review for “${deleteTarget.project_name}”.`);
      if (deletedCount <= 1 && filters.page > 1) {
        setFilters((current) => ({ ...current, page: current.page - 1 }));
      } else {
        reload();
      }
      loadProjects();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Could not delete this review. Please try again.'));
    } finally {
      setDeleting(false);
    }
  };

  const items = data?.items || [];
  const total = data?.total ?? 0;
  const pages = data?.pages ?? 0;
  const page = data?.page ?? filters.page;
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(total, page * PAGE_SIZE);

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Review history"
        description="Search, filter and revisit every Python review you have run. Reports stay reproducible because each one keeps its code snapshot."
        actions={
          <Link to="/reviews/new" className={buttonClasses()}>
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            New review
          </Link>
        }
      />

      <Card className="mb-5 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1.1fr)_120px_120px_auto]">
          <div>
            <label htmlFor="history-search" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="history-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Project or file name…"
                className="field-input pl-10"
              />
            </div>
          </div>

          <div>
            <label htmlFor="history-project" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Project
            </label>
            <select id="history-project" value={filters.project_id} onChange={updateFilter('project_id')} className="field-input">
              <option value="">All projects ({projects.length})</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name} ({project.review_count})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="history-min" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Min score
            </label>
            <input
              id="history-min"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={filters.min_score}
              onChange={handleScoreChange('min_score')}
              placeholder="0"
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="history-max" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Max score
            </label>
            <input
              id="history-max"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={filters.max_score}
              onChange={handleScoreChange('max_score')}
              placeholder="100"
              className="field-input"
            />
          </div>

          <div className="flex items-end">
            <Button variant="secondary" onClick={clearFilters} disabled={!hasFilters && filters.sort === 'newest'} className="h-[42px] w-full xl:w-auto">
              Clear
            </Button>
          </div>
        </div>
      </Card>

      {notice && (
        <Alert
          tone="success"
          className="mb-5"
          action={
            <button
              type="button"
              onClick={() => setNotice('')}
              className="rounded-lg p-1 text-emerald-700/70 transition hover:bg-emerald-100 hover:text-emerald-900"
              aria-label="Dismiss message"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          }
        >
          {notice}
        </Alert>
      )}

      {deleteError && !deleteTarget && (
        <Alert tone="error" className="mb-5" title="Delete failed">
          {deleteError}
        </Alert>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5">
            <HistoryIcon className="h-4 w-4 text-indigo-500" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Reviews</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {data && total > 0 ? `Showing ${rangeStart}–${rangeEnd} of ${total}` : 'All saved reviews'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Clear filters
              </button>
            )}
            <label htmlFor="history-sort" className="sr-only">
              Sort reviews
            </label>
            <select
              id="history-sort"
              value={filters.sort}
              onChange={updateFilter('sort')}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && !data && <PageLoader label="Loading reviews…" />}

        {error && !invalidRange && (
          <div className="p-5 sm:p-6">
            <Alert
              tone="error"
              title="History unavailable"
              action={
                <Button variant="secondary" size="sm" onClick={reload}>
                  Retry
                </Button>
              }
            >
              {error}
            </Alert>
          </div>
        )}

        {invalidRange && (
          <div className="p-5 sm:p-6">
            <Alert tone="error" title="Check your score range">
              {error}
            </Alert>
          </div>
        )}

        {!invalidRange && !error && data && (
          <>
            {loading && (
              <div className="flex items-center justify-center gap-2 border-b border-slate-100 bg-slate-50/60 py-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Updating results…
              </div>
            )}

            {items.length === 0 ? (
              total === 0 && !hasFilters ? (
                <EmptyState
                  icon={FileCode2}
                  title="No reviews yet"
                  description="Run your first review to start building a scored history of your Python code."
                  action={
                    <Link to="/reviews/new" className={buttonClasses()}>
                      <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                      Review your first file
                    </Link>
                  }
                />
              ) : (
                <EmptyState
                  icon={Search}
                  title="No reviews match these filters"
                  description="Try a broader search term, another project or a wider score range."
                  action={
                    <Button variant="secondary" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  }
                />
              )
            ) : (
              <ul className={cn('divide-y divide-slate-100 transition-opacity', loading && 'opacity-60')}>
                {items.map((review) => {
                  const status = aiStatusMeta(review.ai_status);
                  return (
                    <li
                      key={review.id}
                      className="group flex flex-col gap-4 px-5 py-4 transition hover:bg-slate-50/80 sm:px-6 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <ScoreChip score={review.overall_score} grade={review.grade} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/reviews/${review.id}`}
                              className="truncate text-sm font-semibold text-slate-900 transition hover:text-indigo-600"
                            >
                              {review.project_name}
                            </Link>
                            <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset', status.badge)}>
                              {status.label}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span className="max-w-[240px] truncate font-mono">{review.file_name}</span>
                            <Dot />
                            <span>{formatDate(review.created_at)}</span>
                            <Dot />
                            <span className="capitalize">{review.upload_type}</span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>
                              <span className="font-semibold text-orange-600">{review.counts.high}</span> high
                            </span>
                            <span>
                              <span className="font-semibold text-amber-600">{review.counts.medium}</span> medium
                            </span>
                            <span>
                              <span className="font-semibold text-sky-600">{review.counts.low}</span> low
                            </span>
                            <span className="text-slate-300">|</span>
                            <span>{review.counts.total_static} static</span>
                            <span>{review.counts.total_ai} AI</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 pl-[62px] lg:pl-0">
                        <Link
                          to={`/reviews/${review.id}`}
                          className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                        >
                          View report
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError('');
                            setDeleteTarget(review);
                          }}
                          className="icon-button hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Delete review for ${review.project_name}`}
                          title="Delete review"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {pages > 1 && (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:px-6">
                <p className="text-xs text-slate-500">
                  Page {page} of {pages} · {total} {total === 1 ? 'review' : 'reviews'}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilters((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
                    disabled={page <= 1}
                    className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </button>
                  <div className="hidden items-center gap-1 sm:flex">
                    {Array.from({ length: pages }, (_, index) => index + 1)
                      .filter((number) => number === 1 || number === pages || Math.abs(number - page) <= 1)
                      .map((number, index, list) => {
                        const previous = list[index - 1];
                        const gap = previous && number - previous > 1;
                        return (
                          <span key={number} className="flex items-center gap-1">
                            {gap && <span className="px-1 text-xs text-slate-400">…</span>}
                            <button
                              type="button"
                              onClick={() => setFilters((current) => ({ ...current, page: number }))}
                              aria-current={number === page ? 'page' : undefined}
                              className={cn(
                                'h-8 min-w-8 rounded-lg px-2 text-xs font-semibold transition',
                                number === page
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                              )}
                            >
                              {number}
                            </button>
                          </span>
                        );
                      })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilters((current) => ({ ...current, page: Math.min(pages, current.page + 1) }))}
                    disabled={page >= pages}
                    className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this review?"
        description={
          deleteTarget
            ? `“${deleteTarget.project_name}” (${deleteTarget.file_name}) and its report will be permanently removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete review"
        loading={deleting}
        error={deleteError}
        onConfirm={handleDelete}
        onClose={() => {
          if (deleting) return;
          setDeleteTarget(null);
          setDeleteError('');
        }}
      />
    </>
  );
}
