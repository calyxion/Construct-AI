import React, { useState, useEffect } from 'react';
import StatCard from '../components/StatCard';
import LiquidTabs from '../components/LiquidTabs';
import CustomSelect from '../components/CustomSelect';
import {
  Users,
  Search,
  MapPin,
  Clock,
  HardHat,
  Shirt,
  ShieldCheck,
  UserPlus,
  Zap,
  Layers,
  HeartPulse,
  Check,
  X,
  IdCard,
  AlertTriangle,
} from 'lucide-react';
import { fetchWorkforceSummary, fetchWorkforceWorkers, fetchWorkforceZonesOccupancy } from '../services/api';

const TRADE_OPTIONS = [
  { value: 'ALL', label: 'All trades' },
  { value: 'Structural Assembly', label: 'Structural Assembly' },
  { value: 'Hot Works & Welding', label: 'Hot Works & Welding' },
  { value: 'Heavy Machinery Operations', label: 'Heavy Machinery' },
  { value: 'High-Altitude Scaffolding', label: 'Scaffolding' },
  { value: 'Concrete & Foundations', label: 'Concrete & Civil' },
];

const REGISTER_TRADE_OPTIONS = TRADE_OPTIONS.filter((o) => o.value !== 'ALL');

const ZONE_OPTIONS = [
  { value: 'Zone A - Main Work Area', label: 'Zone A · Main Work Area' },
  { value: 'Zone B - Restricted Machinery', label: 'Zone B · Crane Perimeter' },
  { value: 'Zone C - Scaffold Platform', label: 'Zone C · Scaffold Platform' },
];

