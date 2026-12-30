import React from 'react';
import { AlertOctagon, User, MapPin, Sparkles, CheckCircle2 } from 'lucide-react';

function buildReasons(alert) {
  const type = String(alert.event_type || '').toUpperCase();
  const conf = Math.round((alert.confidence || 0.85) * 100);
  const zone = alert.zone || alert.zone_id;
  const reasons = [`Detection confidence: ${conf}%`];
  if (type === 'NO_HELMET') reasons.push('Hardhat not detected in head region');
  else if (type === 'NO_VEST') reasons.push('High-visibility vest missing on torso');
  else if (type === 'RESTRICTED_ENTRY') reasons.push('Worker crossed restricted zone boundary');
  else if (type === 'POSSIBLE_FALL') reasons.push('Sudden horizontal posture change detected');
  if (zone && zone !== 'UNKNOWN') reasons.push(`Logged inside ${zone}`);
  if (alert.severity === 'CRITICAL') reasons.push('Escalated due to high severity');
  return reasons;
}

export default function AiAlertsPage({ alerts = [] }) {
  const openAlerts = alerts.filter((a) => (a.status || 'OPEN') !== 'RESOLVED').slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-slate-100 flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-amber-400" /> Alert Reasons
        </h2>
        <p className="text-sm text-slate-500">Live breakdown of why recent alerts were raised.</p>
      </div>

      {openAlerts.length === 0 ? (
        <div className="glass-panel p-12 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
          <h3 className="text-base font-bold text-slate-100">All clear</h3>
          <p className="text-xs text-slate-500 mt-1">No open alerts to explain right now.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {openAlerts.map((alert, idx) => {
            const titleRaw = (alert.event_type || 'Safety alert').replace(/_/g, ' ').toLowerCase();
            const title = titleRaw.charAt(0).toUpperCase() + titleRaw.slice(1);
            const score = Math.min(99, Math.round((alert.confidence || 0.85) * 100));
            const zone = alert.zone || alert.zone_id;
            return (
              <div key={alert.id || idx} className="glass-panel p-5 space-y-4">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <span className="text-sm font-bold text-slate-100 inline-flex items-center gap-1.5 min-w-0 truncate justify-self-start">
                    <AlertOctagon className={`w-4 h-4 shrink-0 ${alert.severity === 'CRITICAL' ? 'text-red-400' : 'text-amber-400'}`} />
                    <span className="truncate">{title} · {score}%</span>
                  </span>
                  <span className={`text-[10px] font-bold px-3 py-0.5 rounded-full whitespace-nowrap justify-self-center ${
                    alert.severity === 'CRITICAL' ? 'bg-red-500 text-white' :
                    alert.severity === 'HIGH' ? 'bg-amber-500 text-slate-950' :
                    'bg-blue-500 text-white'
                  }`}>
                    {(alert.severity || 'HIGH').charAt(0).toUpperCase() + (alert.severity || 'HIGH').slice(1).toLowerCase()}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums justify-self-end">{alert.camera_id || 'CAM-01'}</span>
                </div>

                <div className="flex flex-wrap gap-4 text-xs text-slate-400">
                  {alert.worker_id && (
                    <span className="inline-flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> {alert.worker_id}</span>
                  )}
                  {zone && zone !== 'UNKNOWN' && (
                    <span className="inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {zone}</span>
                  )}
                </div>

                <ul className="space-y-1.5 text-sm text-slate-300 border-t border-slate-800 pt-3 list-disc list-inside">
                  {buildReasons(alert).map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
