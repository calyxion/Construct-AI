import React, { useState, useEffect, useCallback } from 'react';
import { Video, Users, RefreshCw, Link2, Copy, Check, ExternalLink, X } from 'lucide-react';
import AlertWidget from '../components/AlertWidget';
import LiquidTabs from '../components/LiquidTabs';
import CameraFeedBox from '../components/CameraFeedBox';

const FALLBACK_CAMERAS = [
  { id: 'CAM-01', name: 'Sector 4B', streamUrl: '', defaultWebcam: true },
  { id: 'CAM-02', name: 'Crane Yard', streamUrl: '', defaultWebcam: false },
  { id: 'CAM-03', name: 'Scaffold', streamUrl: '', defaultWebcam: false },
];

export default function LiveMonitoring({ workers = [], alerts = [], riskStatus, cameras = FALLBACK_CAMERAS }) {
  const camList = cameras.length > 0 ? cameras : FALLBACK_CAMERAS;
  const [selectedCamera, setSelectedCamera] = useState(camList[0].id);
  const [streamStatus, setStreamStatus] = useState({});
  const [shareInfo, setShareInfo] = useState(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState('');
  const [copied, setCopied] = useState(false);

  const activeCam = camList.find((c) => c.id === selectedCamera) || camList[0];
  const camState = streamStatus[selectedCamera] || { live: false, shared: false, frames: 0 };

  const pollStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/stream/status');
      if (res.ok) {
        const data = await res.json();
        setStreamStatus(data.cameras || {});
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    pollStatus();
    const timer = setInterval(pollStatus, 2000);
    return () => clearInterval(timer);
  }, [pollStatus]);

  const handleSelectCamera = (camId) => {
    setSelectedCamera(camId);
    setShareInfo(null);
    setShareError('');
    setCopied(false);
  };

  const handleCreateShare = async () => {
    setShareBusy(true);
    setShareError('');
    setCopied(false);
    try {
      const res = await fetch(`/api/stream/share/${selectedCamera}`, { method: 'POST' });
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      const data = await res.json();
      setShareInfo(data);
      pollStatus();
    } catch (e) {
      setShareError(e.message || 'Could not create share link');
    } finally {
      setShareBusy(false);
    }
  };

  const handleRevokeShare = async () => {
    setShareBusy(true);
    try {
      await fetch(`/api/stream/share/${selectedCamera}`, { method: 'DELETE' });
      setShareInfo(null);
      pollStatus();
    } finally {
      setShareBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!shareInfo?.lan_url) return;
    try {
      await navigator.clipboard.writeText(shareInfo.lan_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {
      window.prompt('Copy this camera link:', shareInfo.lan_url);
    }
  };

  const riskLevel = riskStatus?.risk_level ?? 'MODERATE';

  return (
    <div className="space-y-6">
      {/* Page Title & Real Camera Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-slate-100 flex items-center gap-2.5">
            <Video className="w-5 h-5 text-amber-400" />
            Live Cameras
          </h2>
          <p className="text-sm text-slate-500">
            Use this device webcam, link a LAN camera in Settings, or share a phone link.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <LiquidTabs
            ariaLabel="Select camera"
            value={selectedCamera}
            onChange={handleSelectCamera}
            items={camList.map((cam) => ({
              id: cam.id,
              label: cam.id,
              dot: Boolean(streamStatus[cam.id]?.live || cam.streamUrl),
            }))}
          />

          {selectedCamera !== 'CAM-01' && (
            <button
              type="button"
              onClick={handleCreateShare}
              disabled={shareBusy}
              className="px-3.5 py-2 rounded-full text-xs font-bold bg-amber-500 text-slate-950 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              Share link
            </button>
          )}
        </div>
      </div>

      {/* Share Link Panel (external cameras only — CAM-01 is always the built-in webcam) */}
      {selectedCamera !== 'CAM-01' && (shareInfo || shareError) && (
        <div className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                Share link for {selectedCamera} ({activeCam.name || activeCam.label})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Open on any device on the same Wi-Fi. Expires in 2 hours.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRevokeShare}
              disabled={shareBusy}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              Stop sharing
            </button>
          </div>

          {shareError && <p className="text-xs text-red-400 font-semibold">{shareError}</p>}

          {shareInfo && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareInfo.lan_url}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Local network camera share URL"
                className="flex-1 px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
              <a
                href={shareInfo.local_url}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-700 text-slate-100 flex items-center justify-center gap-1.5 min-h-[38px] hover:bg-[#f7f6f2] hover:border-[#c9c6bc] whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open here
              </a>
            </div>
          )}
        </div>
      )}

      {/* Parallel Row: Video Stream + Site Risk Level */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 flex">
          <div className="glass-panel p-5 w-full flex flex-col">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 gap-3 flex-wrap">
              <div className="flex items-center gap-2.5 text-slate-100">
                <span className={`w-2.5 h-2.5 rounded-full ${camState.live || activeCam.streamUrl ? 'bg-emerald-500' : 'bg-slate-700'}`} />
                <span className="text-xs font-bold">
                  {selectedCamera} · {activeCam.name || activeCam.label}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap ${
                  camState.live || activeCam.streamUrl
                    ? 'bg-emerald-50 text-emerald-400 border-emerald-200'
                    : 'bg-slate-900 text-slate-400 border-slate-700'
                }`}>
                  {camState.live || activeCam.streamUrl ? 'Live' : selectedCamera === 'CAM-01' ? 'Webcam' : 'Offline'}
                </span>
                <button
                  type="button"
                  onClick={pollStatus}
                  className="px-2.5 py-1 text-slate-300 bg-slate-900 rounded-lg border border-slate-700 cursor-pointer flex items-center gap-1"
                  title="Refresh stream status"
                  aria-label="Refresh video stream"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <CameraFeedBox
              cameraId={selectedCamera}
              isLiveRemote={Boolean(camState.live)}
              localWebcamActive={Boolean(camState.local_webcam)}
              streamUrl={activeCam.streamUrl || ''}
              defaultWebcam={Boolean(activeCam.defaultWebcam)}
              className="mt-4 flex-1 aspect-video lg:aspect-auto lg:min-h-[320px]"
            />
          </div>
        </div>

        {/* Centered Site Risk Level card */}
        <div className="flex">
          <div className="glass-panel p-6 w-full flex flex-col items-center justify-center text-center gap-3">
            <h3 className="text-sm font-bold text-slate-400">Site Risk Level</h3>
            <div className="text-5xl font-bold text-slate-100 tabular-nums">
              {riskStatus?.overall_score ?? 84}
            </div>
            <span className={`text-xs font-bold px-3.5 py-1 rounded-full border whitespace-nowrap ${
              riskLevel === 'SAFE' ? 'text-emerald-400 bg-emerald-50 border-emerald-200' :
              riskLevel === 'CRITICAL' ? 'text-red-400 bg-red-50 border-red-200' :
              'text-amber-400 bg-amber-50 border-amber-200'
            }`}>
              {riskLevel}
            </span>
            <p className="text-xs text-slate-500">Safety rating / 100</p>
          </div>
        </div>
      </div>

      {/* Parallel Row: Recent Alerts + Active Personnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2">
          <AlertWidget alerts={alerts} />
        </div>

        <div className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2 text-slate-100">
              <Users className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-bold">Active Personnel ({workers.length || 0})</h3>
            </div>
          </div>

          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {workers.map((w, idx) => (
              <div key={w.worker_id || idx} className="p-3 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#f7f6f2] border border-[#eceae2] flex items-center justify-center font-bold text-amber-400 text-[11px] shrink-0">
                    {w.worker_id?.slice(-3) || 'W'}
                  </div>
                  <div className="min-w-0">
                    <span className="font-bold text-slate-100 block truncate">{w.name || `Worker ${w.worker_id}`}</span>
                    <p className="text-[11px] text-slate-500 truncate">{w.current_zone}</p>
                  </div>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border whitespace-nowrap shrink-0 ${
                  w.helmet_present !== false ? 'bg-emerald-50 text-emerald-400 border-emerald-200' : 'bg-red-50 text-red-400 border-red-200'
                }`}>
                  {w.helmet_present !== false ? 'Helmet OK' : 'No helmet'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
