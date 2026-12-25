import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileText,
  Gauge,
  Info,
  ListChecks,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api, downloadExport, getErrorMessage } from '@/api/client';
import { CategoryBarChart, SeverityDoughnut } from '@/components/Charts';
import CodeViewer from '@/components/CodeViewer';
import ConfirmDialog from '@/components/ConfirmDialog';
import { AIFindingCard, SeverityBadge, StaticFindingCard } from '@/components/Findings';
import ScoreRing from '@/components/ScoreRing';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageLoader,
  ProgressBar,
  buttonClasses,
} from '@/components/ui';
import { CATEGORY_LABELS, aiStatusMeta, formatDate, pluralize, scoreClasses, scoreLabel } from '@/utils/format';
import { cn } from '@/utils/cn';

const SCORE_PARTS = [
  { key: 'quality_score', label: 'Code quality', hint: 'Pylint score', weight: 35, bar: 'bg-indigo-500' },
  { key: 'security_score', label: 'Security', hint: 'Bandit findings', weight: 30, bar: 'bg-orange-500' },
  { key: 'maintainability_score', label: 'Maintainability', hint: 'Radon MI', weight: 20, bar: 'bg-emerald-500' },
  { key: 'complexity_score', label: 'Complexity', hint: 'Radon CC', weight: 15, bar: 'bg-violet-500' },
];

const SEVERITY_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'high', label: 'High & critical' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
  { key: 'info', label: 'Info' },
];

const COMPLEXITY_GRADE_TONES = {
  A: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  B: 'bg-lime-50 text-lime-700 ring-lime-200',
  C: 'bg-amber-50 text-amber-700 ring-amber-200',
  D: 'bg-orange-50 text-orange-700 ring-orange-200',
  E: 'bg-rose-50 text-rose-700 ring-rose-200',
  F: 'bg-rose-100 text-rose-800 ring-rose-300',
};

function MetaDot() {
  return <span className="hidden text-slate-300 sm:inline">·</span>;
}

