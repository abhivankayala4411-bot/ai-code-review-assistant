import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  FileCode2,
  FilePlus2,
  FolderKanban,
  Gauge,
  ShieldAlert,
  Sparkles,
  ScanSearch,
  Code2,
  ShieldCheck,
  LineChart,
} from 'lucide-react';
import { api, getErrorMessage } from '@/api/client';
import { ScoreTrendChart } from '@/components/Charts';
import { useAuth } from '@/context/AuthContext';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, PageLoader, ProgressBar, buttonClasses } from '@/components/ui';
import {
  aiStatusMeta,
  formatDate,
  gradeFor,
  scoreClasses,
  scoreLabel,
} from '@/utils/format';
import { cn } from '@/utils/cn';

const BREAKDOWN = [
  { key: 'quality', label: 'Code quality', hint: 'Pylint', bar: 'bg-indigo-500' },
  { key: 'security', label: 'Security', hint: 'Bandit', bar: 'bg-orange-500' },
  { key: 'maintainability', label: 'Maintainability', hint: 'Radon MI', bar: 'bg-emerald-500' },
  { key: 'complexity', label: 'Complexity', hint: 'Radon CC', bar: 'bg-violet-500' },
];

const STEPS = [
  {
    icon: FilePlus2,
    title: 'Submit Python code',
    text: 'Upload a .py file or paste a snippet. Nothing is executed.',
  },
  {
    icon: ScanSearch,
    title: 'Get the full picture',
    text: 'Pylint, Bandit and Radon scores plus an AI review and docs.',
  },
  {
    icon: LineChart,
    title: 'Track and export',
    text: 'Keep a scored history and export Markdown, HTML or PDF reports.',
  },
];

function StatCard({ icon: Icon, label, value, suffix, helper, accent = 'indigo' }) {
  const accents = {
    indigo: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    sky: 'bg-sky-50 text-sky-600',
    orange: 'bg-orange-50 text-orange-600',
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</p>
        <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl', accents[accent])}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-3xl font-bold tracking-tight text-slate-950">{value}</span>
        {suffix && <span className="text-xs font-medium text-slate-400">{suffix}</span>}
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{helper}</p>
    </Card>
  );
}

