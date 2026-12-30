import React, { useState, useEffect, useRef } from 'react';
import { Map, Users, Thermometer, Camera, Shield, Volume2, StopCircle } from 'lucide-react';
import {
  SITE_W,
  SITE_H,
  ZONES_2D,
  CRANE_BASE_M,
  OFFICE_RECT_M,
  MUSTER_RECT_M,
  ENTRY_GATE_M,
  CAMERAS_M,
  siteTwin,
  startTwinPolling,
  stepSiteTwin,
  subscribeSiteTwin,
  toggleTwinSiren,
  toggleTwinCrane,
  pointInPoly,
} from '../utils/siteTwinStore';
import { startSirenAudio, stopSirenAudio } from '../utils/sirenAudio';

const LOGICAL_W = 920;
const LOGICAL_H = 560;

const WORKER_COLORS = { CRITICAL: '#dc2626', HIGH: '#ea580c', WARNING: '#d97706', SAFE: '#059669' };

function m2c(xM, yM) {
  const m = 44;
  return [m + (xM / SITE_W) * (LOGICAL_W - m * 2), LOGICAL_H - m - (yM / SITE_H) * (LOGICAL_H - m * 2)];
}

function useIsDark() {
  const [dark, setDark] = useState(() => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    const el = document.documentElement;
    const obs = new MutationObserver(() => setDark(el.dataset.theme === 'dark'));
    obs.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

export default function FloorMapPage() {
  const canvasRef = useRef(null);
  const isDark = useIsDark();
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showCameras, setShowCameras] = useState(true);
  const [hoveredWorker, setHoveredWorker] = useState(null);
  const [selectedZone, setSelectedZone] = useState(null);
  const [snap, setSnap] = useState({
    sirenActive: siteTwin.sirenActive,
    craneHalted: siteTwin.craneHalted,
    simRunning: siteTwin.simRunning,
    sourceMode: siteTwin.sourceMode,
    workers: siteTwin.workers.map((w) => ({ ...w })),
  });

  useEffect(() => {
    const stopPoll = startTwinPolling();
    const unsub = subscribeSiteTwin(() => {
      setSnap({
        sirenActive: siteTwin.sirenActive,
        craneHalted: siteTwin.craneHalted,
        simRunning: siteTwin.simRunning,
        sourceMode: siteTwin.sourceMode,
        workers: siteTwin.workers.map((w) => ({ ...w })),
      });
    });
    return () => {
      stopPoll();
      unsub();
    };
  }, []);

  useEffect(() => {
    if (snap.sirenActive) startSirenAudio();
    else stopSirenAudio();
    return () => stopSirenAudio();
  }, [snap.sirenActive]);

  // Smooth HiDPI 60fps canvas loop reading directly from shared siteTwin store
  useEffect(() => {
    let rafId = 0;
    let frameCount = 0;

    const draw = (nowMs) => {
      stepSiteTwin(nowMs);
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const tw = Math.round(LOGICAL_W * dpr);
        const th = Math.round(LOGICAL_H * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

        ctx.fillStyle = isDark ? '#141310' : '#f8f6f0';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

        // Sub-grid & major grid
        ctx.lineWidth = 0.5;
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.035)' : 'rgba(31,30,26,0.045)';
        for (let x = 0; x <= SITE_W; x += 2) {
          const [cx] = m2c(x, 0);
          ctx.beginPath(); ctx.moveTo(cx, 44); ctx.lineTo(cx, LOGICAL_H - 44); ctx.stroke();
        }
        for (let y = 0; y <= SITE_H; y += 2) {
          const [, cy] = m2c(0, y);
          ctx.beginPath(); ctx.moveTo(44, cy); ctx.lineTo(LOGICAL_W - 44, cy); ctx.stroke();
        }

        ctx.lineWidth = 1;
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(31,30,26,0.10)';
        ctx.font = '600 10px Barlow, sans-serif';
        ctx.fillStyle = isDark ? '#8b8577' : '#7b7669';
        ctx.textAlign = 'center';
        for (let x = 0; x <= SITE_W; x += 5) {
          const [cx] = m2c(x, 0);
          ctx.beginPath(); ctx.moveTo(cx, 44); ctx.lineTo(cx, LOGICAL_H - 44); ctx.stroke();
          ctx.fillText(`${x}m`, cx, LOGICAL_H - 26);
        }
        ctx.textAlign = 'right';
        for (let y = 0; y <= SITE_H; y += 5) {
          const [, cy] = m2c(0, y);
          ctx.beginPath(); ctx.moveTo(44, cy); ctx.lineTo(LOGICAL_W - 44, cy); ctx.stroke();
          ctx.fillText(`${y}m`, 36, cy + 3);
        }

        // Perimeter
        const [bx1, by1] = m2c(0, SITE_H);
        const [bx2, by2] = m2c(SITE_W, 0);
        ctx.strokeStyle = isDark ? '#5a554a' : '#2f2d26';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);

        // South Entry Gate (matches 3D yellow gate bars)
        const [gx1, gy1] = m2c(ENTRY_GATE_M.x1, ENTRY_GATE_M.y);
        const [gx2] = m2c(ENTRY_GATE_M.x2, ENTRY_GATE_M.y);
        ctx.fillStyle = '#ffd21f';
        ctx.fillRect(gx1, gy1 - 3, gx2 - gx1, 7);
        ctx.font = '700 9px Barlow, sans-serif';
        ctx.fillStyle = isDark ? '#ffd21f' : '#1f1e1a';
        ctx.textAlign = 'center';
        ctx.fillText('ENTRY GATE', (gx1 + gx2) / 2, gy1 + 17);

        // Safe muster pad (linked to 3D green pad)
        const [mx1, my1] = m2c(MUSTER_RECT_M.x1, MUSTER_RECT_M.y2);
        const [mx2, my2] = m2c(MUSTER_RECT_M.x2, MUSTER_RECT_M.y1);
        ctx.fillStyle = siteTwin.sirenActive ? 'rgba(16,185,129,0.28)' : 'rgba(16,185,129,0.10)';
        ctx.fillRect(mx1, my1, mx2 - mx1, my2 - my1);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = siteTwin.sirenActive ? 2.2 : 1;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(mx1, my1, mx2 - mx1, my2 - my1);
        ctx.setLineDash([]);
        ctx.font = '700 9px Barlow, sans-serif';
        ctx.fillStyle = '#059669';
        ctx.textAlign = 'left';
        ctx.fillText('SAFE MUSTER ZONE', mx1 + 6, my2 - 6);

        // Heatmap
        if (showHeatmap) {
          siteTwin.workers.forEach((w) => {
            const [cx, cy] = m2c(w.x, w.y);
            const r = w.risk === 'CRITICAL' ? 96 : 72;
            const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
            if (w.risk === 'CRITICAL') {
              grad.addColorStop(0, 'rgba(239,68,68,0.52)');
              grad.addColorStop(1, 'rgba(245,158,11,0)');
            } else if (w.risk === 'WARNING') {
              grad.addColorStop(0, 'rgba(245,158,11,0.45)');
              grad.addColorStop(1, 'rgba(245,158,11,0)');
            } else {
              grad.addColorStop(0, 'rgba(16,185,129,0.36)');
              grad.addColorStop(1, 'rgba(16,185,129,0)');
            }
            ctx.fillStyle = grad;
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
          });
        }

        // Zones
        ZONES_2D.forEach((zone) => {
          const pts = zone.polygon.map(([x, y]) => m2c(x, y));
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          pts.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
          ctx.closePath();
          const highlight = zone.id === selectedZone || (zone.id === 'ZONE-B' && (siteTwin.craneHalted || siteTwin.sirenActive));
          ctx.fillStyle = highlight ? zone.fill.replace('0.09', '0.20').replace('0.10', '0.24') : zone.fill;
          ctx.fill();
          ctx.strokeStyle = zone.border;
          ctx.lineWidth = highlight ? 2.6 : 1.6;
          ctx.setLineDash(zone.risk === 'SAFE' ? [8, 5] : []);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.font = '700 11px Barlow, sans-serif';
          const label = `${zone.id} · ${zone.name}`;
          const lw = ctx.measureText(label).width + 14;
          const tx = zone.id === 'ZONE-C' ? Math.max(...pts.map((p) => p[0])) - lw - 10 : pts[0][0] + 10;
          const ty = zone.id === 'ZONE-C'
            ? Math.max(...pts.map((p) => p[1])) - 28
            : Math.min(...pts.map((p) => p[1])) + 10;
          ctx.fillStyle = isDark ? 'rgba(26,25,22,0.9)' : 'rgba(255,255,255,0.92)';
          ctx.fillRect(tx, ty, lw, 22);
          ctx.strokeStyle = zone.border;
          ctx.lineWidth = 1;
          ctx.strokeRect(tx, ty, lw, 22);
          ctx.fillStyle = zone.border;
          ctx.textAlign = 'left';
          ctx.fillText(label, tx + 7, ty + 15);
        });

        // Building / Scaffold structural footprint inside ZONE-C (exact 1-to-1 with 3D columns & slab)
        const zC = ZONES_2D[2].polygon;
        const [scx1, scy1] = m2c(zC[0][0], zC[2][1]);
        const [scx2, scy2] = m2c(zC[1][0], zC[0][1]);
        ctx.save();
        ctx.fillStyle = isDark ? 'rgba(181,173,150,0.14)' : 'rgba(142,136,122,0.18)';
        ctx.fillRect(scx1 + 4, scy1 + 4, scx2 - scx1 - 8, scy2 - scy1 - 8);
        ctx.strokeStyle = isDark ? '#b5ad96' : '#4c4940';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(scx1 + 4, scy1 + 4, scx2 - scx1 - 8, scy2 - scy1 - 8);
        ctx.strokeStyle = isDark ? 'rgba(181,173,150,0.32)' : 'rgba(76,73,64,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(scx1 + 4, scy1 + 4); ctx.lineTo(scx2 - 4, scy2 - 4);
        ctx.moveTo(scx2 - 4, scy1 + 4); ctx.lineTo(scx1 + 4, scy2 - 4);
        ctx.stroke();
        const colFracX = [0.03, 0.5, 0.97];
        const colFracY = [0.08, 0.92];
        ctx.fillStyle = isDark ? '#f4f1ea' : '#2f2d26';
        colFracX.forEach((fx) => colFracY.forEach((fy) => {
          const px = scx1 + 4 + (scx2 - scx1 - 8) * fx;
          const py = scy1 + 4 + (scy2 - scy1 - 8) * fy;
          ctx.fillRect(px - 4.5, py - 4.5, 9, 9);
        }));
        ctx.font = '700 10px Barlow, sans-serif';
        ctx.fillStyle = isDark ? '#f4f1ea' : '#2f2d26';
        ctx.textAlign = 'center';
        ctx.fillText('BUILDING / SCAFFOLD FRAME', (scx1 + scx2) / 2, (scy1 + scy2) / 2 + 4);
        ctx.restore();

        // Site office container + Siren beacon
        const [ox1, oy1] = m2c(OFFICE_RECT_M.x1, OFFICE_RECT_M.y2);
        const [ox2, oy2] = m2c(OFFICE_RECT_M.x2, OFFICE_RECT_M.y1);
        ctx.fillStyle = isDark ? '#26241f' : '#ebe7dd';
        ctx.fillRect(ox1, oy1, ox2 - ox1, oy2 - oy1);
        ctx.strokeStyle = isDark ? '#5a554a' : '#8e887a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ox1, oy1, ox2 - ox1, oy2 - oy1);
        ctx.font = '700 10px Barlow, sans-serif';
        ctx.fillStyle = isDark ? '#c7c1b3' : '#4c4940';
        ctx.textAlign = 'center';
        ctx.fillText('SITE OFFICE', (ox1 + ox2) / 2, (oy1 + oy2) / 2 + 4);

        if (siteTwin.sirenActive) {
          const pulse = ((nowMs / 350) % 1);
          const bx = ox2 - 12;
          const by = oy1 + 12;
          ctx.beginPath();
          ctx.arc(bx, by, 10 + pulse * 48, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(239,68,68,${(1 - pulse) * 0.65})`;
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#ef4444'; ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(ox2 - 12, oy1 + 12, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#7f1d1d'; ctx.fill();
        }

        // Synced rotating crane boom (exact same angle as 3D crane!)
        const [crX, crY] = m2c(CRANE_BASE_M[0], CRANE_BASE_M[1]);
        ctx.beginPath();
        ctx.arc(crX, crY, 120, 0, Math.PI * 2);
        ctx.strokeStyle = siteTwin.craneHalted ? 'rgba(220,38,38,0.7)' : 'rgba(239,68,68,0.4)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.save();
        ctx.translate(crX, crY);
        ctx.rotate(-siteTwin.craneAngle);
        ctx.strokeStyle = siteTwin.craneHalted ? '#dc2626' : '#ffd21f';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(32, 0); ctx.lineTo(-114, 0); ctx.stroke();
        ctx.fillStyle = '#1f1e1a';
        ctx.fillRect(-9, -9, 18, 18);
        ctx.strokeStyle = siteTwin.craneHalted ? '#ef4444' : '#ffd21f';
        ctx.lineWidth = 2;
        ctx.strokeRect(-9, -9, 18, 18);
        ctx.restore();

        // Camera FOV cones (same CAMERAS_M coordinates as 3D BIM!)
        if (showCameras) {
          CAMERAS_M.forEach((cam) => {
            const [cx, cy] = m2c(cam.x_m, cam.y_m);
            const rad = (cam.fov * Math.PI) / 180;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, 108, cam.dir - rad / 2, cam.dir + rad / 2);
            ctx.closePath();
            ctx.fillStyle = isDark ? 'rgba(96,165,250,0.08)' : 'rgba(29,87,184,0.06)';
            ctx.fill();
            ctx.strokeStyle = isDark ? 'rgba(96,165,250,0.36)' : 'rgba(29,87,184,0.32)';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = '#1d57b8';
            ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.font = '700 10px Barlow, sans-serif';
            ctx.fillStyle = isDark ? '#93c5fd' : '#1d4ed8';
            ctx.textAlign = 'center';
            const labelY = cam.id === 'CAM-01' ? cy + 16 : cam.id === 'CAM-03' ? cy - 10 : cy - 10;
            const labelX = cam.id === 'CAM-03' ? cx + 14 : cam.id === 'CAM-02' ? cx - 10 : cx;
            ctx.fillText(cam.id, labelX, labelY);
          });
        }

        // Workers (synced with 3D BIM + pulsing red ring when inside restricted ZONE-B)
        siteTwin.workers.forEach((w) => {
          const [cx, cy] = m2c(w.x, w.y);
          const color = WORKER_COLORS[w.risk] || '#059669';
          const hovered = hoveredWorker === w.id;
          const inRed = Boolean(siteTwin.sirenActive || w.inRestricted);

          if (inRed) {
            const p = ((nowMs / 650) % 1);
            ctx.beginPath();
            ctx.arc(cx, cy, 10 + p * 22, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(220,38,38,${(1 - p) * 0.78})`;
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(cx, cy, hovered ? 16 : 12, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.globalAlpha = hovered ? 0.25 : 0.14;
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.beginPath();
          ctx.arc(cx, cy, hovered ? 8.5 : 7, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = isDark ? '#1a1916' : '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.font = '700 10px Barlow, sans-serif';
          const tag = hovered ? `${w.id} (${w.x.toFixed(1)}, ${w.y.toFixed(1)}m)` : w.id;
          const tw = ctx.measureText(tag).width + 10;
          ctx.fillStyle = isDark ? '#1a1916' : '#ffffff';
          ctx.fillRect(cx - tw / 2, cy - 28, tw, 16);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.strokeRect(cx - tw / 2, cy - 28, tw, 16);
          ctx.fillStyle = isDark ? '#f4f1ea' : '#1f1e1a';
          ctx.textAlign = 'center';
          ctx.fillText(tag, cx, cy - 16);
        });
      }

      frameCount += 1;
      if (frameCount % 12 === 0) {
        setSnap((prev) => ({
          ...prev,
          workers: siteTwin.workers.map((w) => ({ ...w })),
          sirenActive: siteTwin.sirenActive,
          craneHalted: siteTwin.craneHalted,
        }));
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [showHeatmap, showCameras, hoveredWorker, selectedZone, isDark]);

  const handleMouseMove = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const my = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    let found = null;
    siteTwin.workers.forEach((w) => {
      const [cx, cy] = m2c(w.x, w.y);
      if (Math.hypot(mx - cx, my - cy) < 18) found = w.id;
    });
    setHoveredWorker(found);
  };

  const zoneOccupancy = ZONES_2D.map((z) => ({
    ...z,
    count: snap.workers.filter((w) => pointInPoly(w.x, w.y, z.polygon)).length,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
            <Map className="w-6 h-6 text-amber-500" />
            Site Floor Map
          </h2>
          <p className="text-sm text-slate-500">Live-linked with 3D BIM model, Siren &amp; Crane.</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              siteTwin.simRunning = !siteTwin.simRunning;
              setSnap((p) => ({ ...p, simRunning: siteTwin.simRunning }));
            }}
            style={{ borderRadius: '999px' }}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold cursor-pointer border ${
              snap.simRunning ? 'bg-amber-500 text-slate-950 border-amber-500' : 'bg-white border-slate-700 text-slate-300'
            }`}
          >
            {snap.simRunning ? (snap.sourceMode === 'live' ? 'Live' : 'Simulating') : 'Paused'}
          </button>
          <button
            type="button"
            onClick={() => setShowHeatmap((p) => !p)}
            style={{ borderRadius: '999px' }}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold cursor-pointer border ${
              showHeatmap ? 'bg-red-500/15 border-red-400 text-red-400' : 'bg-white border-slate-700 text-slate-300'
            }`}
          >
            <Thermometer className="w-3.5 h-3.5" /> Heatmap
          </button>
          <button
            type="button"
            onClick={() => setShowCameras((p) => !p)}
            style={{ borderRadius: '999px' }}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold cursor-pointer border ${
              showCameras ? 'bg-blue-500/15 border-blue-400 text-blue-400' : 'bg-white border-slate-700 text-slate-300'
            }`}
          >
            <Camera className="w-3.5 h-3.5" /> Cameras
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !snap.sirenActive;
              if (next) startSirenAudio(); else stopSirenAudio();
              toggleTwinSiren(next);
            }}
            style={{ borderRadius: '999px' }}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer border ${
              snap.sirenActive ? 'bg-red-600 text-white border-red-600' : 'bg-white border-slate-700 text-slate-100'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" /> {snap.sirenActive ? 'Reset siren' : 'Siren'}
          </button>
          <button
            type="button"
            onClick={() => toggleTwinCrane(!snap.craneHalted)}
            style={{ borderRadius: '999px' }}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer border ${
              snap.craneHalted ? 'bg-red-600 text-white border-red-600' : 'bg-white border-slate-700 text-slate-100'
            }`}
          >
            <StopCircle className="w-3.5 h-3.5" /> {snap.craneHalted ? 'Restore crane' : 'Halt crane'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start">
        <div className="xl:col-span-3 glass-panel p-5">
          <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-800/80 flex-wrap gap-2">
            <span className="text-xs font-bold text-slate-100">
              Floor Plan · {snap.sirenActive ? 'Evacuating' : snap.craneHalted ? 'Crane halted' : 'Normal'}
            </span>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" />Safe</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" />Warning</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500" />Critical</span>
            </div>
          </div>
          <canvas
            ref={canvasRef}
            style={{ width: '100%', aspectRatio: `${LOGICAL_W} / ${LOGICAL_H}` }}
            className="rounded-xl border border-slate-800 cursor-crosshair block"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredWorker(null)}
          />
        </div>

        <div className="xl:col-span-1 space-y-4">
          <div className="glass-panel p-5">
            <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2 mb-3">
              <Shield className="w-4 h-4 text-amber-500" /> Zones
            </h3>
            <div className="space-y-2.5">
              {zoneOccupancy.map((z) => {
                const active = selectedZone === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setSelectedZone(active ? null : z.id)}
                    className="w-full text-left p-3 rounded-xl border cursor-pointer transition-colors"
                    style={{ borderColor: active ? z.border : undefined, backgroundColor: active ? z.fill : undefined }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold" style={{ color: z.border }}>{z.id}</span>
                      <span className="text-xs font-bold tabular-nums" style={{ color: z.border }}>{z.count}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{z.name}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-panel p-5">
            <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-blue-400" /> Personnel
            </h3>
            <div className="space-y-2">
              {snap.workers.map((w) => (
                <div
                  key={w.id}
                  onMouseEnter={() => setHoveredWorker(w.id)}
                  onMouseLeave={() => setHoveredWorker(null)}
                  className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer ${
                    hoveredWorker === w.id ? 'border-amber-500 bg-amber-500/10' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: WORKER_COLORS[w.risk] || '#059669' }} />
                    <span className="font-bold text-slate-100">{w.id}</span>
                  </div>
                  <span className="text-slate-500 tabular-nums">{w.x.toFixed(1)}, {w.y.toFixed(1)}m</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
