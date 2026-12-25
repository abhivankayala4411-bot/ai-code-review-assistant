import { ArrowUpRight, Lightbulb, Sparkles } from 'lucide-react';
import {
  CATEGORY_LABELS,
  SEVERITY_META,
  SOURCE_LABELS,
  formatLineRange,
} from '@/utils/format';
import { cn } from '@/utils/cn';

export function SeverityBadge({ severity, className = '' }) {
  const meta = SEVERITY_META[severity] || SEVERITY_META.info;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        meta.badge,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

function JumpButton({ line, onJump }) {
  if (!line || !onJump) return null;
  return (
    <button
      type="button"
      onClick={() => onJump(line)}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 hover:text-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500/30"
      aria-label={`Jump to line ${line} in the source code`}
    >
      Line {line}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

export function StaticFindingCard({ finding, onJump }) {
  const meta = SEVERITY_META[finding.severity] || SEVERITY_META.info;
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-soft sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: meta.hex }} aria-hidden="true" />
          <div className="min-w-0">
            <h4 className="text-sm font-semibold leading-snug text-slate-900">{finding.title}</h4>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">
                {SOURCE_LABELS[finding.source] || finding.source}
              </span>
              {finding.rule_id && <span className="font-mono">{finding.rule_id}</span>}
              {finding.line != null && <span>Line {finding.line}</span>}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <SeverityBadge severity={finding.severity} />
          <JumpButton line={finding.line} onJump={onJump} />
        </div>
      </div>
      <p className="mt-3 pl-5 text-sm leading-relaxed text-slate-600">{finding.message}</p>
    </article>
  );
}

export function AIFindingCard({ finding, index = 0, onJump }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-sm shadow-indigo-500/25">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold leading-snug text-slate-900">
              {index + 1}. {finding.title}
            </h4>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
              <span className="rounded-md bg-violet-50 px-1.5 py-0.5 font-semibold text-violet-700">
                {CATEGORY_LABELS[finding.category] || finding.category}
              </span>
              <span>{formatLineRange(finding.line_start, finding.line_end)}</span>
              <span>·</span>
              <span>{finding.confidence} confidence</span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <SeverityBadge severity={finding.severity} />
          <JumpButton line={finding.line_start} onJump={onJump} />
        </div>
      </div>
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Why it matters</p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{finding.explanation}</p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
            Suggested fix
          </p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-emerald-950/80">{finding.suggestion}</p>
        </div>
      </div>
    </article>
  );
}