function WelcomeEmpty({ name }) {
  return (
    <>
      <Card className="overflow-hidden">
        <div className="relative overflow-hidden bg-slate-950 px-6 py-10 sm:px-10 sm:py-12">
          <div className="bg-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_75%)]" />
          <div className="pointer-events-none absolute -left-16 bottom-0 h-72 w-72 rounded-full bg-indigo-600/25 blur-3xl" />
          <div className="pointer-events-none absolute right-0 top-0 h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />

          <div className="relative flex flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-indigo-200">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Welcome{name ? `, ${name.split(' ')[0]}` : ''}
              </span>
              <h2 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Turn Python code into a clear action plan.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-400 sm:text-base">
                Run your first review to get deterministic quality, security and complexity scores — plus an AI
                reviewer that points to the exact lines worth improving.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link to="/reviews/new" className={buttonClasses({ variant: 'light' })}>
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  Review your first file
                </Link>
                <span className="text-xs text-slate-500">Python only · up to 200 KB</span>
              </div>
            </div>

            <div className="hidden w-72 shrink-0 rotate-1 rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-2xl backdrop-blur sm:block lg:rotate-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-slate-400">payments.py</span>
                <Badge tone="amber">Grade C</Badge>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-4 border-amber-400/70 text-xl font-bold text-white">
                  74
                </div>
                <div className="flex-1 space-y-2">
                  <div className="h-1.5 w-full rounded-full bg-white/10"><div className="h-full w-[72%] rounded-full bg-indigo-400" /></div>
                  <div className="h-1.5 w-[85%] rounded-full bg-white/10"><div className="h-full w-[60%] rounded-full bg-orange-400" /></div>
                  <div className="h-1.5 w-[70%] rounded-full bg-white/10"><div className="h-full w-[70%] rounded-full bg-emerald-400" /></div>
                </div>
              </div>
              <div className="mt-4 space-y-2 border-t border-white/10 pt-3 text-[11px] text-slate-300">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                  Use of <code className="font-mono text-orange-300">eval()</code> · line 12
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Security &amp; quality scored
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-px bg-slate-100 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, index) => (
            <div key={title} className="bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-slate-400">Step {index + 1}</span>
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/dashboard/summary');
      setSummary(response.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const averageScore = summary?.average_score ?? 0;
  const averageTone = scoreClasses(averageScore);

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Dashboard"
        description="A snapshot of your code quality, security posture and review history."
        actions={
          <Link to="/reviews/new" className={buttonClasses()}>
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            New review
          </Link>
        }
      />

      {loading && <PageLoader label="Loading your workspace…" />}

      {!loading && error && (
        <Alert
          tone="error"
          title="Dashboard unavailable"
          action={<Button variant="secondary" size="sm" onClick={load}>Retry</Button>}
        >
          {error}
        </Alert>
      )}

      {!loading && !error && summary && summary.total_reviews === 0 && <WelcomeEmpty name={user?.name} />}

      {!loading && !error && summary && summary.total_reviews > 0 && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Average score</p>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Gauge className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-bold tracking-tight text-slate-950">{averageScore}</span>
                <span className="text-xs font-medium text-slate-400">/ 100</span>
                <span className={cn('ml-1 rounded-md px-2 py-0.5 text-xs font-bold ring-1 ring-inset', averageTone.bg, averageTone.text, averageTone.ring)}>
                  {gradeFor(averageScore)}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{scoreLabel(averageScore)} across all reviews</p>
            </Card>
            <StatCard
              icon={FileCode2}
              label="Total reviews"
              value={summary.total_reviews}
              helper="Every saved review keeps its code snapshot and report."
              accent="sky"
            />
            <StatCard
              icon={FolderKanban}
              label="Projects"
              value={summary.total_projects}
              helper="Reviews with the same project name are grouped."
              accent="emerald"
            />
            <StatCard
              icon={ShieldAlert}
              label="High-risk findings"
              value={summary.high_risk_findings}
              helper="High and critical findings across all saved reviews."
              accent="orange"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="p-5 sm:p-6 lg:col-span-2">
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Score trend</h2>
                  <p className="mt-0.5 text-sm text-slate-500">Overall score across your last 10 reviews.</p>
                </div>
                <Badge tone="indigo">0–100 scale</Badge>
              </div>
              <ScoreTrendChart points={summary.score_trend} />
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-base font-semibold text-slate-900">Score breakdown</h2>
                <p className="mt-0.5 text-sm text-slate-500">Average component scores.</p>
              </div>
              <div className="space-y-5">
                {BREAKDOWN.map((item) => {
                  const value = summary.averages?.[item.key] ?? 0;
                  return (
                    <div key={item.key}>
                      <div className="mb-2 flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-700">
                          {item.label}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">{item.hint}</span>
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900">{value}</span>
                      </div>
                      <ProgressBar value={value} barClassName={item.bar} />
                    </div>
                  );
                })}
              </div>
              <p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
                Overall score = 35% quality + 30% security + 20% maintainability + 15% complexity.
              </p>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent reviews</h2>
                <p className="mt-0.5 text-sm text-slate-500">Your five latest submissions.</p>
              </div>
              <Link to="/history" className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 transition hover:text-indigo-500">
                View all
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            {summary.recent_reviews.length === 0 ? (
              <EmptyState icon={Code2} title="No reviews yet" description="Start a review to see it here." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {summary.recent_reviews.map((review) => {
                  const tone = scoreClasses(review.overall_score);
                  const status = aiStatusMeta(review.ai_status);
                  return (
                    <li key={review.id}>
                      <Link
                        to={`/reviews/${review.id}`}
                        className="group flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition group-hover:bg-indigo-50 group-hover:text-indigo-600">
                            <FileCode2 className="h-[18px] w-[18px]" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">{review.project_name}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                              <span className="truncate font-mono">{review.file_name}</span>
                              <span className="text-slate-300">·</span>
                              <span>{formatDate(review.created_at)}</span>
                              <span className="hidden text-slate-300 sm:inline">·</span>
                              <span className={cn('hidden rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset sm:inline-flex', status.badge)}>
                                {status.label}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3 pl-[54px] sm:pl-0">
                          <span className="text-xs text-slate-500">
                            <span className="font-semibold text-slate-700">{review.counts.high}</span> high
                          </span>
                          <span className={cn('inline-flex min-w-[48px] justify-center rounded-lg px-2.5 py-1 text-sm font-bold ring-1 ring-inset', tone.bg, tone.text, tone.ring)}>
                            {review.overall_score}
                          </span>
                          <span className="hidden w-14 text-xs font-medium text-slate-400 sm:inline">Grade {review.grade}</span>
                          <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" aria-hidden="true" />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
