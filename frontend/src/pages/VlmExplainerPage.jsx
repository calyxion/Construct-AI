import { ClipboardList as IcoClipboardList } from 'lucide-react';
import React, { useState } from 'react';
import { Brain, Sparkles, RefreshCw, Shield, AlertTriangle, BookOpen, Gavel, ChevronDown, ChevronUp, Zap, Upload, X } from 'lucide-react';
import axios from 'axios';

const EVENT_TYPES = [
  { value: 'NO_HELMET',           label: 'No Helmet',               severity: 'HIGH',     color: 'amber' },
  { value: 'NO_VEST',             label: 'No Safety Vest',           severity: 'MEDIUM',   color: 'yellow' },
  { value: 'RESTRICTED_ENTRY',    label: 'Restricted Zone Entry',    severity: 'CRITICAL', color: 'red' },
  { value: 'POSSIBLE_FALL',       label: 'Possible Worker Fall',     severity: 'CRITICAL', color: 'red' },
  { value: 'MACHINERY_PROXIMITY', label: 'Machinery Proximity',      severity: 'HIGH',     color: 'orange' },
  { value: 'ERGONOMIC_RISK',      label: 'Ergonomic Posture Risk',   severity: 'MEDIUM',   color: 'amber' },
];

const SEV_STYLES = {
  CRITICAL: { cls: 'bg-red-500/10 border-red-500/40 text-red-400', badge: 'bg-red-500 text-white' },
  HIGH:     { cls: 'bg-amber-500/10 border-amber-500/40 text-amber-400', badge: 'bg-amber-500 text-slate-950' },
  MEDIUM:   { cls: 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400', badge: 'bg-yellow-500 text-slate-950' },
};



export default function VlmExplainerPage() {
  const [eventType, setEventType] = useState('NO_HELMET');
  const [workerId, setWorkerId] = useState('W-103');
  const [zone, setZone] = useState('Zone B - Crane Area');
  const [confidence, setConfidence] = useState(0.94);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [usedDemo, setUsedDemo] = useState(false);

  const handleGenerate = async () => {
    setIsLoading(true);
    setResult(null);
    try {
      const payload = { event_type: eventType, worker_id: workerId, zone, confidence };
      if (selectedFile) {
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const b64 = ev.target.result.split(',')[1];
          payload.image_base64 = b64;
          const resp = await axios.post('/api/vlm/explain', payload, { timeout: 30000 });
          setResult(resp.data);
          setUsedDemo(false);
          setIsLoading(false);
        };
        reader.readAsDataURL(selectedFile);
        return;
      }
      const resp = await axios.get(`/api/vlm/explain-text/${eventType}?worker_id=${workerId}&zone=${encodeURIComponent(zone)}`, { timeout: 10000 });
      setResult(resp.data);
      setUsedDemo(false);
    } catch (err) {
      console.error(err);
      alert('Error generating report: ' + (err.response?.data?.detail || err.message));
    }
    setIsLoading(false);
  };

  const selectedEvent = EVENT_TYPES.find(e => e.value === eventType);
  const sevStyle = SEV_STYLES[result?.severity] || SEV_STYLES.MEDIUM;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
          <Brain className="w-6 h-6 text-amber-500" />
          Incident Explainer
        </h2>
        <p className="text-sm text-slate-500">
          Plain-language summary and action items for safety alerts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Input Panel */}
        <div className="lg:col-span-2 space-y-4">
          <div className="glass-panel rounded-xl p-5">
            <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2 pb-3 border-b border-slate-800/80 mb-4">
              <Sparkles className="w-4 h-4 text-amber-500" /> Report Details
            </h3>

            {/* Event Type Selector */}
            <div className="space-y-1.5 mb-4">
              <label className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider">Event Type</label>
              <div className="grid grid-cols-1 gap-1.5">
                {EVENT_TYPES.map((e) => {
                  const activeCls =
                    e.color === 'red' ? 'bg-red-50 border-red-300 text-red-400' :
                    e.color === 'orange' ? 'bg-orange-50 border-orange-300 text-orange-400' :
                    e.color === 'yellow' ? 'bg-yellow-50 border-yellow-300 text-yellow-400' :
                    'bg-amber-50 border-amber-300 text-amber-400';
                  const badgeCls =
                    e.color === 'red' ? 'bg-red-100 text-red-400' :
                    e.color === 'orange' ? 'bg-orange-100 text-orange-400' :
                    e.color === 'yellow' ? 'bg-yellow-100 text-yellow-400' :
                    'bg-amber-100 text-amber-400';
                  return (
                    <button key={e.value} onClick={() => setEventType(e.value)}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                        eventType === e.value
                          ? activeCls
                          : 'border-slate-800 bg-white text-slate-400 hover:bg-[#faf9f6] hover:text-slate-100'
                      }`}>
                      <span>{e.label}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        eventType === e.value ? badgeCls : 'text-slate-500'
                      }`}>{e.severity}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Worker & Zone */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1">Worker ID</label>
                <input value={workerId} onChange={e => setWorkerId(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1">Confidence</label>
                <input type="number" min="0.5" max="1.0" step="0.01" value={confidence}
                  onChange={e => setConfidence(parseFloat(e.target.value))}
                  className="w-full rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500" />
              </div>
            </div>
            <div className="mb-4">
              <label className="text-xs font-bold text-slate-400 block mb-1">Zone</label>
              <input value={zone} onChange={e => setZone(e.target.value)}
                className="w-full rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500" />
            </div>

            {/* Optional Image */}
            <div className="mb-4">
              <label className="text-xs font-bold text-slate-400 block mb-1">Optional Photo</label>
              <div className="flex items-center gap-2">
                <label className="flex-1 flex items-center gap-2 px-3 py-2.5 bg-white border border-slate-700 rounded-lg text-xs text-slate-400 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span className="truncate">{selectedFile ? selectedFile.name : 'Upload photo…'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={e => setSelectedFile(e.target.files[0])} />
                </label>
                {selectedFile && (
                  <button onClick={() => setSelectedFile(null)} className="p-2 text-slate-500 hover:text-red-400 cursor-pointer cx-inline-btn">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <button onClick={handleGenerate} disabled={isLoading}
              className={`w-full py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                isLoading
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  : 'bg-amber-500 text-slate-950'
              }`}>
              {isLoading ? <><RefreshCw className="w-4 h-4 animate-spin" /> Generating…</> : <><Brain className="w-4 h-4" /> Generate Report</>}
            </button>
          </div>
        </div>

        {/* Output Panel */}
        <div className="lg:col-span-3 space-y-4">
          {!result && !isLoading && (
            <div className="glass-panel rounded-xl p-14 text-center border border-dashed border-slate-700">
              <Brain className="w-12 h-12 text-amber-500 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-100">Select an event type and generate a report</h3>
              <p className="text-xs text-slate-500 mt-1.5">Produces a structured incident summary, risk analysis, corrective action, and safety reference.</p>
            </div>
          )}

          {isLoading && (
            <div className="glass-panel rounded-xl p-14 text-center">
              <div className="w-12 h-12 rounded-full border-4 border-amber-500/25 border-t-amber-500 animate-spin mx-auto mb-4"></div>
              <h3 className="text-base font-bold text-slate-100">Generating report…</h3>
              <p className="text-xs text-slate-500 mt-2">Building incident summary and recommendations.</p>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              {/* Title Banner */}
              <div className={`rounded-xl p-5 border ${sevStyle.cls}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${sevStyle.badge}`}>{result.severity}</span>
                      <span className="text-[10px] text-slate-500">{result.method === 'moondream2_vlm' ? 'Visual AI' : 'Rule-based report'}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-100">{result.title}</h3>
                    <div className="flex gap-3 text-xs mt-2 text-slate-500 tabular-nums">
                      <span>Worker: <strong className="text-slate-100">{result.worker_id}</strong></span>
                      <span>Zone: <strong className="text-slate-100">{result.zone}</strong></span>
                      <span>Conf: <strong className="text-emerald-400">{Math.round(result.confidence * 100)}%</strong></span>
                    </div>
                  </div>
                </div>
              </div>

              {result.vlm_narrative && (
                <div className="glass-panel rounded-xl p-4 border border-amber-500/30">
                  <h4 className="text-xs font-bold text-amber-500 flex items-center gap-2 mb-1.5">
                    <Brain className="w-3.5 h-3.5" /> Photo Summary
                  </h4>
                  <p className="text-sm text-slate-200 leading-relaxed">{result.vlm_narrative}</p>
                </div>
              )}

              {/* Simple, non-repetitive 3-point summary */}
              <div className="glass-panel rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <Shield className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-100">What happened</h4>
                    <p className="text-sm text-slate-400 mt-0.5 leading-relaxed">{result.scene}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 border-t border-slate-800 pt-4">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-100">Why it matters</h4>
                    <p className="text-sm text-slate-400 mt-0.5 leading-relaxed">{result.danger}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 border-t border-slate-800 pt-4">
                  <BookOpen className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-100">What to do</h4>
                    <p className="text-sm text-slate-400 mt-0.5 leading-relaxed">{result.action}</p>
                  </div>
                </div>

                {result.regulatory && (
                  <div className="flex items-center gap-2 border-t border-slate-800 pt-3 text-xs text-slate-500">
                    <Gavel className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{result.regulatory}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

