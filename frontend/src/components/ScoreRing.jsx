import { scoreHex } from '@/utils/format';

export default function ScoreRing({ score = 0, size = 136, stroke = 10, showOutOf = true, className = '' }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  const color = scoreHex(clamped);

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Overall score ${clamped} out of 100`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e2e8f0" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className="font-bold leading-none tracking-tight text-slate-950"
          style={{ fontSize: Math.max(22, size * 0.28) }}
        >
          {clamped}
        </span>
        {showOutOf && (
          <span className="mt-1 text-[11px] font-medium text-slate-400" style={{ fontSize: Math.max(10, size * 0.08) }}>
            out of 100
          </span>
        )}
      </div>
    </div>
  );
}
