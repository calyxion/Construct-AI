import React, { useState, useEffect, useRef, useCallback } from 'react';
import Navbar from './components/Navbar';
import Sidebar, { MobileSubNav, MobileBottomNav } from './components/Sidebar';
import StatCard from './components/StatCard';
import AlertWidget from './components/AlertWidget';
import SafetyScoreCard from './components/SafetyScoreCard';
import LiquidTabs from './components/LiquidTabs';
import CameraFeedBox from './components/CameraFeedBox';

import LiveMonitoring from './pages/LiveMonitoringPage';
import UploadInspectionPage from './pages/UploadInspectionPage';
import AlertsPage from './pages/AlertsPage';
import WorkersPage from './pages/WorkersPage';
import ZonesPage from './pages/ZonesPage';
import Analytics from './pages/AnalyticsPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import PoseAnalysisPage from './pages/PoseAnalysisPage';
import FloorMapPage from './pages/FloorMapPage';
import VlmExplainerPage from './pages/VlmExplainerPage';
import IoTInterlocksPage from './pages/IoTInterlocksPage';
import BimDigitalTwinPage from './pages/BimDigitalTwinPage';
import CompliancePaymentsPage from './pages/CompliancePaymentsPage';
import WeeklyIntelligencePage from './pages/WeeklyIntelligencePage';
import AiAlertsPage from './pages/AiAlertsPage';
import axios from 'axios';
import { Camera } from 'lucide-react';

function CameraStatusBanner() {
  const [camStatus, setCamStatus] = useState({ is_dirty: false, sharpness: 0 });

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await axios.get('/api/camera/status');
        setCamStatus(res.data);
      } catch (e) { console.warn(e); }
    };
    fetchStatus();
    const int = setInterval(fetchStatus, 5000);
    return () => clearInterval(int);
  }, []);

  if (!camStatus.is_dirty) return null;

  return (
    <div className="bg-amber-500/20 border border-amber-500/50 p-3 mb-6 rounded-xl flex items-center gap-3 animate-pulse shadow-[0_0_20px_rgba(245,158,11,0.2)]">
      <div className="bg-amber-500 text-amber-950 p-2 rounded-lg">
        <AlertTriangle className="w-5 h-5" />
      </div>
      <div>
        <h4 className="text-amber-400 font-black text-sm uppercase tracking-wider">DIRTY LENS WARNING</h4>
        <p className="text-amber-500/80 text-xs font-mono">Camera #1 lens is severely obscured (Blur index: {camStatus.sharpness}). Please clean lens to restore AI accuracy.</p>
      </div>
    </div>
  );
}

import { Users, AlertTriangle, ShieldCheck, FileWarning, Clock, X, Server, Shield } from 'lucide-react';
import { 
  fetchMetrics, 
  fetchEvents, 
  fetchZones,
  fetchWorkforceWorkers,
  createWebSocket, 
  SCENARIO_DATA 
} from './services/api';

const DEFAULT_CAMERAS = [
  { id: 'CAM-01', name: 'Sector 4B', location: 'Zone A', streamUrl: '', defaultWebcam: true },
  { id: 'CAM-02', name: 'Crane Yard', location: 'Zone B', streamUrl: '', defaultWebcam: false },
  { id: 'CAM-03', name: 'Scaffold', location: 'Zone C', streamUrl: '', defaultWebcam: false },
];

function playAlarmTone() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(1040, ctx.currentTime);
    osc.frequency.setValueAtTime(760, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.45);
  } catch (_) {}
}