function MetricTile({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold tracking-tight text-slate-950">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

function OverviewPanel({ review, onOpenTab }) {
  const metrics = review.metrics || {};
  const counts = review.counts || {};
  const staticFindings = review.static_findings || [];
  const aiFindings = review.ai_findings || [];
  const allFindings = useMemo(() => [...staticFindings, ...aiFindings], [staticFindings, aiFindings]);
  const warnings = review.analysis_warnings || [];
  const complexityGrades = metrics.complexity_grades || {};
  const status = aiStatusMeta(review.ai_status);

  const tiles = [
    { label: 'Lines of code', value: metrics.loc ?? 0, hint: `${metrics.blank ?? 0} blank · ${metrics.comments ?? 0} comments` },
    { label: 'Source lines', value: metrics.sloc ?? 0, hint: 'Non-blank, non-comment' },
    { label: 'Logical lines', value: metrics.logical_lines ?? 0, hint: 'Statements counted by Radon' },
    { label: 'Functions', value: metrics.functions ?? 0, hint: pluralize(metrics.classes ?? 0, 'class', 'classes') },
    { label: 'Avg function length', value: Number(metrics.avg_function_length || 0).toFixed(1), hint: 'Lines per function' },
    { label: 'Max complexity', value: metrics.max_complexity ?? 0, hint: 'Highest function score' },
    { label: 'Avg complexity', value: Number(metrics.avg_complexity || 0).toFixed(1), hint: 'Across all functions' },
    { label: 'Maintainability', value: Number(metrics.maintainability_index || 0).toFixed(1), hint: 'Radon MI (0–100)' },
  ];

  return (
    <div className="space-y-6">
      {metrics.syntax_error && (
        <Alert tone="error" title="Python syntax error">
          The code could not be parsed, so every score is zero. Fix the syntax error shown in the findings and
          submit again. <span className="font-mono">{metrics.syntax_error}</span>
        </Alert>
      )}

      {warnings.length > 0 && (
        <Alert tone="warning" title="Analysis notes">
          <ul className="list-disc space-y-1 pl-4">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Score breakdown</h2>
              <p className="mt-0.5 text-sm text-slate-500">Deterministic scores from the static analyzers.</p>
            </div>
            <Badge tone="indigo">Weighted total</Badge>
          </div>
          <div className="space-y-5">
            {SCORE_PARTS.map((part) => {
              const value = review[part.key] ?? 0;
              const tone = scoreClasses(value);
              return (
                <div key={part.key}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-700">
                      {part.label}
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        {part.hint} · {part.weight}% weight
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={cn('rounded-md px-2 py-0.5 text-xs font-bold ring-1 ring-inset', tone.bg, tone.text, tone.ring)}>
                        {value}
                      </span>
                    </span>
                  </div>
                  <ProgressBar value={value} barClassName={part.bar} />
                </div>
              );
            })}
          </div>
          <p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
            Overall = 35% quality + 30% security + 20% maintainability + 15% complexity. AI findings are shown for
            context and never change these numbers.
          </p>
        </Card>

        <Card className="flex flex-col border-indigo-100 bg-gradient-to-br from-indigo-50/70 via-white to-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-sm shadow-indigo-500/25">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset', status.badge)}>
              {status.label}
            </span>
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">AI summary</h2>
          {review.ai_summary ? (
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{review.ai_summary}</p>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              No AI summary is available for this review. The static analysis results are unaffected.
            </p>
          )}
          {review.ai_model && (
            <p className="mt-3 truncate font-mono text-[11px] text-slate-400" title={review.ai_model}>
              Model: {review.ai_model}
            </p>
          )}
          {review.ai_status === 'mock' && (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
              Demo reviewer: findings come from a built-in pattern matcher, not an external LLM.
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2 pt-1">
            <Button variant="secondary" size="sm" icon={Sparkles} onClick={() => onOpenTab('ai')}>
              View AI findings
            </Button>
            {review.ai_error && review.ai_status !== 'unavailable' && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-700" title={review.ai_error}>
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                AI returned a partial response
              </span>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 sm:p-6 lg:col-span-2">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Code metrics</h2>
              <p className="mt-0.5 text-sm text-slate-500">Complexity and size signals from the AST and Radon.</p>
            </div>
            <Badge tone="slate">Python</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tiles.map((tile) => (
              <MetricTile key={tile.label} {...tile} />
            ))}
          </div>
          {Object.keys(complexityGrades).length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <span className="mr-1 text-xs font-medium text-slate-500">Complexity grades</span>
              {['A', 'B', 'C', 'D', 'E', 'F']
                .filter((grade) => complexityGrades[grade])
                .map((grade) => (
                  <span
                    key={grade}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                      COMPLEXITY_GRADE_TONES[grade] || COMPLEXITY_GRADE_TONES.A
                    )}
                  >
                    {grade}
                    <span className="font-normal opacity-75">× {complexityGrades[grade]}</span>
                  </span>
                ))}
              <span className="ml-auto text-[11px] text-slate-400">A ≤ 5 · B ≤ 10 · C ≤ 20 · D ≤ 30 · E ≤ 40 · F &gt; 40</span>
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-2">
            <h2 className="text-base font-semibold text-slate-900">Findings by severity</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {pluralize(counts.total_static ?? 0, 'static finding')} and {pluralize(counts.total_ai ?? 0, 'AI finding')}.
            </p>
          </div>
          <SeverityDoughnut counts={counts} />
        </Card>
      </div>

      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Findings by category</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Combined static and AI findings, grouped by category.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(CATEGORY_LABELS)
              .filter(([key]) => allFindings.some((finding) => finding.category === key))
              .map(([key, label]) => (
                <span key={key} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {label}
                </span>
              ))}
          </div>
        </div>
        <CategoryBarChart findings={allFindings} />
      </Card>
    </div>
  );
}

function AIPanel({ review }) {
  const findings = review.ai_findings || [];
  const status = aiStatusMeta(review.ai_status);

  return (
    <div className="space-y-5">
      {review.ai_status === 'mock' && (
        <Alert tone="info" title="Demo AI reviewer">
          These findings were produced by the built-in pattern-based reviewer, so no external AI provider was
          called. Set <span className="font-mono">LLM_MOCK=false</span> and configure your provider on the backend
          to enable a real model.
        </Alert>
      )}

      {review.ai_status === 'unavailable' && (
        <Alert tone="warning" title="AI review unavailable">
          {review.ai_error || 'The configured AI provider could not be reached.'} The deterministic static analysis
          and scores above are complete and unaffected.
        </Alert>
      )}

      {review.ai_truncated && (
        <Alert tone="info" title="Large submission">
          The code was truncated before being sent to the AI reviewer. Findings may not cover the entire file.
        </Alert>
      )}

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-sm shadow-indigo-500/25">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">AI review summary</h2>
              <p className="mt-0.5 text-sm text-slate-500">
                {pluralize(findings.length, 'context-aware finding')} with line references and suggested fixes.
              </p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset', status.badge)}>
              {status.label}
            </span>
            {review.ai_model && (
              <span className="max-w-[260px] truncate font-mono text-[11px] text-slate-400" title={review.ai_model}>
                {review.ai_model}
              </span>
            )}
          </div>
        </div>
        <p className="mt-4 whitespace-pre-wrap border-t border-slate-100 pt-4 text-sm leading-relaxed text-slate-600">
          {review.ai_summary || 'No summary was returned by the AI reviewer.'}
        </p>
      </Card>

      {findings.length === 0 ? (
        <Card>
          <EmptyState
            icon={review.ai_status === 'unavailable' ? ShieldAlert : CheckCircle2}
            title={review.ai_status === 'unavailable' ? 'No AI findings' : 'The AI reviewer found nothing else to flag'}
            description={
              review.ai_status === 'unavailable'
                ? 'AI review did not run for this submission. Check the static findings for issues detected by Pylint, Bandit and Radon.'
                : 'Beyond the static analysis results, the AI reviewer did not identify additional bugs, risks or refactoring opportunities.'
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {findings.map((finding, index) => (
            <AIFindingCard key={`${finding.title}-${index}`} finding={finding} index={index} />
          ))}
        </div>
      )}
    </div>
  );
}

function StaticPanel({ review, onJump }) {
  const findings = review.static_findings || [];
  const [severity, setSeverity] = useState('all');
  const [source, setSource] = useState('all');
  const [query, setQuery] = useState('');

  const sourceCounts = useMemo(() => {
    const result = {};
    for (const finding of findings) {
      result[finding.source] = (result[finding.source] || 0) + 1;
    }
    return result;
  }, [findings]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return findings.filter((finding) => {
      if (severity === 'high') {
        if (finding.severity !== 'high' && finding.severity !== 'critical') return false;
      } else if (severity !== 'all' && finding.severity !== severity) {
        return false;
      }
      if (source !== 'all' && finding.source !== source) return false;
      if (!needle) return true;
      return [finding.title, finding.message, finding.rule_id, finding.symbol]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [findings, severity, source, query]);

  const hasFilters = severity !== 'all' || source !== 'all' || query.trim() !== '';

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {SEVERITY_FILTERS.map((option) => {
              const active = severity === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setSeverity(option.key)}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition',
                    active
                      ? 'bg-slate-900 text-white ring-slate-900'
                      : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 hover:text-slate-900'
                  )}
                >
                  {option.label}
                </button>
              );
            })}
            <span className="ml-auto text-xs text-slate-500">
              Showing {filtered.length} of {findings.length}
            </span>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search findings by rule, message or symbol…"
                className="field-input pl-9"
                aria-label="Search static findings"
              />
            </div>
            <select
              value={source}
              onChange={(event) => setSource(event.target.value)}
              className="field-input sm:w-48"
              aria-label="Filter by tool"
            >
              <option value="all">All tools ({findings.length})</option>
              <option value="pylint">Pylint ({sourceCounts.pylint || 0})</option>
              <option value="bandit">Bandit ({sourceCounts.bandit || 0})</option>
              <option value="radon">Radon ({sourceCounts.radon || 0})</option>
            </select>
          </div>
        </div>
      </Card>

      {findings.length === 0 ? (
        <Card>
          <EmptyState
            icon={CheckCircle2}
            title="No static findings"
            description="Pylint, Bandit and Radon did not report any issues for this submission."
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Search}
            title="No findings match these filters"
            description="Try a different severity, tool or search term."
            action={
              hasFilters ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSeverity('all');
                    setSource('all');
                    setQuery('');
                  }}
                >
                  Clear filters
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((finding, index) => (
            <StaticFindingCard
              key={`${finding.source}-${finding.rule_id}-${finding.line}-${index}`}
              finding={finding}
              onJump={onJump}
            />
          ))}
        </div>
      )}

      <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        Pylint findings are capped at 200 per review. Bandit severities and Radon complexity grades are mapped to
        high, medium, low and info.
      </p>
    </div>
  );
}

