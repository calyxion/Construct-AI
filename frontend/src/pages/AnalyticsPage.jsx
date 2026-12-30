import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  AreaChart, Area, CartesianGrid, PieChart, Pie, Cell, Legend,
  LineChart, Line,
} from 'recharts';
import { TrendingUp, ShieldCheck, AlertTriangle, Users, Activity } from 'lucide-react';
import { fetchEvents } from '../services/api';
import StatCard from '../components/StatCard';

function useIsDark() {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'
  );
  useEffect(() => {
    const el = document.documentElement;
    const obs = new MutationObserver(() => setDark(el.dataset.theme === 'dark'));
    obs.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

export default function Analytics({ alerts = [], workers = [], metrics = null }) {
  const isDark = useIsDark();
  const [dbEvents, setDbEvents] = useState([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const list = await fetchEvents({ limit: 500 });
        if (active && Array.isArray(list)) setDbEvents(list);
      } catch {
        // Fallback to alerts prop when request fails
      }
    };
    load();
    return () => { active = false; };
  }, [alerts.length]);

  const sourceEvents = useMemo(
    () => (dbEvents.length >= alerts.length ? dbEvents : alerts),
    [dbEvents, alerts]
  );

  const violationsData = useMemo(() => {
    const counts = { NO_HELMET: 0, NO_VEST: 0, RESTRICTED_ENTRY: 0, POSSIBLE_FALL: 0 };
    sourceEvents.forEach((a) => {
      const k = String(a.event_type || '').toUpperCase();
      if (k in counts) counts[k] += 1;
    });
    return [
      { type: 'No Helmet', count: counts.NO_HELMET, color: '#dc2626' },
      { type: 'No Vest', count: counts.NO_VEST, color: '#ea580c' },
      { type: 'Zone Breach', count: counts.RESTRICTED_ENTRY, color: '#d97706' },
      { type: 'Possible Fall', count: counts.POSSIBLE_FALL, color: '#7c3aed' },
    ];
  }, [sourceEvents]);

  const hourlyTrend = useMemo(() => {
    const buckets = {};
    sourceEvents.forEach((a) => {
      if (!a.timestamp) return;
      const d = new Date(a.timestamp);
      if (Number.isNaN(d.getTime())) return;
      const h = `${String(d.getHours()).padStart(2, '0')}:00`;
      if (!buckets[h]) buckets[h] = { time: h, incidents: 0, critical: 0 };
      buckets[h].incidents += 1;
      if (String(a.severity || '').toUpperCase() === 'CRITICAL') buckets[h].critical += 1;
    });
    const rows = Object.values(buckets)
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((r) => ({
        ...r,
        score: Math.max(25, Math.min(100, 100 - r.incidents * 2 - r.critical * 3)),
      }));
    return rows;
  }, [sourceEvents]);

  const dayTrend = useMemo(() => {
    const byDay = {};
    sourceEvents.forEach((a) => {
      if (!a.timestamp) return;
      const d = new Date(a.timestamp);
      if (Number.isNaN(d.getTime())) return;
      const key = d.toISOString().slice(0, 10);
      if (!byDay[key]) byDay[key] = { key, day: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), incidents: 0, critical: 0 };
      byDay[key].incidents += 1;
      if (String(a.severity || '').toUpperCase() === 'CRITICAL') byDay[key].critical += 1;
    });
    return Object.values(byDay)
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-7)
      .map((r) => ({
        ...r,
        score: Math.max(30, Math.min(100, 100 - Math.round((r.incidents / Math.max(1, sourceEvents.length)) * 60))),
      }));
  }, [sourceEvents]);

  const perWorkerCompliance = useMemo(() => {
    const base = workers.length > 0 ? workers.slice(0, 6) : [];
    const byWorker = {};
    sourceEvents.forEach((a) => {
      const wid = a.worker_id || 'UNKNOWN';
      byWorker[wid] = (byWorker[wid] || 0) + 1;
    });
    if (base.length > 0) {
      return base.map((w) => {
        const vCount = byWorker[w.worker_id] || 0;
        const score = Number(w.compliance_score ?? Math.max(50, 100 - vCount * 2));
        return {
          name: w.name ? w.name.split(' ')[0] : w.worker_id,
          compliance: Math.round(score),
          violations: vCount,
        };
      });
    }
    return Object.entries(byWorker)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([wid, count]) => ({
        name: wid,
        compliance: Math.max(40, 100 - count),
        violations: count,
      }));
  }, [workers, sourceEvents]);

  const ppeEventCount = useMemo(
    () => sourceEvents.filter((a) => {
      const k = String(a.event_type || '').toUpperCase();
      return k === 'NO_HELMET' || k === 'NO_VEST';
    }).length,
    [sourceEvents]
  );

  // Use real stored events when last-24h metrics window is empty (avoids false 100%)
  const compliancePct = useMemo(() => {
    if (sourceEvents.length === 0) return Number(metrics?.ppe_compliance ?? 100);
    if ((metrics?.total_events_today ?? 0) > 0 && metrics?.ppe_compliance != null) {
      return Number(metrics.ppe_compliance);
    }
    return Math.max(0, Math.min(100, Math.round(((sourceEvents.length - ppeEventCount) / sourceEvents.length) * 1000) / 10));
  }, [sourceEvents.length, ppeEventCount, metrics]);

  const ppePieData = [
    { name: 'Compliant', value: Math.max(0, Math.min(100, compliancePct)), color: '#059669' },
    { name: 'PPE Violations', value: Math.max(0, Math.min(100, 100 - compliancePct)), color: '#dc2626' },
  ];
  const bothSlices = ppePieData[0].value > 0 && ppePieData[1].value > 0;

  const avgScore = hourlyTrend.length > 0
    ? (hourlyTrend.reduce((s, r) => s + r.score, 0) / hourlyTrend.length).toFixed(1)
    : '100.0';
  const criticalCount = sourceEvents.filter((a) => String(a.severity || '').toUpperCase() === 'CRITICAL').length;

  const gridColor = isDark ? '#2f2d26' : '#ece9df';
  const axisColor = isDark ? '#6f6a5e' : '#d5cfbe';
  const tickColor = isDark ? '#c7c1b3' : '#4c4940';
  const tooltipStyle = {
    backgroundColor: isDark ? '#1f1d19' : '#ffffff',
    borderColor: isDark ? '#3a372f' : '#e6e2d3',
    borderRadius: '8px',
    color: isDark ? '#f4f1ea' : '#1f1e1a',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
          <Activity className="w-6 h-6 text-amber-500" />
          Safety Analytics
        </h2>
        <p className="text-sm text-slate-500">
          Based on {sourceEvents.length} logged events ({ppeEventCount} PPE violations).
        </p>
      </div>

      {/* Top 3 KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="PPE Compliance"
          value={`${compliancePct.toFixed(1)}%`}
          subtitle="Target > 95%"
          icon={ShieldCheck}
          color="emerald"
          progress={compliancePct}
        />
        <StatCard
          title="Avg Hourly Score"
          value={avgScore}
          subtitle="Across logged hours"
          icon={TrendingUp}
          color="amber"
          progress={Number(avgScore)}
        />
        <StatCard
          title="Logged Incidents"
          value={sourceEvents.length}
          subtitle={`${criticalCount} critical`}
          icon={AlertTriangle}
          color="red"
          progress={Math.min(100, sourceEvents.length > 0 ? Math.round((criticalCount / sourceEvents.length) * 100) : 0)}
        />
      </div>

      {/* Row 1: Hourly Activity + Violations Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 mb-4">
            <h3 className="text-xs font-bold text-slate-100">Hourly Safety Score</h3>
            <span className="text-xs text-slate-500">{hourlyTrend.length} active hours</span>
          </div>
          <div className="h-56">
            {hourlyTrend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">No hourly data logged yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={hourlyTrend}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d97706" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#d97706" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="time" stroke={axisColor} tick={{ fill: tickColor, fontSize: 11 }} />
                  <YAxis domain={[0, 100]} stroke={axisColor} tick={{ fill: tickColor, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="score" stroke="#d97706" strokeWidth={2.5} fillOpacity={1} fill="url(#scoreGrad)" dot={{ r: 3, fill: '#d97706' }} name="Score" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass-panel p-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 mb-4">
            <h3 className="text-xs font-bold text-slate-100">Violations by Type</h3>
            <span className="text-xs text-slate-500 tabular-nums">{sourceEvents.length} total</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={violationsData} barSize={36}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="type" stroke={axisColor} tick={{ fill: tickColor, fontSize: 11 }} />
                <YAxis stroke={axisColor} tick={{ fill: tickColor, fontSize: 11 }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} name="Incidents">
                  {violationsData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: PPE Compliance Donut + Recent Daily Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-panel p-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 mb-4">
            <h3 className="text-xs font-bold text-slate-100">PPE Compliance Ratio</h3>
          </div>
          <div className="h-48 flex items-center justify-center relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={ppePieData}
                  cx="50%"
                  cy="50%"
                  startAngle={90}
                  endAngle={-270}
                  innerRadius={54}
                  outerRadius={76}
                  paddingAngle={bothSlices ? 3 : 0}
                  dataKey="value"
                  strokeWidth={0}
                  isAnimationActive={false}
                >
                  {ppePieData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${Number(v).toFixed(1)}%`} />
                <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: '11px', color: tickColor }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute text-center pointer-events-none">
              <div className="text-2xl font-bold text-emerald-400 tabular-nums">{compliancePct.toFixed(0)}%</div>
              <div className="text-[10px] text-slate-500 font-semibold">Compliant</div>
            </div>
          </div>
        </div>

        <div className="glass-panel p-5 lg:col-span-2">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 mb-4">
            <h3 className="text-xs font-bold text-slate-100">Daily Trend</h3>
            <span className="text-xs text-slate-500">{dayTrend.length} recorded date{dayTrend.length === 1 ? '' : 's'}</span>
          </div>
          <div className="h-48">
            {dayTrend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">No daily records available yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dayTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="day" stroke={axisColor} tick={{ fill: tickColor, fontSize: 11 }} />
                  <YAxis yAxisId="left" domain={[0, 100]} stroke="#b48300" tick={{ fill: tickColor, fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" stroke="#dc2626" tick={{ fill: tickColor, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: tickColor }} />
                  <Line yAxisId="left" type="monotone" dataKey="score" stroke="#d97706" strokeWidth={2.5} dot={{ r: 4, fill: '#d97706' }} name="Safety Score" />
                  <Line yAxisId="right" type="monotone" dataKey="incidents" stroke="#dc2626" strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3 }} name="Incidents" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: Per-Worker Compliance */}
      <div className="glass-panel p-5">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 mb-4">
          <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-400" />
            Worker Compliance
          </h3>
          <span className="text-xs text-slate-500">Top {perWorkerCompliance.length} personnel</span>
        </div>
        {perWorkerCompliance.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">No worker records loaded yet.</div>
        ) : (
          <>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perWorkerCompliance} barSize={36}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="name" stroke={axisColor} tick={{ fill: tickColor, fontSize: 11 }} />
                  <YAxis domain={[0, 100]} stroke={axisColor} tick={{ fill: tickColor, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v}%`} />
                  <Bar dataKey="compliance" radius={[6, 6, 0, 0]} name="Compliance %">
                    {perWorkerCompliance.map((entry, i) => (
                      <Cell key={i} fill={entry.compliance >= 95 ? '#059669' : entry.compliance >= 85 ? '#d97706' : '#dc2626'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {perWorkerCompliance.map((w, i) => (
                <div key={i} className="rounded-xl border border-slate-800 p-3 text-center">
                  <div className={`text-lg font-bold tabular-nums ${w.compliance >= 95 ? 'text-emerald-400' : w.compliance >= 85 ? 'text-amber-400' : 'text-red-400'}`}>
                    {w.compliance}%
                  </div>
                  <div className="text-xs text-slate-100 mt-0.5 font-semibold truncate">{w.name}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums">{w.violations} logged</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