export default function App() {
  const mainRef = useRef(null);
  const [activeTab, setTab] = useState(() => window.location.hash.slice(1) || 'dashboard');
  const [overviewCam, setOverviewCam] = useState('CAM-01');
  const [streamStatus, setStreamStatus] = useState({});
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('cx_theme') || 'light');
  const [timeFormat, setTimeFormat] = useState(() => localStorage.getItem('cx_time_format') || '12h');
  const [autoSiren, setAutoSiren] = useState(() => localStorage.getItem('cx_auto_siren') !== 'false');
  const [autoNotify, setAutoNotify] = useState(() => localStorage.getItem('cx_auto_notify') !== 'false');
  const [cameras, setCameras] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('cx_cameras') || 'null');
      return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_CAMERAS;
    } catch (_) {
      return DEFAULT_CAMERAS;
    }
  });
  const autoSirenRef = useRef(autoSiren);
  const autoNotifyRef = useRef(autoNotify);
  autoSirenRef.current = autoSiren;
  autoNotifyRef.current = autoNotify;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('cx_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('cx_time_format', timeFormat);
  }, [timeFormat]);

  useEffect(() => {
    localStorage.setItem('cx_auto_siren', String(autoSiren));
  }, [autoSiren]);

  useEffect(() => {
    localStorage.setItem('cx_auto_notify', String(autoNotify));
  }, [autoNotify]);

  useEffect(() => {
    localStorage.setItem('cx_cameras', JSON.stringify(cameras));
  }, [cameras]);

  const showToast = useCallback((message, tone = 'info') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const setActiveTab = useCallback((tab) => { window.location.hash = tab; }, []);
  useEffect(() => {
    const poll = async () => {
      try {
        const res = await fetch('/api/stream/status');
        if (res.ok) {
          const data = await res.json();
          setStreamStatus(data.cameras || {});
        }
      } catch (_) {}
    };
    poll();
    const id = setInterval(poll, 2500);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const onHash = () => {
      setTab(window.location.hash.slice(1) || 'dashboard');
      if (mainRef.current) mainRef.current.scrollTop = 0;
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [activeScenario, setActiveScenario] = useState('scenario_1');
  const [metrics, setMetrics] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [riskStatus, setRiskStatus] = useState(null);
  const [zones, setZones] = useState([]);
  const [wsStatus, setWsStatus] = useState('connecting');

  const wsRef = useRef(null);
  const [liveClock, setLiveClock] = useState('');

  // Live clock (bold, 12h with AM/PM or 24h)
  useEffect(() => {
    const updateClock = () =>
      setLiveClock(
        new Date().toLocaleTimeString('en-US', {
          hour12: timeFormat === '12h',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    updateClock();
    const t = setInterval(updateClock, 1000);
    return () => clearInterval(t);
  }, [timeFormat]);

  // Load Scenario Data or backend data
  const applyScenarioData = useCallback((scenarioKey) => {
    const sc = SCENARIO_DATA[scenarioKey] || SCENARIO_DATA.scenario_1;
    setMetrics(sc.metrics);
    setWorkers(sc.workers);
    setAlerts(sc.alerts);
    setRiskStatus(sc.riskStatus);
  }, []);

  const refreshBackendData = useCallback(async () => {
    try {
      const [m, e, z, w] = await Promise.all([
        fetchMetrics(),
        fetchEvents({ limit: 50 }),
        fetchZones(),
        fetchWorkforceWorkers(),
      ]);

      if (m) {
        setMetrics(m);
        const score = Math.round(m.safety_score ?? 84);
        setRiskStatus({
          overall_score: score,
          risk_level: score > 85 ? 'SAFE' : score > 60 ? 'MODERATE' : 'CRITICAL',
          recommendations: [score > 85 ? 'Maintain current compliance standards.' : 'Require immediate PPE compliance inspection.'],
          breakdown: {
            missing_helmet_penalties: (m.events_by_type?.NO_HELMET || 0) * 15,
            missing_vest_penalties: (m.events_by_type?.NO_VEST || 0) * 10,
            restricted_zone_penalties: (m.events_by_type?.RESTRICTED_ENTRY || 0) * 20,
            fall_penalties: (m.events_by_type?.POSSIBLE_FALL || 0) * 30,
          },
        });
      }
      if (Array.isArray(e)) {
        setAlerts(e);
      }
      if (Array.isArray(z)) {
        setZones(z);
      }
      if (Array.isArray(w) && w.length > 0) {
        setWorkers(w);
      }
    } catch (err) {
      console.warn('[App] Backend data refresh note:', err.message);
    }
  }, []);

  // Handle Scenario Switcher (loads built-in sample data explicitly)
  const handleScenarioChange = (newScenario) => {
    setActiveScenario(newScenario);
    applyScenarioData(newScenario);
  };

  // Load real DB state immediately on mount + lightweight fallback poll
  useEffect(() => {
    refreshBackendData();
    const interval = setInterval(refreshBackendData, 10000);
    return () => clearInterval(interval);
  }, [refreshBackendData]);

  // WebSocket real-time DB sync across all mutations & external DB changes
  useEffect(() => {
    wsRef.current = createWebSocket(
      (msg) => {
        if (msg.type === 'NEW_EVENT' && msg.event) {
          setAlerts((prev) => [msg.event, ...prev.filter((e) => e.id !== msg.event.id)]);
          const sev = String(msg.event.severity || '').toUpperCase();
          const label = String(msg.event.event_type || 'Alert').replace(/_/g, ' ');
          if (autoNotifyRef.current) {
            showToast(`${sev}: ${label}${msg.event.zone_id ? ` · ${msg.event.zone_id}` : ''}`, sev === 'CRITICAL' ? 'danger' : 'info');
          }
          if (sev === 'CRITICAL' && autoSirenRef.current) {
            playAlarmTone();
            axios.post('/api/iot/siren/trigger').catch(() => {});
          }
          refreshBackendData();
        } else if (msg.type === 'EVENT_UPDATED' && msg.event) {
          setAlerts((prev) => prev.map((e) => (e.id === msg.event.id ? msg.event : e)));
          refreshBackendData();
        } else if (msg.type === 'BULK_UPDATE' && Array.isArray(msg.updated_ids)) {
          const ids = new Set(msg.updated_ids);
          setAlerts((prev) => prev.map((e) => (ids.has(e.id) ? { ...e, status: msg.new_status } : e)));
          refreshBackendData();
        } else if (msg.type === 'WORKER_CREATED' && msg.worker) {
          setWorkers((prev) => {
            if (prev.some((w) => w.worker_id === msg.worker.worker_id)) return prev;
            return [...prev, msg.worker];
          });
          refreshBackendData();
        } else if (msg.type === 'RISK_UPDATE' || msg.type === 'DB_SYNC') {
          refreshBackendData();
        }
      },
      (status) => {
        setWsStatus(status);
        if (status === 'connected') {
          refreshBackendData();
        }
      }
    );

    return () => wsRef.current?.close();
  }, [refreshBackendData]);

  // Receive live simulated restricted-zone breach alerts from Floor Map & 3D BIM
  useEffect(() => {
    const onBreach = (e) => {
      const alert = e.detail;
      if (!alert) return;
      setAlerts((prev) => [alert, ...prev.filter((a) => a.id !== alert.id)].slice(0, 60));
      if (autoNotifyRef.current) {
        showToast(`Critical: ${alert.worker_id} entered ${alert.zone_id} (simulated)`, 'danger');
      }
      if (autoSirenRef.current) {
        playAlarmTone();
      }
    };
    window.addEventListener('cx-zone-breach', onBreach);
    return () => window.removeEventListener('cx-zone-breach', onBreach);
  }, [showToast, playAlarmTone]);

  const handleUpdateAlert = (alertId, newStatus) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, status: newStatus } : a))
    );
  };

  const openAlertsCount = alerts.filter(a => (a.status || 'OPEN') === 'OPEN').length;

  return (
    <div className="cx-shell bg-white text-slate-100 selection:bg-amber-500 selection:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        openAlertsCount={openAlertsCount}
        wsStatus={wsStatus}
        onProfileClick={() => setProfileOpen(true)}
      />

      <div className="cx-content-col">
        <Navbar
          activeTab={activeTab}
          activeScenario={activeScenario}
          onScenarioChange={handleScenarioChange}
          wsStatus={wsStatus}
          onUploadClick={() => setActiveTab('upload')}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          liveClock={liveClock}
          workers={workers}
          zones={zones}
          alerts={alerts}
          onNavigate={setActiveTab}
        />

        <MobileSubNav activeTab={activeTab} setActiveTab={setActiveTab} />

        {toast && (
          <div className="cx-toast" role="status">
            <AlertTriangle size={16} color={toast.tone === 'danger' ? '#f87171' : '#ffd21f'} className="shrink-0" />
            <span>{toast.message}</span>
          </div>
        )}

        <main ref={mainRef} className="cx-main-scroll">
          <div key={activeTab} className="cx-page px-6 py-6 max-w-7xl mx-auto w-full min-w-0">
          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-2xl font-bold tracking-tight text-slate-100">Site Safety Overview</h2>
                  <p className="text-sm text-slate-500">Live site monitoring and active alerts.</p>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <div className="flex items-center gap-2 glass-panel rounded-full px-3 py-1.5 text-xs">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span className="text-emerald-400 font-semibold">{cameras.length} cameras</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch">
                <StatCard
                  title="Workers Monitored"
                  value={metrics?.active_workers ?? workers.length ?? 4}
                  subtitle="Active on site"
                  icon={Users}
                  color="blue"
                  trend="+2 personnel"
                  onClick={() => setActiveTab('workers')}
                />
                <StatCard
                  title="Active Alerts"
                  value={openAlertsCount}
                  subtitle="Needs attention"
                  icon={AlertTriangle}
                  color={openAlertsCount > 0 ? "red" : "emerald"}
                  trend={openAlertsCount > 0 ? "+1 critical" : "Clear"}
                  onClick={() => setActiveTab('alerts')}
                />
                <StatCard
                  title="Safety Score"
                  value={`${riskStatus?.overall_score ?? 84}/100`}
                  subtitle={riskStatus?.risk_level ?? 'Moderate'}
                  icon={ShieldCheck}
                  color={riskStatus?.risk_level === 'SAFE' ? 'emerald' : riskStatus?.risk_level === 'CRITICAL' ? 'red' : 'amber'}
                  trend="Real-time"
                  onClick={() => setActiveTab('analytics')}
                />
                <StatCard
                  title="Violations Today"
                  value={metrics?.total_events_today ?? alerts.length ?? 4}
                  subtitle="Logged incidents"
                  icon={FileWarning}
                  color="amber"
                  trend="-15% vs yesterday"
                  onClick={() => setActiveTab('reports')}
                />
              </div>

              {/* Parallel Row: Camera Preview + Safety Risk Index (equal height) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                <div className="lg:col-span-2 flex">
                  <div className="glass-panel p-5 w-full flex flex-col">
                    <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 gap-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${streamStatus[overviewCam]?.live ? 'bg-emerald-500' : 'bg-slate-700'}`}></span>
                        <h3 className="text-xs font-bold text-slate-100 whitespace-nowrap">Live Camera Preview</h3>
                      </div>
                      <LiquidTabs
                        ariaLabel="Select preview camera"
                        value={overviewCam}
                        onChange={setOverviewCam}
                        items={cameras.slice(0, 4).map((cam) => ({
                          id: cam.id,
                          label: cam.id,
                          dot: Boolean(streamStatus[cam.id]?.live || cam.streamUrl),
                        }))}
                      />
                    </div>

                    <CameraFeedBox
                      cameraId={overviewCam}
                      isLiveRemote={Boolean(streamStatus[overviewCam]?.live)}
                      localWebcamActive={Boolean(streamStatus[overviewCam]?.local_webcam)}
                      streamUrl={cameras.find((c) => c.id === overviewCam)?.streamUrl || ''}
                      defaultWebcam={Boolean(cameras.find((c) => c.id === overviewCam)?.defaultWebcam)}
                      className="mt-4 flex-1 aspect-video lg:aspect-auto lg:min-h-[340px]"
                    />
                  </div>
                </div>

                <div className="flex">
                  <SafetyScoreCard riskStatus={riskStatus} />
                </div>
              </div>

              {/* Full-width Alert Feed aligned cleanly under both parallel panels */}
              <AlertWidget alerts={alerts} />
            </div>
          )}

          {/* Live Monitoring Tab */}
          {activeTab === 'live' && (
            <LiveMonitoring 
              workers={workers} 
              alerts={alerts} 
              riskStatus={riskStatus} 
              cameras={cameras}
            />
          )}

          {/* Upload & Inspect Tab */}
          {activeTab === 'upload' && (
            <UploadInspectionPage />
          )}

          {/* Alerts Tab */}
          {activeTab === 'alerts' && (
            <AlertsPage 
              alerts={alerts} 
              onRefresh={refreshBackendData} 
              onUpdateAlert={handleUpdateAlert}
            />
          )}

          {/* Workers & Workforce Hub Tab */}
          {activeTab === 'workers' && (
            <WorkersPage workers={workers} />
          )}

          {/* Zones Tab */}
          {activeTab === 'zones' && (
            <ZonesPage zones={zones} />
          )}

          {/* Analytics Tab */}
          {activeTab === 'analytics' && (
            <Analytics alerts={alerts} workers={workers} metrics={metrics} />
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && (
            <ReportsPage riskStatus={riskStatus} metrics={metrics} />
          )}

          {/* Settings Tab */}
          {activeTab === 'settings' && (
            <SettingsPage
              wsStatus={wsStatus}
              theme={theme}
              setTheme={setTheme}
              timeFormat={timeFormat}
              setTimeFormat={setTimeFormat}
              autoSiren={autoSiren}
              setAutoSiren={setAutoSiren}
              autoNotify={autoNotify}
              setAutoNotify={setAutoNotify}
              cameras={cameras}
              setCameras={setCameras}
              onReconnectWs={refreshBackendData}
            />
          )}

          {activeTab === 'pose' && <PoseAnalysisPage />}
          {activeTab === 'floormap' && <FloorMapPage />}
          {activeTab === 'vlm' && <VlmExplainerPage />}
          {activeTab === 'iot' && <IoTInterlocksPage autoSiren={autoSiren} setAutoSiren={setAutoSiren} />}
          {activeTab === 'bim' && <BimDigitalTwinPage />}
          {activeTab === 'payments' && <CompliancePaymentsPage />}
          {activeTab === 'intelligence' && <WeeklyIntelligencePage />}
          {activeTab === 'ai_alerts' && <AiAlertsPage alerts={alerts} />}
          </div>
        </main>
      </div>

      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        openAlertsCount={openAlertsCount}
      />

      {/* Site Operator Profile Modal */}
      {profileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="glass-panel w-full max-w-sm p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 font-bold flex items-center justify-center text-base">
                  AI
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-100 leading-tight">Site Operator</h3>
                  <p className="text-xs text-slate-500">Sector 4B · Safety Desk</p>
                </div>
              </div>
              <button
                type="button"
                className="cx-inline-btn text-slate-400 hover:text-slate-100 cursor-pointer"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2.5 text-sm border-t border-slate-800 pt-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Access</span>
                <span className="font-semibold text-slate-100 inline-flex items-center gap-1.5">
                  <Shield size={14} className="text-emerald-400" /> Localhost trusted
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Live updates</span>
                <span className={`font-semibold inline-flex items-center gap-1.5 ${wsStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'}`}>
                  <Server size={14} /> {wsStatus === 'connected' ? 'Connected' : 'Disconnected'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cameras configured</span>
                <span className="font-semibold text-slate-100 tabular-nums">{cameras.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Theme / Clock</span>
                <span className="font-semibold text-slate-100">{theme === 'dark' ? 'Dark' : 'Light'} · {timeFormat === '12h' ? '12-hour' : '24-hour'}</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setActiveTab('settings');
                }}
                className="flex-1 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Open Settings
              </button>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}









