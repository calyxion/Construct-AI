import React, { useState, useEffect } from 'react';
import { ShieldAlert, Volume2, StopCircle, PowerOff, Zap, Radio } from 'lucide-react';
import axios from 'axios';
import { startSirenAudio, stopSirenAudio } from '../utils/sirenAudio';

export default function IoTInterlocksPage({ autoSiren = true, setAutoSiren }) {
  const [iotStatus, setIotStatus] = useState({
    siren_active: false,
    crane_estop_engaged: false,
    modbus_connected: false,
    mode: 'simulated',
  });
  const [isLoading, setIsLoading] = useState(false);

  const fetchStatus = async () => {
    try {
      const res = await axios.get('/api/iot/status');
      if (res.data) setIotStatus((prev) => ({ ...prev, ...res.data }));
    } catch (e) {
      console.warn(e);
    }
  };

  useEffect(() => {
    if (iotStatus.siren_active) startSirenAudio();
    else stopSirenAudio();
    return () => stopSirenAudio();
  }, [iotStatus.siren_active]);

  useEffect(() => {
    fetchStatus();
    const timer = setInterval(fetchStatus, 2000);
    return () => clearInterval(timer);
  }, []);

  const runAction = async (url) => {
    setIsLoading(true);
    if (url.includes('/siren/reset')) stopSirenAudio();
    if (url.includes('/siren/trigger')) startSirenAudio();
    try {
      await axios.post(url);
      await fetchStatus();
    } finally {
      setIsLoading(false);
    }
  };

  const connected = Boolean(iotStatus.modbus_connected);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-amber-500" /> Safety Relays & Siren
          </h2>
          <p className="text-sm text-slate-500">
            Control site alarm sirens and crane emergency stops.
          </p>
        </div>

        <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border self-start md:self-auto ${
          connected
            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
        }`}>
          <Radio className="w-3.5 h-3.5" />
          {connected ? 'Hardware connected' : 'Simulated relay'}
        </span>
      </div>

      {/* Auto-siren toggle */}
      {typeof setAutoSiren === 'function' && (
        <div className="glass-panel p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-slate-100">Auto-trigger siren on critical alerts</div>
            <div className="text-xs text-slate-500 mt-0.5">Automatically activates the siren relay when a critical incident arrives.</div>
          </div>
          <button
            type="button"
            onClick={() => setAutoSiren((v) => !v)}
            style={{ minHeight: '26px', borderRadius: '9999px' }}
            aria-label="Toggle auto siren"
            className={`w-12 h-6 relative cursor-pointer shrink-0 border-0 ${autoSiren ? 'bg-amber-500' : 'bg-slate-700'}`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                autoSiren ? 'translate-x-6' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Siren Relay */}
        <div className={`glass-panel p-6 space-y-6 ${iotStatus.siren_active ? 'border-red-500/50 bg-red-500/5' : ''}`}>
          <div className="flex justify-between items-start gap-3">
            <div className="flex items-center gap-3">
              <div className={`p-3 rounded-xl ${iotStatus.siren_active ? 'bg-red-500/15 text-red-400' : 'bg-slate-900 text-slate-400'}`}>
                <Volume2 className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-100">Site Siren</h3>
                <p className="text-xs text-slate-500">Acoustic warning relay</p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              iotStatus.siren_active
                ? 'bg-red-500 text-white border-red-500'
                : 'bg-slate-900 border-slate-700 text-slate-500'
            }`}>
              {iotStatus.siren_active ? 'Active' : 'Standby'}
            </span>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => runAction('/api/iot/siren/trigger')}
              disabled={iotStatus.siren_active || isLoading}
              className="flex-1 py-2.5 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 cursor-pointer disabled:opacity-45"
            >
              Trigger siren
            </button>
            <button
              type="button"
              onClick={() => runAction('/api/iot/siren/reset')}
              disabled={!iotStatus.siren_active || isLoading}
              className="flex-1 py-2.5 rounded-lg border border-slate-700 bg-white text-slate-100 text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              Reset siren
            </button>
          </div>
        </div>

        {/* Crane E-Stop */}
        <div className={`glass-panel p-6 space-y-6 ${iotStatus.crane_estop_engaged ? 'border-red-500/50 bg-red-500/5' : ''}`}>
          <div className="flex justify-between items-start gap-3">
            <div className="flex items-center gap-3">
              <div className={`p-3 rounded-xl ${iotStatus.crane_estop_engaged ? 'bg-red-500/15 text-red-400' : 'bg-slate-900 text-slate-400'}`}>
                <StopCircle className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-100">Crane E-Stop</h3>
                <p className="text-xs text-slate-500">Emergency stop interlock · CRANE-01</p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              iotStatus.crane_estop_engaged
                ? 'bg-red-500 text-white border-red-500'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}>
              {iotStatus.crane_estop_engaged ? 'Halted' : 'Operational'}
            </span>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => runAction('/api/iot/crane/estop/CRANE-01')}
              disabled={iotStatus.crane_estop_engaged || isLoading}
              className="flex-1 py-2.5 rounded-lg text-xs font-bold bg-red-600 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <PowerOff className="w-4 h-4" /> Halt crane
            </button>
            <button
              type="button"
              onClick={() => runAction('/api/iot/crane/reset/CRANE-01')}
              disabled={!iotStatus.crane_estop_engaged || isLoading}
              className="flex-1 py-2.5 rounded-lg border border-slate-700 bg-white text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Zap className="w-4 h-4" /> Restore
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
