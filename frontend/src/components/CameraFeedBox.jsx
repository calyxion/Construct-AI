import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, VideoOff, RefreshCw } from 'lucide-react';

export default function CameraFeedBox({
  cameraId,
  isLiveRemote = false,
  localWebcamActive = false,
  streamUrl = '',
  defaultWebcam = false,
  className = '',
}) {
  const isBuiltinWebcam = cameraId === 'CAM-01' || Boolean(defaultWebcam);
  const videoRef = useRef(null);
  const imgRef = useRef(null);
  const streamRef = useRef(null);
  const genRef = useRef(0);
  const busyRef = useRef(false);
  const suppressSyncUntilRef = useRef(0);

  const [webcamOn, setWebcamOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [hostCamOn, setHostCamOn] = useState(Boolean(localWebcamActive));
  const [hostCamNonce, setHostCamNonce] = useState(() => (localWebcamActive ? Date.now() : 0));
  const [imgLoaded, setImgLoaded] = useState(false);
  const [streamError, setStreamError] = useState(false);
  const [webcamErr, setWebcamErr] = useState('');

  const stopWebcam = useCallback(() => {
    genRef.current += 1;
    busyRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.onended = null;
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setWebcamOn(false);
    setStarting(false);
  }, []);

  const stopAny = useCallback(async () => {
    if (stopping) return;
    setStopping(true);
    // Block stale /api/stream/status polls from flipping the feed back on mid-stop
    suppressSyncUntilRef.current = Date.now() + 4500;
    // Immediately sever any open MJPEG <img> connection so no stuck frame stays painted
    if (imgRef.current) {
      imgRef.current.removeAttribute('src');
    }
    setImgLoaded(false);
    setHostCamOn(false);
    setStreamError(false);
    setWebcamErr('');
    stopWebcam();

    try {
      await fetch(`/api/stream/local-webcam/${encodeURIComponent(cameraId)}/stop`, { method: 'DELETE' });
    } catch {}
    setStopping(false);
  }, [cameraId, stopWebcam, stopping]);

  const startHostFallback = useCallback(async () => {
    suppressSyncUntilRef.current = Date.now() + 3500;
    const res = await fetch(`/api/stream/local-webcam/${encodeURIComponent(cameraId)}/start`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Could not start camera');
    if (data.warming_up) {
      let ready = false;
      for (let i = 0; i < 12; i += 1) {
        await new Promise((r) => setTimeout(r, 800));
        const stRes = await fetch('/api/stream/status').catch(() => null);
        const st = stRes?.ok ? await stRes.json() : null;
        if (st?.cameras?.[cameraId]?.live) {
          ready = true;
          break;
        }
        if (st?.local_webcam?.error) throw new Error(st.local_webcam.error);
      }
      if (!ready) throw new Error('Camera did not respond. Close other apps using the webcam and try again.');
    }
    setImgLoaded(false);
    setHostCamNonce(Date.now());
    setHostCamOn(true);
  }, [cameraId]);

  const startCam = useCallback(async () => {
    if (busyRef.current || stopping) return;
    setWebcamErr('');
    setStreamError(false);
    setImgLoaded(false);
    stopWebcam();
    const myGen = genRef.current;
    busyRef.current = true;
    setStarting(true);

    try {
      if (isBuiltinWebcam) {
        try {
          await startHostFallback();
          return;
        } catch (hostErr) {
          if (!navigator.mediaDevices?.getUserMedia) throw hostErr;
        }
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera requires localhost or HTTPS.');
      }

      await new Promise((r) => setTimeout(r, 200));
      if (genRef.current !== myGen) return;

      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (genRef.current !== myGen) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = s;
      const track = s.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          if (genRef.current === myGen) {
            stopWebcam();
            setWebcamErr('Camera disconnected.');
          }
        };
      }
      setWebcamOn(true);
    } catch (err) {
      if (genRef.current !== myGen) return;
      setWebcamErr(err?.message || 'Could not start camera.');
    } finally {
      if (genRef.current === myGen) {
        busyRef.current = false;
        setStarting(false);
      }
    }
  }, [isBuiltinWebcam, startHostFallback, stopWebcam, stopping]);

  useEffect(() => {
    if (!webcamOn || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    const onMeta = () => video.play().catch(() => {});
    if (video.readyState >= 1) onMeta();
    else video.addEventListener('loadedmetadata', onMeta, { once: true });
    return () => video.removeEventListener('loadedmetadata', onMeta);
  }, [webcamOn]);

  // Sync from backend status only when not in the middle of a manual start/stop transition
  useEffect(() => {
    if (Date.now() < suppressSyncUntilRef.current) return;
    if (localWebcamActive && !hostCamOn) {
      setImgLoaded(false);
      setHostCamNonce(Date.now());
      setHostCamOn(true);
    } else if (!localWebcamActive && hostCamOn) {
      setImgLoaded(false);
      setHostCamOn(false);
    }
  }, [localWebcamActive, hostCamOn]);

  // Ensure closing or refreshing the browser tab always releases the laptop webcam LED
  useEffect(() => {
    const onUnload = () => {
      if (hostCamOn || localWebcamActive) {
        try {
          navigator.sendBeacon(`/api/stream/local-webcam/${encodeURIComponent(cameraId)}/stop`);
        } catch {}
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => {
          try { t.stop(); } catch {}
        });
      }
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [cameraId, hostCamOn, localWebcamActive]);

  useEffect(() => {
    return () => stopWebcam();
  }, [cameraId, stopWebcam]);

  useEffect(() => {
    setStreamError(false);
    setImgLoaded(false);
  }, [cameraId, streamUrl]);

  const showRemote = Boolean((hostCamOn || ((isLiveRemote || streamUrl) && Date.now() >= suppressSyncUntilRef.current)) && !streamError);
  const remoteSrc = hostCamOn ? `/api/stream/${cameraId}?t=${hostCamNonce}` : (streamUrl || `/api/stream/${cameraId}`);

  return (
    <div className={`relative cx-camera-frame rounded-xl border overflow-hidden flex items-center justify-center ${className}`}>
      {webcamOn ? (
        <>
          <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
          <button
            type="button"
            onClick={stopAny}
            disabled={stopping}
            style={{ minHeight: '32px', height: '32px', padding: '0 14px' }}
            className="absolute bottom-3 right-3 rounded-full bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {stopping ? <RefreshCw size={13} className="animate-spin" /> : <VideoOff size={13} />}
            {stopping ? 'Stopping…' : 'Stop'}
          </button>
        </>
      ) : showRemote ? (
        <>
          <img
            ref={imgRef}
            key={`${cameraId}-${streamUrl}-${hostCamNonce}`}
            src={remoteSrc}
            alt={`${cameraId} live feed`}
            onLoad={() => setImgLoaded(true)}
            onError={() => {
              setImgLoaded(false);
              setStreamError(true);
            }}
            className={`w-full h-full object-cover transition-opacity duration-200 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
          />
          {!imgLoaded && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs text-white/70 pointer-events-none">
              <RefreshCw size={14} className="animate-spin" />
              <span>Connecting…</span>
            </div>
          )}
          {(hostCamOn || localWebcamActive || (isLiveRemote && isBuiltinWebcam)) && (
            <button
              type="button"
              onClick={stopAny}
              disabled={stopping}
              style={{ minHeight: '32px', height: '32px', padding: '0 14px', zIndex: 20 }}
              className="absolute bottom-3 right-3 rounded-full bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-60"
            >
              {stopping ? <RefreshCw size={13} className="animate-spin" /> : <VideoOff size={13} />}
              {stopping ? 'Stopping…' : 'Stop'}
            </button>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 px-6 py-4 text-center">
          <span className="text-xs font-medium text-white/70">
            {stopping ? 'Stopping camera…' : starting ? 'Starting camera…' : `${cameraId} · ${isBuiltinWebcam ? 'Webcam' : 'No signal'}`}
          </span>
          {isBuiltinWebcam && (
            <button
              type="button"
              onClick={startCam}
              disabled={starting || stopping}
              style={{ minHeight: '36px', height: '36px', padding: '0 16px' }}
              className="rounded-full bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {starting || stopping ? <RefreshCw size={14} className="animate-spin" /> : <Camera size={14} />}
              {stopping ? 'Stopping…' : starting ? 'Starting…' : 'Start cam'}
            </button>
          )}
          {webcamErr && <span className="text-xs text-red-300 max-w-xs">{webcamErr}</span>}
        </div>
      )}
    </div>
  );
}
