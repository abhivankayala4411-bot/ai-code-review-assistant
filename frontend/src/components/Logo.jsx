import { Code2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export default function Logo({ dark = false, compact = false, className = '' }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-900/20">
        <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.4),transparent_45%)]" />
        <Code2 className="relative h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className={cn('block text-[17px] font-bold tracking-tight', dark ? 'text-white' : 'text-slate-950')}>
            CodeLens
          </span>
          <span className={cn('block text-[11px] font-medium', dark ? 'text-slate-400' : 'text-slate-500')}>
            AI code review assistant
          </span>
        </span>
      )}
    </div>
  );
}
