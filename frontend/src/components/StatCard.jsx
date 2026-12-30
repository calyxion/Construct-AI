import React from 'react';

const ICON_COLORS = {
  amber: '#7a5c00',
  yellow: '#7a5c00',
  emerald: '#137a46',
  red: '#c4271b',
  blue: '#1d57b8',
  purple: '#6b3fc4',
  violet: '#6d28d9',
  cyan: '#0e6f82',
  orange: '#b4420e',
};

const BAR_COLORS = {
  amber: '#ffd21f',
  yellow: '#ffd21f',
  emerald: '#137a46',
  red: '#c4271b',
  blue: '#1d57b8',
  purple: '#6b3fc4',
  violet: '#6d28d9',
  cyan: '#0e6f82',
  orange: '#b4420e',
};

export default function StatCard({ title, value, subtitle, trend, icon: Icon, color = 'amber', progress, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  const iconColor = ICON_COLORS[color] || '#6b675c';
  const barColor = BAR_COLORS[color] || '#ffd21f';
  const meta = [subtitle, trend].filter(Boolean).join(' · ');

  return (
    <Tag type={onClick ? 'button' : undefined} className="cx-stat" onClick={onClick}>
      <div className="cx-stat-head">
        <span className="cx-stat-label">{title}</span>
        {Icon && (
          <span className="cx-stat-icon" aria-hidden="true">
            <Icon size={15} color={iconColor} strokeWidth={2} />
          </span>
        )}
      </div>
      <strong>{value}</strong>
      {typeof progress === 'number' && (
        <div className="cx-stat-bar">
          <div style={{ width: `${Math.max(0, Math.min(100, progress))}%`, background: barColor }} />
        </div>
      )}
      {meta && <small className="cx-stat-meta">{meta}</small>}
    </Tag>
  );
}
