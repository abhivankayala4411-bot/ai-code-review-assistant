import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { BarChart3, PieChart } from 'lucide-react';
import { CATEGORY_COLORS, CATEGORY_LABELS, countCategories, parseApiDate } from '@/utils/format';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip
);

const CHART_FONT = { family: 'Inter, ui-sans-serif, system-ui, sans-serif' };

const sharedTooltip = {
  backgroundColor: '#0f172a',
  titleFont: { ...CHART_FONT, size: 12, weight: '600' },
  bodyFont: { ...CHART_FONT, size: 12 },
  padding: 10,
  cornerRadius: 8,
  displayColors: false,
};

function ChartEmpty({ icon: Icon = BarChart3, message }) {
  return (
    <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 text-center text-sm text-slate-400">
      <Icon className="h-6 w-6 text-slate-300" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function ScoreTrendChart({ points = [] }) {
  if (!points.length) return <ChartEmpty message="Score history will appear after your first review." />;

  const labels = points.map((point, index) => {
    const date = parseApiDate(point.created_at);
    const day = date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : `#${index + 1}`;
    return day;
  });

  const data = {
    labels,
    datasets: [
      {
        label: 'Overall score',
        data: points.map((point) => point.score),
        borderColor: '#6366f1',
        backgroundColor: 'rgba(99, 102, 241, 0.10)',
        fill: true,
        tension: 0.36,
        borderWidth: 2.5,
        pointRadius: points.length === 1 ? 6 : 4,
        pointHoverRadius: 7,
        pointBackgroundColor: '#6366f1',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...sharedTooltip,
        callbacks: {
          title: (items) => {
            const point = points[items[0].dataIndex];
            return point?.label || 'Review';
          },
          label: (context) => `Overall score: ${context.parsed.y}/100`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: '#94a3b8', font: { ...CHART_FONT, size: 10 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 7 },
      },
      y: {
        min: 0,
        max: 100,
        grid: { color: '#e2e8f0' },
        border: { display: false },
        ticks: { stepSize: 20, color: '#94a3b8', font: { ...CHART_FONT, size: 10 } },
      },
    },
  };

  return (
    <div className="h-64">
      <Line data={data} options={options} aria-label="Overall score trend chart" />
    </div>
  );
}

export function SeverityDoughnut({ counts }) {
  const values = [counts?.high || 0, counts?.medium || 0, counts?.low || 0, counts?.info || 0];
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!total) return <ChartEmpty icon={PieChart} message="No findings were reported." />;

  const data = {
    labels: ['High & critical', 'Medium', 'Low', 'Info'],
    datasets: [
      {
        data: values,
        backgroundColor: ['#f97316', '#f59e0b', '#0ea5e9', '#94a3b8'],
        borderColor: '#ffffff',
        borderWidth: 3,
        hoverOffset: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          pointStyle: 'circle',
          boxWidth: 8,
          boxHeight: 8,
          padding: 14,
          color: '#475569',
          font: { ...CHART_FONT, size: 11 },
        },
      },
      tooltip: {
        ...sharedTooltip,
        callbacks: {
          label: (context) => `${context.label}: ${context.parsed} finding${context.parsed === 1 ? '' : 's'}`,
        },
      },
    },
  };

  return (
    <div className="h-64">
      <Doughnut data={data} options={options} aria-label="Findings by severity" />
    </div>
  );
}

export function CategoryBarChart({ findings = [] }) {
  const counts = countCategories(findings);
  const entries = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  if (!entries.length) return <ChartEmpty message="No findings to break down by category." />;

  const data = {
    labels: entries.map(([key]) => CATEGORY_LABELS[key] || key),
    datasets: [
      {
        label: 'Findings',
        data: entries.map(([, value]) => value),
        backgroundColor: entries.map(([key]) => CATEGORY_COLORS[key] || '#94a3b8'),
        borderRadius: 6,
        maxBarThickness: 20,
      },
    ],
  };

  const options = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        ...sharedTooltip,
        callbacks: {
          label: (context) => `${context.parsed.x} finding${context.parsed.x === 1 ? '' : 's'}`,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: '#e2e8f0' },
        border: { display: false },
        ticks: { precision: 0, color: '#94a3b8', font: { ...CHART_FONT, size: 10 } },
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: '#475569', font: { ...CHART_FONT, size: 11, weight: '500' } },
      },
    },
  };

  return (
    <div className="h-72">
      <Bar data={data} options={options} aria-label="Findings by category" />
    </div>
  );
}
