import { CheckCircle2, Cpu, FileText, ShieldCheck, Sparkles } from 'lucide-react';
import Logo from '@/components/Logo';

const HIGHLIGHTS = [
  { icon: ShieldCheck, title: 'Security & quality checks', text: 'Pylint, Bandit and Radon run in an isolated process.' },
  { icon: Sparkles, title: 'AI-assisted review', text: 'Deep findings with line references and practical fixes.' },
  { icon: FileText, title: 'Reports that travel', text: 'Documentation and Markdown, HTML or PDF exports.' },
];

export default function AuthShell({ children }) {
  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-slate-950 lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_72%)]" />
        <div className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-indigo-600/25 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-0 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />

        <div className="relative">
          <Logo dark />
        </div>

        <div className="relative max-w-xl py-10">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-indigo-200 backdrop-blur">
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            Static analysis + AI, in one report
          </div>
          <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight text-white xl:text-5xl">
            Ship cleaner Python.
            <span className="block bg-gradient-to-r from-indigo-300 via-violet-300 to-sky-300 bg-clip-text text-transparent">
              Understand every line.
            </span>
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-400">
            Upload a file or paste a snippet. Get a scored, line-referenced review in seconds — with the reasoning behind it.
          </p>

          <ul className="mt-9 space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-indigo-300">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-100">{title}</span>
                  <span className="mt-0.5 block text-sm text-slate-400">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Latest review</p>
              <p className="mt-1 text-sm font-semibold text-white">payments/processor.py</p>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-bold text-emerald-400">92</span>
              <span className="text-xs text-slate-500">/ 100</span>
            </div>
          </div>
          <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Pylint, Bandit &amp; Radon completed
            </div>
            <div className="flex items-center gap-2 text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
              3 AI suggestions with line references
            </div>
          </div>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col px-5 py-8 sm:px-10 lg:overflow-y-auto lg:px-12 xl:px-20">
        <div className="mb-8 lg:hidden">
          <Logo />
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-md animate-fade-up">{children}</div>
        </div>
        <p className="mt-10 text-center text-xs text-slate-400 lg:text-left">
          Your code is parsed — never executed. Powered by Pylint, Bandit, Radon and an AI reviewer.
        </p>
      </main>
    </div>
  );
}
