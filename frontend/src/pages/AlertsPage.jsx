import React, { useState, useMemo } from 'react';
import { AlertTriangle, ShieldAlert, CheckCircle2, Filter, Check, Clock, Eye, Sparkles, Search, Download, X } from 'lucide-react';
import { updateEventStatus, bulkUpdateEventStatus } from '../services/api';
import LiquidTabs from '../components/LiquidTabs';
import CustomSelect from '../components/CustomSelect';
import { exportDocReport, exportPdfReport } from '../utils/reportExport';

function timeAgo(timestamp) {
  if (!timestamp) return 'Just now';
  const diff = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
  if (diff < 10) return 'Just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

export default function AlertsPage({ alerts = [], onRefresh, onUpdateAlert }) {
  const [filterSeverity, setFilterSeverity] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkUpdating, setBulkUpdating] = useState(false);

  const handleStatusChange = async (alertId, newStatus) => {
    setUpdatingId(alertId);
    await updateEventStatus(alertId, newStatus);
    if (onUpdateAlert) onUpdateAlert(alertId, newStatus);
    if (onRefresh) onRefresh();
    setUpdatingId(null);
  };

  const handleBulkResolve = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkUpdating(true);
    const dbIds = ids.filter((id) => !String(id).startsWith('SIM-'));
    try {
      let ok = true;
      for (let i = 0; i < dbIds.length; i += 500) {
        const res = await bulkUpdateEventStatus(dbIds.slice(i, i + 500), 'RESOLVED');
        if (!res) ok = false;
      }
      if (ok) {
        ids.forEach((id) => onUpdateAlert && onUpdateAlert(id, 'RESOLVED'));
        setSelectedIds(new Set());
        if (onRefresh) onRefresh();
      }
    } catch (e) {
      console.warn('Bulk resolve failed:', e);
    }
    setBulkUpdating(false);
  };

  const handleExportCSV = () => {
    const toExport = filteredAlerts;
    const headers = ['ID', 'Event Type', 'Severity', 'Status', 'Worker', 'Zone', 'Camera', 'Confidence', 'Timestamp', 'Recommendation'];
    const rows = toExport.map(e => [
      e.id || 'N/A', e.event_type || 'UNKNOWN', e.severity || 'HIGH', e.status || 'OPEN',
      e.worker_id || 'UNKNOWN', e.zone_id || e.zone || 'Site', e.camera_id || 'CAM-01',
      `${Math.round((e.confidence || 0.92) * 100)}%`,
      e.timestamp ? new Date(e.timestamp).toLocaleString() : 'Now',
      (e.recommendation || '').replace(/,/g, ';')
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `incidents_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  const filteredAlerts = useMemo(() => alerts.filter((a) => {
    const sevMatch = filterSeverity === 'ALL' || (a.severity || '').toUpperCase() === filterSeverity;
    const statusMatch = filterStatus === 'ALL' || (a.status || 'OPEN').toUpperCase() === filterStatus;
    const q = searchQuery.toLowerCase();
    const searchMatch = !q ||
      (a.worker_id || '').toLowerCase().includes(q) ||
      (a.zone || a.zone_id || '').toLowerCase().includes(q) ||
      (a.event_type || '').toLowerCase().includes(q);
    return sevMatch && statusMatch && searchMatch;
  }), [alerts, filterSeverity, filterStatus, searchQuery]);

  const getSeverityBadge = (severity) => {
    switch (severity?.toUpperCase()) {
      case 'CRITICAL': return 'bg-red-500 text-white';
      case 'HIGH': return 'bg-amber-500 text-slate-950';
      case 'MEDIUM': return 'bg-blue-500 text-white';
      default: return 'bg-slate-700 text-slate-300';
    }
  };

  const handleExportFormat = (format) => {
    const rows = filteredAlerts.map((a) => ({
      ID: a.id || '',
      Type: (a.event_type || '').replace(/_/g, ' '),
      Severity: a.severity || '',
      Status: a.status || 'OPEN',
      Worker: a.worker_id || '',
      Zone: a.zone || a.zone_id || '',
      Camera: a.camera_id || '',
      Confidence: `${Math.round((a.confidence || 0) * 100)}%`,
      Time: a.timestamp || '',
    }));

    if (format === 'pdf') {
      exportPdfReport('Construct AI — Incidents Report', rows);
      return;
    }

    if (format === 'excel') {
      const headers = Object.keys(rows[0] || { ID: '', Type: '', Severity: '', Status: '', Worker: '', Zone: '', Camera: '', Confidence: '', Time: '' });
      const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
      const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'constructai_incidents.csv'; a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (format === 'word') {
      exportDocReport('Construct AI — Incidents Report', rows, 'constructai_incidents.doc');
    }
  };

  const handleResolveAll = async () => {
    const openIds = filteredAlerts.filter((a) => (a.status || 'OPEN') !== 'RESOLVED' && a.id).map((a) => a.id);
    if (openIds.length === 0) return;
    setBulkUpdating(true);
    const dbIds = openIds.filter((id) => !String(id).startsWith('SIM-'));
    try {
      let ok = true;
      for (let i = 0; i < dbIds.length; i += 500) {
        const res = await bulkUpdateEventStatus(dbIds.slice(i, i + 500), 'RESOLVED');
        if (!res) ok = false;
      }
      if (ok) {
        openIds.forEach((id) => onUpdateAlert && onUpdateAlert(id, 'RESOLVED'));
        setSelectedIds(new Set());
        if (onRefresh) onRefresh();
      }
    } catch (e) {
      console.warn('Resolve all failed:', e);
    }
    setBulkUpdating(false);
  };

  const openFilteredCount = filteredAlerts.filter((a) => (a.status || 'OPEN') !== 'RESOLVED').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-slate-100 flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-400" />
            Incidents
          </h2>
          <p className="text-sm text-slate-500">Review, filter, and resolve active safety events.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.size > 0 && (
            <button type="button" onClick={handleBulkResolve} disabled={bulkUpdating}
              className="px-3.5 py-2 bg-emerald-50 border border-emerald-300 text-emerald-400 text-xs font-bold rounded-full flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <Check className="w-3.5 h-3.5" />
              {bulkUpdating ? 'Resolving…' : `Resolve selected (${selectedIds.size})`}
            </button>
          )}
          {openFilteredCount > 0 && (
            <button type="button" onClick={handleResolveAll} disabled={bulkUpdating}
              className="px-3.5 py-2 bg-amber-500 text-slate-950 text-xs font-bold rounded-full flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Resolve all ({openFilteredCount})
            </button>
          )}
          <CustomSelect
            ariaLabel="Export incidents"
            placeholder="Export…"
            value=""
            onChange={handleExportFormat}
            options={[
              { value: 'excel', label: 'Export Excel (.csv)' },
              { value: 'word', label: 'Export Word (.doc)' },
              { value: 'pdf', label: 'Export PDF (Print)' },
            ]}
          />
        </div>
      </div>

      {/* Filters + Search */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="cx-search-box flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 shrink-0" />
          <input type="text" placeholder="Search worker, zone, or type…"
            value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
            className="text-xs text-slate-100" />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="cx-inline-btn text-slate-500 hover:text-slate-100 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <LiquidTabs
          ariaLabel="Filter by severity"
          value={filterSeverity}
          onChange={setFilterSeverity}
          items={[
            { id: 'ALL', label: 'All' },
            { id: 'CRITICAL', label: 'Critical' },
            { id: 'HIGH', label: 'High' },
            { id: 'MEDIUM', label: 'Medium' },
          ]}
        />

        <CustomSelect
          ariaLabel="Filter by status"
          value={filterStatus}
          onChange={setFilterStatus}
          pill={false}
          options={[
            { value: 'ALL', label: 'All statuses' },
            { value: 'OPEN', label: 'Open' },
            { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
            { value: 'RESOLVED', label: 'Resolved' },
          ]}
        />

        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">{filteredAlerts.length} results</span>
      </div>

      {/* Alert Cards */}
      <div className="grid grid-cols-1 gap-3">
        {filteredAlerts.length === 0 ? (
          <div className="glass-panel p-12 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
            <h3 className="text-base font-bold text-slate-100">No matching incidents</h3>
            <p className="text-xs text-slate-500 mt-1">All monitored safety feeds are clear.</p>
          </div>
        ) : (
          filteredAlerts.map((alert, idx) => {
            const isCritical = alert.severity === 'CRITICAL';
            const isResolved = alert.status === 'RESOLVED';
            const isAck = alert.status === 'ACKNOWLEDGED';
            const isSelected = selectedIds.has(alert.id);
            const titleRaw = (alert.event_type || 'Safety alert').replace(/_/g, ' ').toLowerCase();
            const title = titleRaw.charAt(0).toUpperCase() + titleRaw.slice(1);
            const zone = alert.zone || alert.zone_id;
            const meta = [
              alert.worker_id && alert.worker_id !== 'UNKNOWN' ? alert.worker_id : null,
              zone && zone !== 'UNKNOWN' ? zone : null,
              alert.camera_id || null,
              `${Math.round((alert.confidence || 0.92) * 100)}%`,
            ].filter(Boolean).join(' · ');

            return (
              <div key={alert.id || idx}
                className={`glass-panel p-4 cursor-pointer ${isResolved ? 'opacity-60' : ''}`}
                onClick={() => !isResolved && toggleSelect(alert.id || idx)}>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
                  {/* Left: checkbox + icon + title + metadata */}
                  <div className="flex items-center gap-3.5 min-w-0 justify-self-start w-full">
                    {!isResolved ? (
                      <div
                        role="checkbox"
                        aria-checked={isSelected}
                        tabIndex={0}
                        onClick={(e) => { e.stopPropagation(); toggleSelect(alert.id || idx); }}
                        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); toggleSelect(alert.id || idx); } }}
                        className={`w-4.5 h-4.5 rounded border-2 flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-amber-500 border-[#1f1e1a]' : 'border-[#bdb59c] bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 text-slate-950" strokeWidth={3} />}
                      </div>
                    ) : (
                      <div className="w-4.5 shrink-0" />
                    )}

                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isCritical ? 'bg-red-50 text-red-400 border border-red-200' : 'bg-amber-50 text-amber-400 border border-amber-200'}`}>
                      {isCritical ? <ShieldAlert className="w-4.5 h-4.5" /> : <AlertTriangle className="w-4.5 h-4.5" />}
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-100 leading-tight truncate">{title}</h4>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-0.5 tabular-nums">
                        <span>{meta}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />{timeAgo(alert.timestamp)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Middle: exact geometric center severity & status pills */}
                  <div className="flex items-center justify-start sm:justify-center justify-self-start sm:justify-self-center gap-2 shrink-0">
                    <span className={`text-[10px] font-bold px-3 py-0.5 rounded-full whitespace-nowrap ${getSeverityBadge(alert.severity)}`}>
                      {(alert.severity || 'HIGH').charAt(0).toUpperCase() + (alert.severity || 'HIGH').slice(1).toLowerCase()}
                    </span>
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap border ${
                      isResolved ? 'bg-emerald-50 text-emerald-400 border-emerald-200' :
                      isAck ? 'bg-blue-50 text-blue-400 border-blue-200' :
                      'bg-amber-50 text-amber-400 border-amber-200'
                    }`}>{(alert.status || 'OPEN').charAt(0).toUpperCase() + (alert.status || 'OPEN').slice(1).toLowerCase()}</span>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 shrink-0 justify-self-end" onClick={(e) => e.stopPropagation()}>
                    {!isAck && !isResolved && (
                      <button type="button" onClick={() => handleStatusChange(alert.id, 'ACKNOWLEDGED')} disabled={updatingId === alert.id}
                        style={{ minHeight: '32px', height: '32px', padding: '0 12px' }}
                        className="rounded-full bg-blue-50 border border-blue-200 text-blue-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                        <Eye className="w-3.5 h-3.5" /> Acknowledge
                      </button>
                    )}
                    {!isResolved ? (
                      <button type="button" onClick={() => handleStatusChange(alert.id, 'RESOLVED')} disabled={updatingId === alert.id}
                        style={{ minHeight: '32px', height: '32px', padding: '0 12px' }}
                        className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" /> Resolve
                      </button>
                    ) : (
                      <span className="text-xs text-emerald-400 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full font-bold flex items-center gap-1 whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
                      </span>
                    )}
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
