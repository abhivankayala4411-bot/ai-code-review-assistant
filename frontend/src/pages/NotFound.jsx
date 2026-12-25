import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import Logo from '@/components/Logo';
import { buttonClasses } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-950 px-6 py-12 text-center">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_72%)]" />
      <div className="pointer-events-none absolute -left-20 top-1/4 h-72 w-72 rounded-full bg-indigo-600/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-1/4 h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />

      <div className="relative">
        <Logo dark className="justify-center" />
      </div>

      <div className="relative mt-10 w-full max-w-lg rounded-3xl border border-white/10 bg-white/[0.04] p-8 backdrop-blur sm:p-10">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-indigo-300">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-6 bg-gradient-to-r from-indigo-300 via-violet-300 to-sky-300 bg-clip-text text-6xl font-extrabold tracking-tight text-transparent">
          404
        </p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">This page wandered off</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
          The page you are looking for does not exist, or it may have been moved. Head back to your workspace to
          keep reviewing code.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link to="/dashboard" className={buttonClasses({ variant: 'light' })}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to dashboard
          </Link>
          <Link to="/history" className={buttonClasses({ variant: 'ghost-light' })}>
            Review history
          </Link>
        </div>
      </div>
    </div>
  );
}
