import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Save,
  RefreshCw,
  CheckCircle,
  Camera,
  Plus,
  Trash2,
  Volume2,
  Bell,
  Server,
  Clock,
  Sun,
  Moon,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import axios from 'axios';
import LiquidTabs from '../components/LiquidTabs';
import CustomSelect from '../components/CustomSelect';

const ZONE_OPTIONS = [
  { value: 'Zone A', label: 'Zone A' },
  { value: 'Zone B', label: 'Zone B' },
  { value: 'Zone C', label: 'Zone C' },
];

const RES_OPTIONS = [
  { value: 256, label: '256px · Fast' },
  { value: 320, label: '320px · Balanced' },
  { value: 480, label: '480px · High accuracy' },
  { value: 640, label: '640px · Maximum' },
];

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      style={{ minHeight: '26px', borderRadius: '9999px' }}
      aria-label={label}
      className={`w-12 h-6 relative cursor-pointer shrink-0 border-0 ${checked ? 'bg-amber-500' : 'bg-slate-700'}`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export default function SettingsPage({
  wsStatus = 'disconnected',
  theme = 'light',
  setTheme,
  timeFormat = '12h',
  setTimeFormat,
  autoSiren = true,
  setAutoSiren,
  autoNotify = true,
  setAutoNotify,
  cameras = [],
  setCameras,
  onReconnectWs,
}) {
  const [health, setHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [streamMap, setStreamMap] = useState({});
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [testSoundPlaying, setTestSoundPlaying] = useState(false);

  const [newCam, setNewCam] = useState({ id: '', name: '', zone: 'Zone A', streamUrl: '', defaultWebcam: false });

  // Advanced detection sliders (kept collapsed so Settings stays clean)
  const [yoloConf, setYoloConf] = useState(0.35);
  const [helmetConf, setHelmetConf] = useState(0.55);
  const [vestConf, setVestConf] = useState(0.40);
  const [inferenceSize, setInferenceSize] = useState(320);

  const loadHealth = async () => {
    setHealthLoading(true);
    try {
      const [h, s] = await Promise.all([
        axios.get('/api/health'),
        axios.get('/api/stream/status').catch(() => ({ data: {} })),
      ]);
      setHealth(h.data);
      setStreamMap(s.data?.cameras || {});
    } catch {
      setHealth({ status: 'unreachable' });
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    loadHealth();
    const timer = setInterval(loadHealth, 10000);
    return () => clearInterval(timer);
  }, []);

  const handleSaveAdvanced = () => {
    localStorage.setItem(
      'constructai_settings',
      JSON.stringify({ yoloConf, helmetConf, vestConf, inferenceSize })
    );
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleTestSound = () => {
    setTestSoundPlaying(true);
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.55);
    } catch {}
    setTimeout(() => setTestSoundPlaying(false), 700);
  };

  const handleAddCamera = (e) => {
    e.preventDefault();
    if (!setCameras) return;
    const nextId = newCam.id.trim().toUpperCase() || `CAM-${String(cameras.length + 1).padStart(2, '0')}`;
    if (cameras.some((c) => c.id === nextId)) return;
    setCameras((prev) => [
      ...prev,
      {
        id: nextId,
        name: newCam.name.trim() || `Camera ${nextId}`,
        zone: newCam.zone,
        streamUrl: newCam.streamUrl.trim(),
        defaultWebcam: Boolean(newCam.defaultWebcam),
      },
    ]);
    setNewCam({ id: '', name: '', zone: 'Zone A', streamUrl: '', defaultWebcam: false });
  };

  const updateCamera = (id, patch) => {
    if (!setCameras) return;
    setCameras((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeCamera = (id) => {
    if (!setCameras || cameras.length <= 1) return;
    setCameras((prev) => prev.filter((c) => c.id !== id));
  };

  const isHealthy = health?.status === 'ok' || health?.status === 'healthy';

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
          <Sliders className="w-6 h-6 text-amber-500" />
          Settings
        </h2>
        <p className="text-sm text-slate-500">Appearance, clock format, cameras, alerts, and backend status.</p>
      </div>

      {savedSuccess && (
        <div className="glass-panel border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 px-4 py-3 text-xs font-semibold flex items-center gap-2">
          <CheckCircle className="w-4 h-4" /> Settings saved.
        </div>
      )}

      {/* Row 1: Appearance & Clock + Alerts & Automation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-6 space-y-5">
          <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2 pb-3 border-b border-slate-800/80">
            <Clock className="w-4 h-4 text-amber-500" /> Appearance & Time
          </h3>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-slate-100">Dark mode</div>
              <div className="text-xs text-slate-500">Switch between light and dark theme.</div>
            </div>
            <button
              type="button"
              onClick={() => setTheme && setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-slate-700 bg-white text-slate-100 text-xs font-bold cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-800/60">
            <div>
              <div className="text-sm font-bold text-slate-100">Clock format</div>
              <div className="text-xs text-slate-500">Used on live overview timestamps.</div>
            </div>
            <LiquidTabs
              ariaLabel="Clock format"
              value={timeFormat}
              onChange={(v) => setTimeFormat && setTimeFormat(v)}
              items={[
                { id: '12h', label: '12-hour' },
                { id: '24h', label: '24-hour' },
              ]}
            />
          </div>
        </div>

        <div className="glass-panel p-6 space-y-5">
          <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2 pb-3 border-b border-slate-800/80">
            <Bell className="w-4 h-4 text-amber-500" /> Alerts & Automation
          </h3>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-slate-100">Auto-notifications</div>
              <div className="text-xs text-slate-500">Show live banner alerts when incidents arrive.</div>
            </div>
            <Toggle checked={autoNotify} onChange={(v) => setAutoNotify && setAutoNotify(v)} label="Toggle auto notifications" />
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-800/60">
            <div>
              <div className="text-sm font-bold text-slate-100">Auto-siren on critical</div>
              <div className="text-xs text-slate-500">Sound alarm and trigger relay on critical events.</div>
            </div>
            <Toggle checked={autoSiren} onChange={(v) => setAutoSiren && setAutoSiren(v)} label="Toggle auto siren" />
          </div>

          <button
            type="button"
            onClick={handleTestSound}
            disabled={testSoundPlaying}
            className="w-full py-2.5 rounded-lg border border-slate-700 bg-white text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Volume2 className="w-4 h-4 text-amber-500" />
            {testSoundPlaying ? 'Playing tone…' : 'Test alarm sound'}
          </button>
        </div>
      </div>

      {/* Row 2: Camera Manager */}
      <div className="glass-panel p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 flex-wrap gap-2">
          <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2">
            <Camera className="w-4 h-4 text-amber-500" /> Cameras & Local Network Links
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">{cameras.length} configured</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cameras.map((cam) => {
            const isRemoteLive = Boolean(streamMap[cam.id]?.live);
            return (
              <div key={cam.id} className="rounded-xl border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-amber-500">{cam.id}</span>
                    <div className="text-sm font-bold text-slate-100 truncate">{cam.name}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      cam.defaultWebcam || isRemoteLive || cam.streamUrl
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-slate-800 text-slate-500'
                    }`}>
                      {isRemoteLive ? 'Live' : cam.defaultWebcam ? 'Webcam' : cam.streamUrl ? 'Linked' : 'Idle'}
                    </span>
                    {cameras.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCamera(cam.id)}
                        className="text-slate-500 hover:text-red-400 cursor-pointer cx-inline-btn"
                        aria-label={`Remove ${cam.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {cam.id === 'CAM-01' ? (
                  <p className="text-xs text-slate-500">
                    Built-in device webcam (controlled from Overview or Live feed with Start cam / Stop).
                  </p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-slate-500 block">LAN endpoint URL (optional)</label>
                      <input
                        type="url"
                        value={cam.streamUrl || ''}
                        onChange={(e) => updateCamera(cam.id, { streamUrl: e.target.value })}
                        placeholder="http://192.168.1.50:8080/video"
                        className="w-full rounded-lg px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(cam.defaultWebcam)}
                        onChange={(e) => updateCamera(cam.id, { defaultWebcam: e.target.checked })}
                        className="accent-amber-500"
                      />
                      Allow device webcam
                    </label>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAddCamera} className="pt-4 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1">Camera ID</label>
            <input
              type="text"
              value={newCam.id}
              onChange={(e) => setNewCam((p) => ({ ...p, id: e.target.value }))}
              placeholder="CAM-04"
              className="w-full rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1">Name</label>
            <input
              type="text"
              value={newCam.name}
              onChange={(e) => setNewCam((p) => ({ ...p, name: e.target.value }))}
              placeholder="Gate Entry"
              className="w-full rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1">Zone</label>
            <CustomSelect
              fullWidth
              pill={false}
              ariaLabel="Camera zone"
              value={newCam.zone}
              options={ZONE_OPTIONS}
              onChange={(val) => setNewCam((p) => ({ ...p, zone: val }))}
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1">LAN stream URL</label>
            <input
              type="url"
              value={newCam.streamUrl}
              onChange={(e) => setNewCam((p) => ({ ...p, streamUrl: e.target.value }))}
              placeholder="http://192.168.1.x:8080/video"
              className="w-full rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add camera
          </button>
        </form>
      </div>

      {/* Row 3: Backend Health Monitor */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 flex-wrap gap-2">
          <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2">
            <Server className="w-4 h-4 text-emerald-400" /> Backend Health Monitor
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadHealth}
              disabled={healthLoading}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-white text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
              Check now
            </button>
            {onReconnectWs && (
              <button
                type="button"
                onClick={onReconnectWs}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Sync data
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="rounded-xl border border-slate-800 p-4">
            <div className="text-slate-500">API Server</div>
            <div className={`text-base font-bold mt-1 ${isHealthy ? 'text-emerald-400' : 'text-red-400'}`}>
              {health ? (isHealthy ? 'Healthy' : 'Offline') : 'Checking…'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 p-4">
            <div className="text-slate-500">Live Socket</div>
            <div className={`text-base font-bold mt-1 capitalize ${wsStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'}`}>
              {wsStatus}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 p-4">
            <div className="text-slate-500">Stored Events</div>
            <div className="text-base font-bold text-slate-100 mt-1 tabular-nums">
              {health?.database?.total_events ?? '—'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 p-4">
            <div className="text-slate-500">Zones / Workers</div>
            <div className="text-base font-bold text-slate-100 mt-1 tabular-nums">
              {health?.database?.zones ?? health?.zones ?? '—'} / {health?.database?.workers ?? health?.workers ?? '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Collapsed Advanced Detection Settings */}
      <div className="glass-panel overflow-hidden mt-6 mb-8">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between text-left cursor-pointer cx-inline-btn"
        >
          <div>
            <div className="text-sm font-bold text-slate-100">Advanced detection settings</div>
            <div className="text-xs text-slate-500">Optional confidence thresholds and inference size.</div>
          </div>
          {showAdvanced ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </button>

        {showAdvanced && (
          <div className="px-6 pb-6 pt-3 border-t border-slate-800/80 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1.5">
                  <span>Person confidence</span>
                  <span className="font-bold tabular-nums">{Math.round(yoloConf * 100)}%</span>
                </div>
                <input type="range" min={0.1} max={0.95} step={0.05} value={yoloConf} onChange={(e) => setYoloConf(parseFloat(e.target.value))} className="w-full accent-amber-500 cursor-pointer" />
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1.5">
                  <span>Helmet confidence</span>
                  <span className="font-bold tabular-nums">{Math.round(helmetConf * 100)}%</span>
                </div>
                <input type="range" min={0.3} max={0.95} step={0.05} value={helmetConf} onChange={(e) => setHelmetConf(parseFloat(e.target.value))} className="w-full accent-amber-500 cursor-pointer" />
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1.5">
                  <span>Vest confidence</span>
                  <span className="font-bold tabular-nums">{Math.round(vestConf * 100)}%</span>
                </div>
                <input type="range" min={0.25} max={0.9} step={0.05} value={vestConf} onChange={(e) => setVestConf(parseFloat(e.target.value))} className="w-full accent-amber-500 cursor-pointer" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Inference resolution</label>
                <CustomSelect
                  fullWidth
                  pill={false}
                  ariaLabel="Inference resolution"
                  value={inferenceSize}
                  options={RES_OPTIONS}
                  onChange={(v) => setInferenceSize(Number(v))}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveAdvanced}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" /> Save calibration
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
