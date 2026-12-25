import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export default function CodeViewer({ code = '', fileName = 'submission.py', focusLine = null, highlightLines = [] }) {
  const [copied, setCopied] = useState(false);
  const containerRef = useRef(null);
  const timerRef = useRef(null);
  const lines = useMemo(() => String(code).split('\n'), [code]);
  const highlightSet = useMemo(() => new Set(highlightLines.filter(Boolean)), [highlightLines]);

  useEffect(() => {
    if (!focusLine || !containerRef.current) return;
    const row = containerRef.current.querySelector(`[data-line="${focusLine}"]`);
    if (row && typeof row.scrollIntoView === 'function') {
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [focusLine, code]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-soft">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/80 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5 text-xs text-slate-300">
          <FileCode2 className="h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />
          <span className="truncate font-mono font-medium">{fileName}</span>
          <span className="hidden shrink-0 text-slate-600 sm:inline">·</span>
          <span className="hidden shrink-0 text-slate-500 sm:inline">{lines.length} lines</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-white/5 hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy code'}
        </button>
      </div>
      <div ref={containerRef} className="code-scroll max-h-[620px] overflow-auto font-mono text-[13px] leading-6">
        {lines.map((line, index) => {
          const lineNumber = index + 1;
          const isFocus = focusLine === lineNumber;
          const isHighlighted = isFocus || highlightSet.has(lineNumber);
          return (
            <div
              key={lineNumber}
              data-line={lineNumber}
              className={cn(
                'flex min-w-max',
                isFocus ? 'bg-amber-400/20' : isHighlighted ? 'bg-amber-400/[0.07]' : 'hover:bg-white/[0.03]'
              )}
            >
              <span
                className={cn(
                  'sticky left-0 w-14 shrink-0 select-none border-r border-slate-800/80 bg-slate-950 px-3 text-right',
                  isHighlighted ? 'text-amber-300' : 'text-slate-600'
                )}
              >
                {lineNumber}
              </span>
              <code className="whitespace-pre px-4 text-slate-200">{line || ' '}</code>
            </div>
          );
        })}
      </div>
    </div>
  );
}
