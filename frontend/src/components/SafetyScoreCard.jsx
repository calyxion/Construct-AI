import React from 'react';
import { ShieldCheck, ShieldAlert, AlertTriangle, TrendingUp } from 'lucide-react';

export default function SafetyScoreCard({ riskStatus }) {
  const score = Math.round(riskStatus?.overall_score ?? 84);
  const level = riskStatus?.risk_level ?? 'MODERATE';
  const breakdown = riskStatus?.breakdown ?? {};

  const getLevelBadge = (lvl) => {
    switch (lvl) {
      case 'SAFE':
        return {
          color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
          stroke: '#10b981',
          label: 'Safe',
          icon: ShieldCheck,
        };
      case 'MODERATE':
        return {
          color: 'text-amber-400 border-amber-500/40 bg-amber-500/10',
          stroke: '#f59e0b',
          label: 'Moderate',
          icon: AlertTriangle,
        };
      case 'HIGH':
        return {
          color: 'text-orange-400 border-orange-500/40 bg-orange-500/10',
          stroke: '#f97316',
          label: 'High',
          icon: AlertTriangle,
        };
      default:
        return {
          color: 'text-red-400 border-red-500/40 bg-red-500/10',
          stroke: '#ef4444',
          label: 'Critical',
          icon: ShieldAlert,
        };
    }
  };

  const badge = getLevelBadge(level);
  const BadgeIcon = badge.icon;

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const rows = [
    { label: 'No helmet', value: breakdown.missing_helmet_penalties ?? 0, tone: 'text-red-400' },
    { label: 'No vest', value: breakdown.missing_vest_penalties ?? 0, tone: 'text-amber-400' },
    { label: 'Zone entry', value: breakdown.restricted_zone_penalties ?? 0, tone: 'text-orange-400' },
    { label: 'Fall alert', value: breakdown.fall_penalties ?? 0, tone: 'text-red-400' },
  ];

  return (
    <div className="glass-panel rounded-xl p-5 w-full h-full flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-800/80">
          <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2 whitespace-nowrap min-w-0 truncate">
            <TrendingUp className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Safety Score</span>
          </h3>
          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.color} inline-flex items-center gap-1 whitespace-nowrap shrink-0`}>
            <BadgeIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{badge.label}</span>
          </span>
        </div>

        {/* Circular SVG Gauge */}
        <div className="my-7 flex flex-col items-center justify-center">
          <div className="relative w-40 h-40 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 140 140">
              <circle cx="70" cy="70" r={radius} className="stroke-slate-800" strokeWidth="10" fill="transparent" />
              <circle
                cx="70"
                cy="70"
                r={radius}
                stroke={badge.stroke}
                strokeWidth="10"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="transparent"
                className="transition-all duration-700 ease-out"
              />
            </svg>

            <div className="absolute flex flex-col items-center justify-center text-center">
              <span className="text-4xl font-bold text-slate-100 tabular-nums" style={{ fontFamily: 'var(--font-primary)' }}>
                {score}
              </span>
              <span className="text-[11px] text-slate-500 font-semibold">/ 100</span>
            </div>
          </div>
        </div>
      </div>

      {/* Concise Penalty Breakdown */}
      <div className="space-y-2 text-xs border-t border-slate-800/80 pt-4 tabular-nums">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between items-center text-slate-400">
            <span>{r.label}</span>
            <span className={`font-bold ${r.value > 0 ? r.tone : 'text-slate-500'}`}>
              -{r.value} pts
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
