import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Lock, Unlock, Plus, X, Clock, Save, ShieldAlert } from 'lucide-react';
import axios from 'axios';
import CustomSelect from '../components/CustomSelect';

const ZONE_TYPE_OPTIONS = [
  { value: 'NORMAL', label: 'Open · Normal work' },
  { value: 'MACHINERY', label: 'Machinery · Caution' },
  { value: 'RESTRICTED', label: 'Restricted · Authorized only' },
];

export default function ZonesPage({ zones = [] }) {
  const [zoneList, setZoneList] = useState(zones);
  const [loading, setLoading] = useState(zones.length === 0);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [expandedHistory, setExpandedHistory] = useState(null);
  const [newZone, setNewZone] = useState({ id: '', name: '', zone_type: 'NORMAL' });

  const loadZones = useCallback(async () => {
    try {
      const res = await axios.get('/api/zones');
      if (Array.isArray(res.data)) setZoneList(res.data);
      setErrorMsg('');
    } catch {
      setErrorMsg('Could not load zones from database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadZones();
  }, [loadZones]);

  useEffect(() => {
    if (zones.length > 0) setZoneList(zones);
  }, [zones]);

  const toggleRestriction = async (zone) => {
    const nextType = zone.is_restricted ? 'NORMAL' : 'RESTRICTED';
    try {
      const res = await axios.patch(`/api/zones/${encodeURIComponent(zone.id)}`, { zone_type: nextType });
      setZoneList((prev) => prev.map((z) => (z.id === zone.id ? res.data : z)));
      setErrorMsg('');
    } catch (e) {
      setErrorMsg(e.response?.data?.detail || 'Could not update zone.');
    }
  };

  const handleAddZone = async () => {
    if (!newZone.name.trim()) return;
    try {
      const res = await axios.post('/api/zones', {
        id: newZone.id.trim() || undefined,
        name: newZone.name.trim(),
        zone_type: newZone.zone_type,
      });
      setZoneList((prev) => [...prev, res.data]);
      setNewZone({ id: '', name: '', zone_type: 'NORMAL' });
      setShowAddModal(false);
      setErrorMsg('');
    } catch (e) {
      setErrorMsg(e.response?.data?.detail || 'Could not create zone.');
    }
  };

  const handleRemoveZone = async (zoneId) => {
    try {
      await axios.delete(`/api/zones/${encodeURIComponent(zoneId)}`);
      setZoneList((prev) => prev.filter((z) => z.id !== zoneId));
      setErrorMsg('');
    } catch (e) {
      setErrorMsg(e.response?.data?.detail || 'Could not delete zone.');
    }
  };

  const riskBadgeClass = (level) => {
    const key = String(level || '').toUpperCase();
    if (key === 'CRITICAL') return 'text-red-400 border-red-500/30 bg-red-500/10';
    if (key === 'HIGH') return 'text-amber-400 border-amber-500/30 bg-amber-500/10';
    return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
  };

  const typeLabel = (t) => {
    const k = String(t || '').toUpperCase();
    if (k === 'RESTRICTED') return 'Restricted';
    if (k === 'MACHINERY') return 'Machinery';
    return 'Open';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
            <MapPin className="w-6 h-6 text-amber-500" />
            Safety Zones
          </h2>
          <p className="text-sm text-slate-500">{zoneList.length} zones stored in database.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 text-slate-950 rounded-full text-xs font-bold cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-4 h-4" /> Add zone
        </button>
      </div>

      {errorMsg && (
        <div className="glass-panel border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-400">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="glass-panel p-10 text-center text-sm text-slate-500">Loading zones…</div>
      ) : zoneList.length === 0 ? (
        <div className="glass-panel p-10 text-center text-sm text-slate-500">No zones in database yet.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {zoneList.map((z) => {
            const score = z.risk_score ?? 100;
            const restricted = Boolean(z.is_restricted || z.zone_type === 'RESTRICTED' || z.zone_type === 'MACHINERY');
            return (
              <div key={z.id} className="glass-panel p-6 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-amber-500">{z.id}</span>
                      <h4 className="text-lg font-bold text-slate-100 leading-tight mt-0.5 truncate">{z.name}</h4>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${riskBadgeClass(z.risk_level)}`}>
                        {(z.risk_level || 'SAFE').charAt(0).toUpperCase() + (z.risk_level || 'SAFE').slice(1).toLowerCase()}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveZone(z.id)}
                        className="text-slate-500 hover:text-red-400 cursor-pointer cx-inline-btn"
                        aria-label={`Delete ${z.id}`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-slate-800/80 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Access</span>
                      <span className="font-bold text-slate-100">{typeLabel(z.zone_type || z.type)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5" /> Logged events</span>
                      <span className="font-bold text-slate-100 tabular-nums">{z.event_count ?? 0}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Safety score</span>
                      <span className={`font-bold tabular-nums ${score >= 80 ? 'text-emerald-400' : score >= 60 ? 'text-amber-400' : 'text-red-400'}`}>
                        {score}/100
                      </span>
                    </div>
                    {z.camera_id && (
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Camera</span>
                        <span className="font-bold text-slate-100">{z.camera_id}</span>
                      </div>
                    )}
                  </div>

                  {Array.isArray(z.history) && z.history.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setExpandedHistory(expandedHistory === z.id ? null : z.id)}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer cx-inline-btn"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {expandedHistory === z.id ? 'Hide recent events' : `Recent events (${z.history.length})`}
                      </button>
                      {expandedHistory === z.id && (
                        <div className="mt-2 space-y-1.5 border-t border-slate-800/60 pt-2">
                          {z.history.map((h, i) => (
                            <div key={i} className="flex items-start gap-2.5 text-xs">
                              <span className="text-slate-500 tabular-nums shrink-0">{h.time}</span>
                              <span className={h.severity === 'CRITICAL' ? 'text-red-400' : h.severity === 'HIGH' ? 'text-amber-400' : 'text-slate-400'}>
                                {h.event}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => toggleRestriction({ ...z, is_restricted: restricted })}
                  className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer border ${
                    restricted
                      ? 'bg-red-500/10 text-red-400 border-red-500/30'
                      : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  {restricted ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  {restricted ? 'Restricted · Click to open' : 'Open · Click to restrict'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setShowAddModal(false)}
        >
          <div className="glass-panel p-6 w-full max-w-md space-y-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <Plus className="w-5 h-5 text-amber-500" /> Add Zone
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-500 hover:text-slate-100 cursor-pointer cx-inline-btn"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1.5">Zone ID (optional)</label>
                <input
                  type="text"
                  value={newZone.id}
                  onChange={(e) => setNewZone((p) => ({ ...p, id: e.target.value }))}
                  placeholder="ZONE-D"
                  className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1.5">Zone name *</label>
                <input
                  type="text"
                  value={newZone.name}
                  onChange={(e) => setNewZone((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Material Staging"
                  className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1.5">Access type</label>
                <CustomSelect
                  fullWidth
                  pill={false}
                  ariaLabel="Zone access type"
                  value={newZone.zone_type}
                  options={ZONE_TYPE_OPTIONS}
                  onChange={(val) => setNewZone((p) => ({ ...p, zone_type: val }))}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer bg-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddZone}
                  disabled={!newZone.name.trim()}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" /> Create zone
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
