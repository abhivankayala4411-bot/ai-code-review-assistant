import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  FileCode2,
  FileText,
  Gauge,
  Info,
  Layers,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '@/api/client';
import { Alert, Button, Card, PageHeader } from '@/components/ui';
import { MAX_UPLOAD_BYTES, formatBytes } from '@/utils/format';
import { cn } from '@/utils/cn';

const SAMPLE_CODE = `import os


def process_payment(user_input, amount):
    """Process a payment request."""
    value = eval(user_input)
    try:
        if amount > 0:
            if amount > 1000:
                return value * 2
            else:
                return value + amount
    except:
        return None
`;

const STAGES = [
  { label: 'Validating your submission', hint: 'Checking file type, size and encoding' },
  { label: 'Running static analysis', hint: 'Pylint, Bandit and Radon are inspecting the code' },
  { label: 'Asking the AI reviewer', hint: 'Looking for deeper bugs, risks and refactoring ideas' },
  { label: 'Generating documentation and scores', hint: 'Saving your report and exports' },
];

const ANALYSIS_PIPELINE = [
  { icon: Gauge, title: 'Pylint', text: 'Code quality, conventions and maintainability signals.', tone: 'bg-indigo-50 text-indigo-600' },
  { icon: ShieldCheck, title: 'Bandit', text: 'Security issues scored by severity, with line references.', tone: 'bg-orange-50 text-orange-600' },
  { icon: Layers, title: 'Radon', text: 'Cyclomatic complexity, maintainability index and LOC metrics.', tone: 'bg-violet-50 text-violet-600' },
  { icon: Sparkles, title: 'AI reviewer', text: 'Context-aware bugs, performance and refactoring suggestions.', tone: 'bg-emerald-50 text-emerald-600' },
  { icon: FileText, title: 'Documentation', text: 'Function and class summaries plus a README outline.', tone: 'bg-sky-50 text-sky-600' },
];

function validateFile(file) {
  if (!file) return 'Choose a Python file to continue.';
  if (!file.name.toLowerCase().endsWith('.py')) return 'Only Python (.py) files are supported.';
  if (file.size === 0) return 'That file is empty.';
  if (file.size > MAX_UPLOAD_BYTES) {
    return `That file is too large. The maximum size is ${formatBytes(MAX_UPLOAD_BYTES)}.`;
  }
  return '';
}