export default function WorkersPage({ workers: propWorkers = [] }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [tradeFilter, setTradeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [summaryData, setSummaryData] = useState(null);
  const [workerList, setWorkerList] = useState([]);
  const [zonesOccupancy, setZonesOccupancy] = useState([]);
  const [selectedWorker, setSelectedWorker] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newWorker, setNewWorker] = useState({
    worker_id: `W-${Math.floor(100 + Math.random() * 900)}`,
    name: '',
    role: 'Structural Technician',
    trade: 'Structural Assembly',
    current_zone: 'Zone A - Main Work Area',
  });

  useEffect(() => {
    const loadWorkforceData = async () => {
      try {
        const [sum, list, occ] = await Promise.all([
          fetchWorkforceSummary(),
          fetchWorkforceWorkers(),
          fetchWorkforceZonesOccupancy(),
        ]);
        if (sum) setSummaryData(sum);
        if (list && list.length > 0) {
          setWorkerList(list);
        } else if (propWorkers.length > 0) {
          setWorkerList(propWorkers);
        }
        if (occ) setZonesOccupancy(occ);
      } catch (err) {
        console.warn('Workforce load note:', err);
      }
    };
    loadWorkforceData();
  }, [propWorkers]);

  const defaultList = workerList.length > 0 ? workerList : [
    { worker_id: 'W-101', name: 'Marcus Vance', role: 'Lead Specialist', trade: 'Structural Assembly', helmet_present: true, vest_present: true, current_zone: 'Zone A - Main Work Area', status: 'ACTIVE', shift_start: '07:30 AM', shift_hours: 6.8, compliance_score: 99.2, heart_rate_bpm: 78, fatigue_level: 'LOW' },
    { worker_id: 'W-102', name: 'Elena Rostova', role: 'Senior Welder', trade: 'Hot Works & Welding', helmet_present: true, vest_present: true, current_zone: 'Zone B - Restricted Machinery', status: 'ACTIVE', shift_start: '08:00 AM', shift_hours: 6.3, compliance_score: 94.5, heart_rate_bpm: 84, fatigue_level: 'MODERATE' },
    { worker_id: 'W-103', name: 'David Chen', role: 'Crane Rigger', trade: 'Heavy Machinery Operations', helmet_present: true, vest_present: true, current_zone: 'Zone A - Main Work Area', status: 'ACTIVE', shift_start: '06:45 AM', shift_hours: 7.5, compliance_score: 91.0, heart_rate_bpm: 92, fatigue_level: 'MODERATE' },
    { worker_id: 'W-104', name: 'Sarah Jenkins', role: 'Scaffold Inspector', trade: 'High-Altitude Scaffolding', helmet_present: true, vest_present: true, current_zone: 'Zone C - Scaffold Platform', status: 'ACTIVE', shift_start: '08:15 AM', shift_hours: 6.0, compliance_score: 98.0, heart_rate_bpm: 80, fatigue_level: 'LOW' },
  ];

  const filteredWorkers = defaultList.filter((w) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesTerm = !q
      || (w.name || '').toLowerCase().includes(q)
      || (w.worker_id || '').toLowerCase().includes(q)
      || (w.trade || '').toLowerCase().includes(q);
    const matchesTrade = tradeFilter === 'ALL' || w.trade === tradeFilter;
    const matchesStatus = statusFilter === 'ALL' || w.status === statusFilter;
    return matchesTerm && matchesTrade && matchesStatus;
  });

  const handleCreateWorker = (e) => {
    e.preventDefault();
    if (!newWorker.name.trim()) return;
    const created = {
      ...newWorker,
      status: 'ACTIVE',
      helmet_present: true,
      vest_present: true,
      shift_start: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      shift_hours: 0.1,
      compliance_score: 100.0,
      heart_rate_bpm: 76,
      fatigue_level: 'LOW',
    };
    setWorkerList((prev) => [created, ...prev]);
    setShowAddModal(false);
    setNewWorker({
      worker_id: `W-${Math.floor(100 + Math.random() * 900)}`,
      name: '',
      role: 'Structural Technician',
      trade: 'Structural Assembly',
      current_zone: 'Zone A - Main Work Area',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
            <Users className="w-6 h-6 text-amber-500" />
            Workforce
          </h2>
          <p className="text-sm text-slate-500">Click any worker card to open their full ID details.</p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 bg-amber-500 text-slate-950 px-4 py-2.5 rounded-lg text-xs font-bold cursor-pointer self-start md:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Register worker</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Headcount"
          value={`${summaryData?.active_on_site || defaultList.length} / ${summaryData?.total_workforce_headcount || defaultList.length}`}
          subtitle="On site"
          trend="Active shifts"
          icon={Users}
          color="blue"
        />
        <StatCard
          title="Site Productivity"
          value={`${summaryData?.site_productivity_index || 92.4}%`}
          subtitle="Work index"
          trend="On target"
          icon={Zap}
          color="amber"
        />
        <StatCard
          title="Avg Compliance"
          value={`${summaryData?.average_compliance_rating || 97.8}%`}
          subtitle="PPE score"
          trend="Grade A"
          icon={ShieldCheck}
          color="emerald"
        />
        <StatCard
          title="Avg Shift"
          value={`${summaryData?.average_shift_duration_hours || 6.6} hrs`}
          subtitle="Current rotation"
          trend="Standard"
          icon={Clock}
          color="purple"
        />
      </div>

      {/* Zone occupancy strip */}
      <div className="glass-panel p-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 mb-4 flex-wrap gap-2">
          <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-500" /> Zone Occupancy
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">{defaultList.length} active personnel</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(zonesOccupancy.length > 0 ? zonesOccupancy : [
            { zone_id: 'ZONE-A', zone_name: 'Main Assembly', zone_type: 'NORMAL', current_occupancy: 3, max_capacity: 10, utilization_pct: 30, status: 'OPTIMAL' },
            { zone_id: 'ZONE-CRANE', zone_name: 'Crane Perimeter', zone_type: 'RESTRICTED', current_occupancy: 1, max_capacity: 2, utilization_pct: 50, status: 'RESTRICTED' },
            { zone_id: 'ZONE-C', zone_name: 'Scaffold Edge', zone_type: 'HIGH_RISK', current_occupancy: 1, max_capacity: 3, utilization_pct: 33, status: 'HIGH RISK' },
          ]).map((zone) => (
            <div key={zone.zone_id} className="rounded-xl border border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-100 block truncate">{zone.zone_name}</span>
                  <span className="text-[11px] text-slate-500">{zone.zone_id}</span>
                </div>
                <span className="text-xs font-bold text-slate-100 tabular-nums shrink-0">
                  {zone.current_occupancy}/{zone.max_capacity}
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    zone.utilization_pct > 80 ? 'bg-red-500' : zone.utilization_pct > 50 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${zone.utilization_pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Search & Filter */}
      <div className="glass-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="cx-search-box flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            type="text"
            placeholder="Search by name, ID, or trade…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CustomSelect
            ariaLabel="Filter by trade"
            value={tradeFilter}
            options={TRADE_OPTIONS}
            onChange={setTradeFilter}
          />
          <LiquidTabs
            ariaLabel="Filter workers by status"
            value={statusFilter}
            onChange={setStatusFilter}
            items={[
              { id: 'ALL', label: 'All' },
              { id: 'ACTIVE', label: 'Active' },
              { id: 'ON_BREAK', label: 'On break' },
            ]}
          />
        </div>
      </div>

      {/* Brief ID-card previews */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {filteredWorkers.map((w, idx) => {
          const compliant = w.helmet_present !== false && w.vest_present !== false;
          const shortZone = String(w.current_zone || 'Site').split('-')[0].trim();
          const score = Number(w.compliance_score ?? 98);
          const statusLabel = w.status === 'ACTIVE' ? 'Active' : w.status === 'ON_BREAK' ? 'On break' : (w.status || 'Active');
          return (
            <button
              key={w.worker_id || idx}
              type="button"
              onClick={() => setSelectedWorker(w)}
              className="cx-stat text-left flex flex-col justify-between gap-4 cursor-pointer w-full"
              style={{ borderTop: `3px solid ${compliant ? '#ffd21f' : '#b42318'}` }}
            >
              <div className="flex items-start justify-between gap-3 w-full">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs shrink-0">
                    {w.worker_id?.slice(-3) || 'ID'}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-100 truncate">{w.name || `Worker ${w.worker_id}`}</div>
                    <div className="text-xs text-slate-500 truncate">{w.role || w.trade}</div>
                  </div>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 whitespace-nowrap border ${
                  w.status === 'ACTIVE'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}>
                  {statusLabel}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 w-full">
                <span className="truncate">{shortZone}</span>
                <span className={`font-bold tabular-nums ${score >= 95 ? 'text-emerald-400' : score >= 88 ? 'text-amber-400' : 'text-red-400'}`}>
                  {score.toFixed(0)}%
                </span>
              </div>

              <div className="flex items-center gap-2 w-full">
                <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  w.helmet_present !== false ? 'bg-slate-900 text-emerald-400 border-slate-700' : 'bg-red-500/10 text-red-400 border-red-500/30'
                }`}>
                  {w.helmet_present !== false ? <Check size={12} /> : <X size={12} />} Helmet
                </span>
                <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  w.vest_present !== false ? 'bg-slate-900 text-emerald-400 border-slate-700' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                }`}>
                  {w.vest_present !== false ? <Check size={12} /> : <X size={12} />} Vest
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Full Worker ID Card Modal */}
      {selectedWorker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedWorker(null)}
        >
          <div className="glass-panel w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="bg-amber-500 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-slate-950">
                <IdCard className="w-5 h-5" />
                <span className="text-xs font-bold uppercase tracking-wider">Site Personnel ID</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWorker(null)}
                className="text-slate-950 cursor-pointer cx-inline-btn"
                aria-label="Close ID card"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-amber-500/20 border-2 border-amber-500 flex items-center justify-center text-lg font-bold text-slate-100 shrink-0">
                  {selectedWorker.worker_id || 'ID'}
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl font-bold text-slate-100 leading-tight truncate">
                    {selectedWorker.name || `Worker ${selectedWorker.worker_id}`}
                  </h3>
                  <p className="text-sm text-slate-500 truncate">{selectedWorker.role || selectedWorker.trade}</p>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">{selectedWorker.trade || 'Field Operations'}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs border-t border-slate-800 pt-4">
                <div className="rounded-lg border border-slate-800 p-3">
                  <div className="text-slate-500 flex items-center gap-1"><MapPin size={12} /> Zone</div>
                  <div className="font-bold text-slate-100 mt-1">{selectedWorker.current_zone || 'Zone A'}</div>
                </div>
                <div className="rounded-lg border border-slate-800 p-3">
                  <div className="text-slate-500 flex items-center gap-1"><Clock size={12} /> Shift</div>
                  <div className="font-bold text-slate-100 mt-1 tabular-nums">
                    {selectedWorker.shift_hours ?? 6.5} hrs · {selectedWorker.shift_start || '07:30 AM'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 p-3">
                  <div className="text-slate-500 flex items-center gap-1"><HeartPulse size={12} /> Heart rate</div>
                  <div className="font-bold text-slate-100 mt-1 tabular-nums">
                    {selectedWorker.heart_rate_bpm ?? 78} BPM · {selectedWorker.fatigue_level || 'LOW'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 p-3">
                  <div className="text-slate-500 flex items-center gap-1"><AlertTriangle size={12} /> Compliance</div>
                  <div className="font-bold text-emerald-400 mt-1 tabular-nums">
                    {selectedWorker.compliance_score ?? 98}%
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 inline-flex items-center gap-2"><HardHat size={15} className="text-emerald-400" /> Hardhat</span>
                  <span className={`font-bold ${selectedWorker.helmet_present !== false ? 'text-emerald-400' : 'text-red-400'}`}>
                    {selectedWorker.helmet_present !== false ? 'Verified' : 'Missing'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 inline-flex items-center gap-2"><Shirt size={15} className="text-amber-400" /> High-vis vest</span>
                  <span className={`font-bold ${selectedWorker.vest_present !== false ? 'text-emerald-400' : 'text-red-400'}`}>
                    {selectedWorker.vest_present !== false ? 'Verified' : 'Missing'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedWorker(null)}
                className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Close ID Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Register Worker Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <div className="glass-panel max-w-md w-full p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-amber-500" />
                Register Worker
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-100 cursor-pointer cx-inline-btn"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateWorker} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-400 font-bold block mb-1.5">Full name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Samuel O'Connor"
                  value={newWorker.name}
                  onChange={(e) => setNewWorker({ ...newWorker, name: e.target.value })}
                  className="w-full rounded-lg p-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 font-bold block mb-1.5">Badge ID</label>
                  <input
                    type="text"
                    required
                    value={newWorker.worker_id}
                    onChange={(e) => setNewWorker({ ...newWorker, worker_id: e.target.value })}
                    className="w-full rounded-lg p-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-bold block mb-1.5">Trade</label>
                  <CustomSelect
                    fullWidth
                    pill={false}
                    ariaLabel="Assigned trade"
                    value={newWorker.trade}
                    options={REGISTER_TRADE_OPTIONS}
                    onChange={(val) => setNewWorker({ ...newWorker, trade: val, role: val })}
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-400 font-bold block mb-1.5">Assigned zone</label>
                <CustomSelect
                  fullWidth
                  pill={false}
                  ariaLabel="Assigned zone"
                  value={newWorker.current_zone}
                  options={ZONE_OPTIONS}
                  onChange={(val) => setNewWorker({ ...newWorker, current_zone: val })}
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-white border border-slate-700 text-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 text-slate-950 rounded-lg font-bold cursor-pointer"
                >
                  Register
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