function ReadmePanel({ readme, moduleName }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(readme || '');
      setCopied(true);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([readme || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${(moduleName || 'module').replace(/[^a-zA-Z0-9_-]/g, '_')}-README.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
          <h3 className="truncate text-sm font-semibold text-slate-900">README preview</h3>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-500/30"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-500/30"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download .md
          </button>
        </div>
      </div>
      <pre className="code-scroll max-h-[640px] overflow-auto bg-slate-950 p-4 font-mono text-[12.5px] leading-6 text-slate-200">
        {readme}
      </pre>
    </Card>
  );
}

function DocsPanel({ review }) {
  const docs = review.documentation || {};
  const classes = docs.classes || [];
  const functions = docs.functions || [];
  const moduleName = docs.module?.name || review.file_name?.replace(/\.py$/i, '') || 'submission';

  return (
    <div className="space-y-5">
      {!docs.available && (
        <Alert tone="warning" title="Documentation unavailable">
          {docs.error || 'Documentation could not be generated for this file.'} Documentation is generated from
          the parsed syntax tree, so it requires valid Python syntax.
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,430px)]">
        <div className="min-w-0 space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Module</p>
                <h2 className="truncate font-mono text-base font-semibold text-slate-950">{moduleName}</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                  {docs.module?.docstring || docs.module?.summary || 'No module docstring was found.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600">
                    {pluralize(classes.length, 'class', 'classes')}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600">
                    {pluralize(functions.length, 'function')}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {docs.available && classes.length === 0 && functions.length === 0 && (
            <Card>
              <EmptyState
                icon={FileCode2}
                title="No top-level definitions"
                description="No top-level classes or functions were found in this file, so there is nothing to outline."
              />
            </Card>
          )}

          {classes.map((cls) => (
            <Card key={`${cls.name}-${cls.line}`} className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Class</p>
                  <h3 className="mt-0.5 break-words font-mono text-base font-semibold text-slate-950">
                    {cls.name}
                    {cls.bases?.length > 0 && <span className="text-slate-400">({cls.bases.join(', ')})</span>}
                  </h3>
                </div>
                <Badge tone="slate">Line {cls.line}</Badge>
              </div>
              <div className="space-y-4 px-5 py-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{cls.summary}</p>
                {cls.docstring && cls.docstring !== cls.summary && (
                  <p className="whitespace-pre-wrap rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">
                    {cls.docstring}
                  </p>
                )}
                {cls.methods?.length > 0 && (
                  <div>
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Methods ({cls.methods.length})
                    </p>
                    <ul className="space-y-2">
                      {cls.methods.map((method) => (
                        <li key={`${method.name}-${method.line}`} className="rounded-xl border border-slate-200 px-4 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <code className="break-all font-mono text-[12.5px] font-medium text-indigo-700">
                              {method.signature}
                            </code>
                            <span className="text-[11px] text-slate-400">Line {method.line}</span>
                          </div>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{method.summary}</p>
                          {method.docstring && method.docstring !== method.summary && (
                            <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-500">
                              {method.docstring}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>
          ))}

          {functions.map((fn) => (
            <Card key={`${fn.name}-${fn.line}`} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700">
                    {fn.is_async ? 'async' : 'func'}
                  </span>
                  <div className="min-w-0">
                    <h3 className="break-words font-mono text-sm font-semibold text-slate-950">{fn.signature}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{fn.summary}</p>
                  </div>
                </div>
                <Badge tone="slate">Line {fn.line}</Badge>
              </div>
              {fn.docstring && fn.docstring !== fn.summary && (
                <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">
                  {fn.docstring}
                </p>
              )}
            </Card>
          ))}
        </div>

        <div className="min-w-0">
          <ReadmePanel readme={docs.readme || ''} moduleName={moduleName} />
        </div>
      </div>
    </div>
  );
}

export default function ReviewDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [focusLine, setFocusLine] = useState(null);
  const [exporting, setExporting] = useState('');
  const [exportError, setExportError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const contentRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/reviews/${id}`);
      setReview(response.data);
    } catch (err) {
      setReview(null);
      setError(getErrorMessage(err, 'Could not load this review.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setTab('overview');
    setFocusLine(null);
    setExportError('');
  }, [id]);

  const handleExport = async (format) => {
    setExporting(format);
    setExportError('');
    try {
      await downloadExport(id, format);
    } catch (err) {
      setExportError(getErrorMessage(err, 'The export could not be generated. Please try again.'));
    } finally {
      setExporting('');
    }
  };

  const handleJump = (line) => {
    setFocusLine(line);
    setTab('code');
    requestAnimationFrame(() => {
      if (contentRef.current && typeof contentRef.current.scrollIntoView === 'function') {
        contentRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/reviews/${id}`);
      setDeleteOpen(false);
      navigate('/history', { replace: true });
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Could not delete this review. Please try again.'));
      setDeleting(false);
    }
  };

  const openDelete = () => {
    setDeleteError('');
    setDeleteOpen(true);
  };

  const tabs = useMemo(() => {
    if (!review) return [];
    return [
      { id: 'overview', label: 'Overview', icon: Gauge },
      { id: 'ai', label: 'AI review', icon: Sparkles, count: review.counts?.total_ai ?? 0 },
      { id: 'static', label: 'Static findings', icon: ListChecks, count: review.counts?.total_static ?? 0 },
      { id: 'code', label: 'Source code', icon: Code2 },
      { id: 'docs', label: 'Documentation', icon: BookOpen },
    ];
  }, [review]);

  const exportButtonClass =
    'inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-60';

  return (
    <div>
      <Link
        to="/history"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 transition hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Review history
      </Link>

      {loading && <PageLoader label="Loading review…" />}

      {!loading && error && (
        <Alert
          tone="error"
          title="Review unavailable"
          action={
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={load}>
                Retry
              </Button>
            </div>
          }
        >
          {error}
        </Alert>
      )}

      {!loading && !error && review && (
        <>
          <Card className="overflow-hidden">
            <div className="relative overflow-hidden bg-slate-950 px-5 py-6 sm:px-7 sm:py-7">
              <div className="bg-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_75%)]" />
              <div className="pointer-events-none absolute -left-16 top-0 h-64 w-64 rounded-full bg-indigo-600/25 blur-3xl" />
              <div className="pointer-events-none absolute -right-10 bottom-0 h-64 w-64 rounded-full bg-violet-600/20 blur-3xl" />

              <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                  <div className="w-fit rounded-full bg-white p-2 shadow-xl shadow-black/20">
                    <ScoreRing score={review.overall_score} size={110} stroke={9} />
                  </div>

                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-indigo-300">Review report</p>
                    <h1 className="mt-1 break-words text-2xl font-bold tracking-tight text-white">
                      {review.project_name}
                    </h1>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                      <FileCode2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span className="break-all font-mono text-slate-300">{review.file_name}</span>
                      <MetaDot />
                      <span className="capitalize">{review.upload_type === 'upload' ? 'Uploaded file' : 'Pasted code'}</span>
                      <MetaDot />
                      <span>{formatDate(review.created_at)}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset',
                          scoreClasses(review.overall_score).bg,
                          scoreClasses(review.overall_score).text,
                          scoreClasses(review.overall_score).ring
                        )}
                      >
                        Grade {review.grade} · {scoreLabel(review.overall_score)}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                          aiStatusMeta(review.ai_status).badge
                        )}
                      >
                        {aiStatusMeta(review.ai_status).label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 ring-1 ring-inset ring-white/10">
                        <ShieldAlert className="h-3 w-3 text-orange-300" aria-hidden="true" />
                        {review.counts?.high ?? 0} high-risk
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 ring-1 ring-inset ring-white/10">
                        <ShieldCheck className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                        {review.counts?.total_static ?? 0} static · {review.counts?.total_ai ?? 0} AI
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col gap-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Export report</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { format: 'markdown', label: 'Markdown', icon: FileText },
                      { format: 'html', label: 'HTML', icon: Code2 },
                      { format: 'pdf', label: 'PDF', icon: Download },
                    ].map(({ format, label, icon: Icon }) => (
                      <button
                        key={format}
                        type="button"
                        onClick={() => handleExport(format)}
                        disabled={Boolean(exporting)}
                        className={exportButtonClass}
                      >
                        {exporting === format ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={openDelete}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {exportError && (
            <Alert tone="error" className="mt-4" title="Export failed">
              {exportError}
            </Alert>
          )}

          <div
            ref={contentRef}
            className="sticky top-[4.5rem] z-10 mt-6 scroll-mt-[4.75rem] lg:top-3 lg:scroll-mt-4"
          >
            <div className="card flex gap-1 overflow-x-auto p-1.5" role="tablist" aria-label="Review sections">
              {tabs.map(({ id: tabId, label, icon: Icon, count }) => {
                const active = tab === tabId;
                return (
                  <button
                    key={tabId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(tabId)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-indigo-500/40',
                      active ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    )}
                  >
                    <Icon className={cn('h-4 w-4', active ? 'text-indigo-300' : 'text-slate-400')} aria-hidden="true" />
                    {label}
                    {count != null && (
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                          active ? 'bg-white/15 text-white' : 'bg-slate-200/80 text-slate-600'
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div key={tab} className="mt-5 animate-fade-up">
            {tab === 'overview' && <OverviewPanel review={review} onOpenTab={setTab} />}
            {tab === 'ai' && <AIPanel review={review} />}
            {tab === 'static' && <StaticPanel review={review} onJump={handleJump} />}
            {tab === 'code' && (
              <div className="space-y-4">
                {focusLine != null && (
                  <Alert tone="info">
                    Highlighting line {focusLine} in the code below.
                  </Alert>
                )}
                <CodeViewer code={review.source_code} fileName={review.file_name} focusLine={focusLine} />
                <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-slate-500">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  This is the exact snapshot that was analyzed. Your code is parsed in an isolated process and is
                  never executed.
                </p>
              </div>
            )}
            {tab === 'docs' && <DocsPanel review={review} />}
          </div>

          {tab === 'overview' && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link to="/reviews/new" className={buttonClasses({ variant: 'secondary' })}>
                Review another file
              </Link>
              <Link to="/history" className={buttonClasses({ variant: 'ghost' })}>
                Back to history
              </Link>
            </div>
          )}

          <ConfirmDialog
            open={deleteOpen}
            title="Delete this review?"
            description={`“${review.project_name}” (${review.file_name}) and its report will be permanently removed. This cannot be undone.`}
            confirmLabel="Delete review"
            loading={deleting}
            error={deleteError}
            onConfirm={handleDelete}
            onClose={() => {
              if (deleting) return;
              setDeleteOpen(false);
              setDeleteError('');
            }}
          />
        </>
      )}
    </div>
  );
}
