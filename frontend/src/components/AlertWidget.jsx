import React from 'react';
import { Volume2, AlertTriangle, ShieldAlert, CheckCircle2, Info, Clock } from 'lucide-react';

function timeAgo(timestamp) {
  if (!timestamp) return 'Just now';
  const diff = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
  if (diff < 10) return 'Just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

function formatTitle(type) {
  const raw = (type || 'Safety alert').replace(/_/g, ' ').toLowerCase();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function formatSeverity(sev) {
  const raw = (sev || 'INFO').toLowerCase();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export default function AlertWidget({ alerts = [] }) {
  const getSeverityStyle = (severity) => {
    switch (severity?.toUpperCase()) {
      case 'CRITICAL':
        return { bg: 'bg-red-50 border-red-200', badge: 'bg-red-500 text-white', icon: ShieldAlert, iconColor: 'text-red-400' };
      case 'HIGH':
        return { bg: 'bg-amber-50 border-amber-200', badge: 'bg-amber-500 text-slate-950', icon: AlertTriangle, iconColor: 'text-amber-400' };
      default:
        return { bg: 'bg-blue-50 border-blue-200', badge: 'bg-blue-500 text-white', icon: Info, iconColor: 'text-blue-400' };
    }
  };

  const playAlertSound = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(1200, ctx.currentTime);
      osc.frequency.setValueAtTime(800, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.4);
    } catch (_) {}
  };

  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL').length;

  return (
    <div className="glass-panel rounded-xl p-5">
      <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#f7f6f2] border border-[#eceae2] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <h3 className="text-sm font-bold text-slate-100 whitespace-nowrap">Recent Alerts</h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {criticalCount > 0 && (
            <button
              type="button"
              onClick={playAlertSound}
              title="Sound alarm for active critical alerts"
              style={{ minHeight: '28px', height: '28px', padding: '0 10px' }}
              className="text-[11px] bg-red-500 text-white font-bold rounded-full whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>Sound ({criticalCount})</span>
            </button>
          )}
          <span className="text-xs text-slate-400 font-medium bg-white px-2.5 py-1 rounded-full border border-slate-800 whitespace-nowrap tabular-nums">
            {alerts.length} total
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-2 max-h-[360px] overflow-y-auto pr-1 scrollbar-thin">
        {alerts.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-slate-800 rounded-xl">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
            <p className="text-sm text-slate-100 font-bold">All clear</p>
            <p className="text-xs text-slate-500 mt-1">No active alerts.</p>
          </div>
        ) : (
          alerts.map((alert, index) => {
            const style = getSeverityStyle(alert.severity);
            const Icon = style.icon;
            const zone = alert.zone || alert.zone_id;
            const details = [
              alert.worker_id && alert.worker_id !== 'UNKNOWN' ? alert.worker_id : null,
              zone && zone !== 'UNKNOWN' ? zone : null,
              `${Math.round((alert.confidence || 0.92) * 100)}%`,
            ].filter(Boolean).join(' · ');

            return (
              <div
                key={alert.alert_id || alert.id || index}
                className={`px-4 py-3 rounded-xl border ${style.bg}`}
              >
                <div className="flex flex-col gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-3">
                  {/* Left: icon + title + metadata */}
                  <div className="flex items-center gap-3 min-w-0 justify-self-start">
                    <Icon className={`w-4.5 h-4.5 ${style.iconColor} shrink-0`} />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-100 leading-tight truncate">
                        {formatTitle(alert.event_type)}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">{details}</p>
                    </div>
                  </div>

                  {/* Mobile row 2: badge + timestamp | Desktop: exact center badge + right timestamp */}
                  <div className="flex items-center justify-between gap-2 sm:contents">
                    <div className="flex items-center justify-center sm:justify-self-center">
                      <span className={`text-[10px] font-bold px-3 py-0.5 rounded-full whitespace-nowrap ${style.badge}`}>
                        {formatSeverity(alert.severity)}
                      </span>
                    </div>

                    <span className="text-xs text-slate-500 tabular-nums flex items-center gap-1 whitespace-nowrap sm:justify-self-end">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      {timeAgo(alert.timestamp)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