export default function NewReview() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('upload');
  const [projectName, setProjectName] = useState('');
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState(0);
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    api
      .get('/projects')
      .then((response) => setProjects(response.data))
      .catch(() => setProjects([]));
  }, []);

  useEffect(() => {
    if (!submitting) {
      setStage(0);
      return undefined;
    }
    const timer = setInterval(() => {
      setStage((current) => Math.min(current + 1, STAGES.length - 1));
    }, 2200);
    return () => clearInterval(timer);
  }, [submitting]);

  const lineCount = useMemo(() => (code ? code.split('\n').length : 0), [code]);

  const chooseFile = (candidate) => {
    const message = validateFile(candidate);
    if (message) {
      setFileError(message);
      setFile(null);
      return;
    }
    setFileError('');
    setFile(candidate);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragActive(false);
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) chooseFile(dropped);
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (mode === 'upload') {
      const message = validateFile(file);
      if (message) {
        setFileError(message);
        return;
      }
    } else if (!code.trim()) {
      setError('Paste some Python code to review.');
      return;
    }

    const formData = new FormData();
    if (mode === 'upload') {
      formData.append('file', file);
    } else {
      formData.append('code', code);
    }
    if (projectName.trim()) formData.append('project_name', projectName.trim());

    setSubmitting(true);
    try {
      const response = await api.post('/reviews', formData);
      navigate(`/reviews/${response.data.id}`);
    } catch (err) {
      setError(getErrorMessage(err, 'The review could not be completed. Please try again.'));
      setSubmitting(false);
    }
  };

  if (submitting) {
    return (
      <>
        <PageHeader
          eyebrow="New review"
          title="Analyzing your code"
          description="Static analysis, AI review and documentation generation are running."
        />
        <Card className="mx-auto max-w-2xl overflow-hidden">
          <div className="relative overflow-hidden bg-slate-950 px-6 py-8 text-center sm:px-10">
            <div className="pointer-events-none absolute -left-10 -top-16 h-56 w-56 rounded-full bg-indigo-600/30 blur-3xl" />
            <div className="pointer-events-none absolute -right-10 bottom-0 h-56 w-56 rounded-full bg-violet-600/25 blur-3xl" />
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-glow">
              <Sparkles className="h-7 w-7 animate-pulse" aria-hidden="true" />
            </div>
            <h2 className="relative mt-5 text-xl font-bold text-white">Reviewing your Python code…</h2>
            <p className="relative mx-auto mt-2 max-w-md text-sm text-slate-400">
              This usually takes a few seconds. You&apos;ll be taken to the report as soon as it&apos;s ready.
            </p>
          </div>
          <div className="space-y-2 p-5 sm:p-7">
            {STAGES.map((item, index) => {
              const done = index < stage;
              const active = index === stage;
              return (
                <div
                  key={item.label}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border px-4 py-3 transition',
                    active ? 'border-indigo-200 bg-indigo-50/60' : 'border-transparent'
                  )}
                >
                  <span className="mt-0.5">
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                    ) : active ? (
                      <Loader2 className="h-5 w-5 animate-spin text-indigo-600" aria-hidden="true" />
                    ) : (
                      <span className="block h-5 w-5 rounded-full border-2 border-slate-200" aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <p className={cn('text-sm font-semibold', active || done ? 'text-slate-900' : 'text-slate-400')}>
                      {item.label}
                    </p>
                    <p className={cn('mt-0.5 text-xs', active ? 'text-slate-500' : 'text-slate-400')}>{item.hint}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="New review"
        title="Review Python code"
        description="Upload a file or paste a snippet. Static tools run first, then the AI reviewer adds deeper findings."
        actions={
          <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 transition hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to dashboard
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5 sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            <div>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Submission method">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'upload'}
                  onClick={() => switchMode('upload')}
                  className={cn(
                    'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition',
                    mode === 'upload' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  )}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload file
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'paste'}
                  onClick={() => switchMode('paste')}
                  className={cn(
                    'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition',
                    mode === 'paste' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  )}
                >
                  <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                  Paste code
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="project-name" className="field-label">
                Project name <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="project-name"
                type="text"
                list="project-suggestions"
                value={projectName}
                onChange={(event) => setProjectName(event.target.value)}
                maxLength={160}
                placeholder="e.g. payments-service"
                className="field-input"
                autoComplete="off"
              />
              <datalist id="project-suggestions">
                {projects.map((project) => (
                  <option key={project.id} value={project.name} />
                ))}
              </datalist>
              <p className="mt-1.5 text-xs text-slate-500">
                Reviews with the same project name are grouped together. Leave blank to name it after the file.
              </p>
            </div>

            {mode === 'upload' ? (
              <div>
                <span className="field-label">Python file</span>
                {file ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm ring-1 ring-inset ring-indigo-100">
                        <FileCode2 className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{file.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{formatBytes(file.size)} · Python source</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setFile(null); setFileError(''); }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-white hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                ) : (
                  <label
                    htmlFor="file-upload"
                    onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    className={cn(
                      'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-11 text-center transition',
                      dragActive
                        ? 'border-indigo-400 bg-indigo-50/70'
                        : 'border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/40'
                    )}
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm ring-1 ring-inset ring-slate-200">
                      <Upload className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="mt-4 text-sm font-semibold text-slate-800">
                      Drop your <span className="text-indigo-600">.py</span> file here, or browse
                    </span>
                    <span className="mt-1.5 text-xs text-slate-500">Maximum size {formatBytes(MAX_UPLOAD_BYTES)} · Python only</span>
                    <input
                      id="file-upload"
                      name="file"
                      type="file"
                      accept=".py,text/x-python"
                      className="sr-only"
                      onChange={(event) => {
                        const selected = event.target.files?.[0];
                        if (selected) chooseFile(selected);
                        event.target.value = '';
                      }}
                    />
                  </label>
                )}
                {fileError && <p className="mt-2 text-sm text-rose-600" role="alert">{fileError}</p>}
              </div>
            ) : (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <label htmlFor="code-input" className="text-sm font-medium text-slate-700">
                    Python code
                  </label>
                  <button
                    type="button"
                    onClick={() => setCode(SAMPLE_CODE)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-500"
                  >
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Try sample code
                  </button>
                </div>
                <textarea
                  id="code-input"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  spellCheck="false"
                  autoCapitalize="off"
                  autoCorrect="off"
                  rows={16}
                  placeholder={'def greet(name):\n    return f"Hello, {name}!"\n'}
                  className="w-full resize-y rounded-2xl border border-slate-200 bg-slate-950 p-4 font-mono text-[13px] leading-6 text-slate-100 shadow-inner placeholder:text-slate-600 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15"
                />
                <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                  <span>Pasted snippets are saved as <span className="font-mono">pasted_code.py</span>.</span>
                  <span>{lineCount} {lineCount === 1 ? 'line' : 'lines'} · {code.length.toLocaleString()} chars</span>
                </div>
              </div>
            )}

            {error && (
              <Alert tone="error" title="Review not started">
                {error}
              </Alert>
            )}

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                Your code is parsed in an isolated process, never executed. When AI is enabled, code is sent to the configured provider.
              </p>
              <Button type="submit" size="lg" icon={Sparkles} className="w-full shrink-0 sm:w-auto">
                Review code
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">What runs on your code</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">Every submission goes through the same pipeline.</p>
            <ul className="mt-4 space-y-4">
              {ANALYSIS_PIPELINE.map(({ icon: Icon, title, text, tone }) => (
                <li key={title} className="flex items-start gap-3">
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', tone)}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Good to know</h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600">
              <li>• Scores come from deterministic static analysis. AI findings never change the numeric score.</li>
              <li>• Every review is saved with a code snapshot so reports stay reproducible.</li>
              <li>• Export any report as Markdown, HTML or PDF from the review page.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
