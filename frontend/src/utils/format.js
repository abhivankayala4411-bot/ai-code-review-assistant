export const MAX_UPLOAD_BYTES = 200 * 1024;

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'];

export const SEVERITY_META = {
  critical: {
    label: 'Critical',
    badge: 'bg-rose-100 text-rose-800 ring-rose-200',
    dot: 'bg-rose-600',
    hex: '#e11d48',
  },
  high: {
    label: 'High',
    badge: 'bg-orange-100 text-orange-800 ring-orange-200',
    dot: 'bg-orange-500',
    hex: '#f97316',
  },
  medium: {
    label: 'Medium',
    badge: 'bg-amber-100 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
    hex: '#f59e0b',
  },
  low: {
    label: 'Low',
    badge: 'bg-sky-100 text-sky-800 ring-sky-200',
    dot: 'bg-sky-500',
    hex: '#0ea5e9',
  },
  info: {
    label: 'Info',
    badge: 'bg-slate-100 text-slate-700 ring-slate-200',
    dot: 'bg-slate-400',
    hex: '#94a3b8',
  },
};

export const CATEGORY_LABELS = {
  bug: 'Bug',
  security: 'Security',
  performance: 'Performance',
  refactor: 'Refactor',
  naming: 'Naming',
  best_practice: 'Best practice',
  documentation: 'Documentation',
  style: 'Style',
  maintainability: 'Maintainability',
  complexity: 'Complexity',
};

export const CATEGORY_COLORS = {
  bug: '#ef4444',
  security: '#f97316',
  performance: '#f59e0b',
  refactor: '#8b5cf6',
  naming: '#0ea5e9',
  best_practice: '#14b8a6',
  documentation: '#64748b',
  style: '#94a3b8',
  maintainability: '#6366f1',
  complexity: '#ec4899',
};

export const SOURCE_LABELS = {
  pylint: 'Pylint',
  bandit: 'Bandit',
  radon: 'Radon',
  ai: 'AI reviewer',
};

export function gradeFor(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export function scoreHex(score) {
  if (score >= 90) return '#10b981';
  if (score >= 80) return '#6366f1';
  if (score >= 70) return '#f59e0b';
  if (score >= 60) return '#f97316';
  return '#ef4444';
}

export function scoreClasses(score) {
  if (score >= 90) {
    return { text: 'text-emerald-600', bg: 'bg-emerald-50', ring: 'ring-emerald-200', bar: 'bg-emerald-500' };
  }
  if (score >= 80) {
    return { text: 'text-indigo-600', bg: 'bg-indigo-50', ring: 'ring-indigo-200', bar: 'bg-indigo-500' };
  }
  if (score >= 70) {
    return { text: 'text-amber-600', bg: 'bg-amber-50', ring: 'ring-amber-200', bar: 'bg-amber-500' };
  }
  if (score >= 60) {
    return { text: 'text-orange-600', bg: 'bg-orange-50', ring: 'ring-orange-200', bar: 'bg-orange-500' };
  }
  return { text: 'text-rose-600', bg: 'bg-rose-50', ring: 'ring-rose-200', bar: 'bg-rose-500' };
}

export function scoreLabel(score) {
  if (score >= 90) return 'Excellent';
  if (score >= 80) return 'Good';
  if (score >= 70) return 'Fair';
  if (score >= 60) return 'Needs work';
  return 'At risk';
}

export function parseApiDate(value) {
  if (!value) return null;
  const text = String(value);
  const hasTimezone = /(?:z|[+-]\d{2}:?\d{2})$/i.test(text);
  const date = new Date(hasTimezone ? text : `${text}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value, { withTime = true } = {}) {
  const date = parseApiDate(value);
  if (!date) return '—';
  const options = { month: 'short', day: 'numeric', year: 'numeric' };
  if (withTime) {
    options.hour = 'numeric';
    options.minute = '2-digit';
  }
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

export function formatBytes(bytes) {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatLineRange(start, end) {
  if (start == null) return 'General';
  if (end != null && end !== start) return `Lines ${start}–${end}`;
  return `Line ${start}`;
}

export function aiStatusMeta(status) {
  switch (status) {
    case 'completed':
      return { label: 'AI reviewed', badge: 'bg-indigo-50 text-indigo-700 ring-indigo-200' };
    case 'mock':
      return { label: 'Demo AI', badge: 'bg-amber-50 text-amber-700 ring-amber-200' };
    case 'unavailable':
      return { label: 'Static only', badge: 'bg-slate-100 text-slate-600 ring-slate-200' };
    default:
      return { label: 'Pending', badge: 'bg-slate-100 text-slate-600 ring-slate-200' };
  }
}

export function countCategories(findings = []) {
  const counts = {};
  for (const finding of findings) {
    const key = finding.category || 'other';
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural || `${singular}s`}`;
}
