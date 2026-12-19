import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';

interface RiskGaugeProps {
  score: number;
  verdict: 'SAFE' | 'CAUTION' | 'AVOID';
  label: string;
  verdictText: string;
  size?: number;
}

export const RiskGauge: React.FC<RiskGaugeProps> = ({
  score,
  verdict,
  label,
  verdictText,
  size = 176,
}) => {
  const strokeWidth = 13;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;

  const colorMap = {
    SAFE: {
      stroke: '#16A34A',
      track: '#DCFCE7',
      text: 'text-[#15803D]',
      bg: 'bg-[#ECFDF3]',
      border: 'border-[#BBF7D0]',
      Icon: CheckCircle2,
    },
    CAUTION: {
      stroke: '#D97706',
      track: '#FEF3C7',
      text: 'text-[#B45309]',
      bg: 'bg-[#FFF7ED]',
      border: 'border-[#FED7AA]',
      Icon: AlertTriangle,
    },
    AVOID: {
      stroke: '#DC2626',
      track: '#FEE2E2',
      text: 'text-[#B91C1C]',
      bg: 'bg-[#FEF2F2]',
      border: 'border-[#FECACA]',
      Icon: ShieldAlert,
    },
  };

  const cfg = colorMap[verdict];
  const Icon = cfg.Icon;

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={cfg.track}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={cfg.stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="font-mono text-4xl font-bold tracking-tight text-[#17251E] tabular-nums">
            {clamped}
          </span>
          <span className="text-[11px] font-medium text-[#52635B] mt-0.5">/ 100</span>
        </div>
      </div>

      <p className="mt-3 text-xs font-medium text-[#52635B] text-center">{label}</p>

      <div
        className={`mt-2 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${cfg.bg} ${cfg.text} ${cfg.border}`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="whitespace-nowrap">{verdictText}</span>
      </div>
    </div>
  );
};
