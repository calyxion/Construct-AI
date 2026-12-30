// Single shared real-time simulation, IoT & breach-alert state linking FloorMapPage (2D), BimDigitalTwinPage (3D), and App.jsx toasts.
import axios from 'axios';

export const SITE_W = 40;
export const SITE_H = 30;
export const SCALE_X = 0.46;
export const SCALE_Z = 0.44;

export const ZONES_2D = [
  { id: 'ZONE-A', name: 'General Assembly', polygon: [[1, 1], [19, 1], [19, 28.5], [1, 28.5]], fill: 'rgba(16,185,129,0.08)', border: '#10b981', risk: 'SAFE' },
  { id: 'ZONE-B', name: 'Crane Swing Radius', polygon: [[20, 3.5], [38.5, 3.5], [38.5, 21], [20, 21]], fill: 'rgba(239,68,68,0.10)', border: '#ef4444', risk: 'CRITICAL' },
  { id: 'ZONE-C', name: 'Scaffold Deck', polygon: [[10, 22.5], [29, 22.5], [29, 28.5], [10, 28.5]], fill: 'rgba(245,158,11,0.11)', border: '#d97706', risk: 'HIGH' },
];

export const CRANE_BASE_M = [30, 12];
export const CRANE_PAD_RADIUS_M = 3.2; // solid obstacle exclusion radius around crane concrete pad
export const OFFICE_RECT_M = { x1: 2.2, y1: 13.5, x2: 8.2, y2: 21.5 };
export const MUSTER_RECT_M = { x1: 2.2, y1: 2.0, x2: 14.5, y2: 10.5 };
export const ENTRY_GATE_M = { x1: 16.5, x2: 21.5, y: 0 };

export const CAMERAS_M = [
  { id: 'CAM-01', x_m: 19, y_m: 28.5, fov: 80, dir: Math.PI / 2 },
  { id: 'CAM-02', x_m: 38.5, y_m: 21, fov: 72, dir: Math.PI * 0.72 },
  { id: 'CAM-03', x_m: 1, y_m: 14, fov: 74, dir: 0 },
];

export function meterTo3D(xM, yM) {
  return [(xM - SITE_W / 2) * SCALE_X, (SITE_H / 2 - yM) * SCALE_Z];
}

export function zoneRect3D(zone) {
  const xs = zone.polygon.map((p) => p[0]);
  const ys = zone.polygon.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const [cx, cz] = meterTo3D((minX + maxX) / 2, (minY + maxY) / 2);
  return { cx, cz, w: (maxX - minX) * SCALE_X, d: (maxY - minY) * SCALE_Z };
}

export function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function isInRestricted(x, y) {
  return pointInPoly(x, y, ZONES_2D[1].polygon);
}

export function zoneRiskAt(x, y) {
  if (isInRestricted(x, y)) return 'CRITICAL';
  if (pointInPoly(x, y, ZONES_2D[2].polygon)) return 'WARNING';
  return 'SAFE';
}

export const INITIAL_WORKERS = [
  { id: 'W-101', name: 'Marcus Vance', vest: '#f59e0b', pants: '#1f2937', skin: '#e8be9e', speed: 0.24, inDanger: false, x: 11, y: 14, heading: 0, progress: 0.2, muster: [4.2, 4.2], pts: [[5, 11.5], [15.5, 11.5], [15.5, 17.5], [5, 17.5]] },
  { id: 'W-102', name: 'Elena Rostova', vest: '#ea580c', pants: '#334155', skin: '#c68b59', speed: 0.22, inDanger: true, x: 35, y: 15, heading: 0, progress: 0.8, muster: [8.4, 4.2], pts: [[24, 5.5], [36, 5.5], [36, 17.5], [24, 17.5]] },
  { id: 'W-103', name: 'David Chen', vest: '#facc15', pants: '#1e293b', skin: '#d9a077', speed: 0.18, inDanger: false, x: 18, y: 24.5, heading: 0, progress: 1.5, muster: [12.4, 4.2], pts: [[11.5, 24], [27.5, 24], [27.5, 27], [11.5, 27]] },
  { id: 'W-104', name: 'Sarah Jenkins', vest: '#10b981', pants: '#27272a', skin: '#f1c9a5', speed: 0.20, inDanger: false, x: 6, y: 5, heading: 0, progress: 2.1, muster: [6.2, 8.6], pts: [[3, 3.5], [13.5, 3.5], [13.5, 9.5], [3, 9.5]] },
  // W-105 intentionally crosses outside -> inside ZONE-B -> outside so breach alert & red ring transition is clearly visible
  { id: 'W-105', name: 'Ravi Kumar', vest: '#f59e0b', pants: '#3f3f46', skin: '#b57b4e', speed: 0.26, inDanger: true, x: 16.5, y: 11, heading: 0, progress: 0.0, muster: [10.6, 8.6], pts: [[15.5, 10.5], [24.8, 10.5], [24.8, 15.5], [15.5, 15.5]] },
];

const BREACH_COOLDOWN_MS = 10000;

function computeSimulatedPose(w, tClock, idx, manualFall = false) {
  if (manualFall) {
    return {
      lumbar_angle: 72.4,
      knee_angle: 118.0,
      arms_overhead: false,
      fall_vector_detected: true,
      posture_risk: 'CRITICAL',
      label: 'Fall detected',
      confidence: 0.94,
    };
  }

  if (w.mode === 'evac') {
    return {
      lumbar_angle: Number((18 + Math.abs(Math.sin(tClock * 11 + idx)) * 8).toFixed(1)),
      knee_angle: Number((138 + Math.sin(tClock * 11 + idx) * 26).toFixed(1)),
      arms_overhead: false,
      fall_vector_detected: false,
      posture_risk: 'HIGH',
      label: 'Evacuating',
      confidence: 0.95,
    };
  }

  if (w.mode === 'hold') {
    return {
      lumbar_angle: Number((6 + Math.abs(Math.sin(tClock * 2.4 + idx)) * 3).toFixed(1)),
      knee_angle: 168.0,
      arms_overhead: true,
      fall_vector_detected: false,
      posture_risk: 'WARNING',
      label: 'Braced hold',
      confidence: 0.93,
    };
  }

  // Distinct periodic biomechanical task cycles per worker
  const cycle = (tClock * 0.42 + idx * 1.37) % 10;
  let lumbar = 8 + Math.abs(Math.sin(tClock * 5 + idx)) * 6;
  let knee = 158 + Math.sin(tClock * 5.2 + idx) * 16;
  let overhead = false;
  let label = 'Upright walk';

  if (idx === 2 && cycle > 3.2 && cycle < 7.8) {
    // W-103 on Scaffold Deck: overhead installation reach
    overhead = true;
    lumbar = 14 + Math.sin(tClock * 3.1) * 4;
    knee = 166 + Math.sin(tClock * 2.2) * 5;
    label = 'Overhead reach';
  } else if (idx === 1 && cycle > 4.0 && cycle < 8.2) {
    // W-102 near Crane: repetitive forward bending
    const wave = Math.sin(((cycle - 4.0) / 4.2) * Math.PI);
    lumbar = 16 + wave * 36;
    knee = 162 - wave * 34;
    label = lumbar >= 45 ? 'Lumbar strain' : 'Forward bend';
  } else if (idx === 4 && cycle > 3.5 && cycle < 7.5) {
    // W-105 crossing zone boundary: deep squat lift
    const wave = Math.sin(((cycle - 3.5) / 4.0) * Math.PI);
    lumbar = 14 + wave * 28;
    knee = 162 - wave * 88;
    label = knee <= 80 ? 'Deep squat' : 'Lifting load';
  } else if (idx === 0 && cycle > 5.8 && cycle < 8.6) {
    // W-101: light inspection crouch/bend
    const wave = Math.sin(((cycle - 5.8) / 2.8) * Math.PI);
    lumbar = 10 + wave * 24;
    knee = 164 - wave * 26;
    label = 'Inspection bend';
  }

  lumbar = Number(lumbar.toFixed(1));
  knee = Number(knee.toFixed(1));
  let postureRisk = 'SAFE';
  if (lumbar >= 48) postureRisk = 'CRITICAL';
  else if (lumbar >= 45 || knee <= 75) postureRisk = 'HIGH';
  else if (overhead || lumbar >= 28 || knee <= 105) postureRisk = 'WARNING';

  return {
    lumbar_angle: lumbar,
    knee_angle: knee,
    arms_overhead: overhead,
    fall_vector_detected: false,
    posture_risk: postureRisk,
    label,
    confidence: Number((0.91 + Math.abs(Math.sin(tClock * 1.1 + idx)) * 0.07).toFixed(2)),
  };
}

export const siteTwin = {
  workers: INITIAL_WORKERS.map((w, idx) => {
    const inside = isInRestricted(w.x, w.y);
    const base = {
      ...w,
      inRestricted: inside,
      prevInRestricted: inside,
      lastAlertAt: 0,
      risk: zoneRiskAt(w.x, w.y),
      swing: 0,
      bob: 0,
      mode: 'walk',
    };
    return {
      ...base,
      pose: computeSimulatedPose(base, 0, idx, false),
    };
  }),
  alerts: [], // recent simulated zone breach alerts
  simFallWorkerId: null,
  cranePhase: 0,
  craneAngle: -0.6,
  sirenActive: false,
  craneHalted: false,
  simRunning: true,
  sourceMode: 'sim',
  lastStepAt: 0,
  lastClock: 0,
};

export function triggerSimFall(workerId) {
  siteTwin.simFallWorkerId = siteTwin.simFallWorkerId === workerId ? null : workerId;
  notify();
}

let pollTimer = null;
let pollRefCount = 0;
const listeners = new Set();

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeSiteTwin(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function clearTwinAlerts() {
  siteTwin.alerts = [];
  notify();
}

function emitBreachAlert(worker) {
  const now = Date.now();
  if (now - worker.lastAlertAt < BREACH_COOLDOWN_MS) return;
  worker.lastAlertAt = now;

  const alert = {
    id: `SIM-${worker.id}-${now}`,
    event_type: 'RESTRICTED_ENTRY',
    severity: 'CRITICAL',
    status: 'OPEN',
    worker_id: worker.id,
    worker_name: worker.name,
    zone_id: 'ZONE-B',
    zone: 'ZONE-B',
    camera_id: 'SIM-3D',
    confidence: 0.96,
    timestamp: new Date(now).toISOString(),
    simulated: true,
  };

  siteTwin.alerts = [alert, ...siteTwin.alerts].slice(0, 12);
  notify();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cx-zone-breach', { detail: alert }));
  }
}

export async function refreshTwinBackend() {
  try {
    const [iotRes, posRes] = await Promise.all([
      axios.get('/api/iot/status').catch(() => null),
      axios.get('/api/floormap/positions').catch(() => null),
    ]);
    if (iotRes?.data) {
      siteTwin.sirenActive = Boolean(iotRes.data.siren_active);
      siteTwin.craneHalted = Boolean(iotRes.data.crane_estop_engaged);
    }
    const liveList = posRes?.data?.workers || [];
    if (liveList.length > 0) {
      siteTwin.sourceMode = 'live';
      liveList.forEach((lw) => {
        const match = siteTwin.workers.find((w) => w.id === lw.worker_id);
        if (match) {
          match.x = lw.x_m;
          match.y = lw.y_m;
          match.inRestricted = isInRestricted(match.x, match.y);
          match.risk = match.inRestricted ? 'CRITICAL' : (lw.risk || zoneRiskAt(match.x, match.y));
        }
      });
    } else {
      siteTwin.sourceMode = 'sim';
    }
    notify();
  } catch {}
}

export function startTwinPolling() {
  pollRefCount += 1;
  if (!pollTimer) {
    refreshTwinBackend();
    pollTimer = setInterval(refreshTwinBackend, 1200);
  }
  return () => {
    pollRefCount = Math.max(0, pollRefCount - 1);
    if (pollRefCount === 0 && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };
}

function pushOutOfObstacles(w) {
  // Keep workers out of the solid crane concrete pad
  const cdx = w.x - CRANE_BASE_M[0];
  const cdy = w.y - CRANE_BASE_M[1];
  const cd = Math.hypot(cdx, cdy);
  if (cd < CRANE_PAD_RADIUS_M) {
    const ux = cd > 0.001 ? cdx / cd : -1;
    const uy = cd > 0.001 ? cdy / cd : 0;
    w.x = CRANE_BASE_M[0] + ux * CRANE_PAD_RADIUS_M;
    w.y = CRANE_BASE_M[1] + uy * CRANE_PAD_RADIUS_M;
  }
  // Keep workers out of the solid site office container
  const pad = 0.8;
  const ox1 = OFFICE_RECT_M.x1 - pad;
  const ox2 = OFFICE_RECT_M.x2 + pad;
  const oy1 = OFFICE_RECT_M.y1 - pad;
  const oy2 = OFFICE_RECT_M.y2 + pad;
  if (w.x > ox1 && w.x < ox2 && w.y > oy1 && w.y < oy2) {
    const dl = Math.abs(w.x - ox1);
    const dr = Math.abs(ox2 - w.x);
    const db = Math.abs(w.y - oy1);
    const dt = Math.abs(oy2 - w.y);
    const m = Math.min(dl, dr, db, dt);
    if (m === dr) w.x = ox2;
    else if (m === dl) w.x = ox1;
    else if (m === db) w.y = oy1;
    else w.y = oy2;
  }
  w.x = Math.max(1.8, Math.min(SITE_W - 1.8, w.x));
  w.y = Math.max(1.8, Math.min(SITE_H - 1.8, w.y));
}

export function stepSiteTwin(nowMs) {
  if (!siteTwin.lastStepAt) {
    siteTwin.lastStepAt = nowMs;
    return;
  }
  if (nowMs - siteTwin.lastStepAt < 8) return;
  const dt = Math.min((nowMs - siteTwin.lastStepAt) / 1000, 0.1);
  siteTwin.lastStepAt = nowMs;
  siteTwin.lastClock += dt;

  if (!siteTwin.craneHalted) {
    siteTwin.cranePhase += dt * 0.28;
    siteTwin.craneAngle = Math.sin(siteTwin.cranePhase) * 0.55 - 0.6;
  }

  if (!siteTwin.simRunning && !siteTwin.sirenActive) return;

  const tClock = siteTwin.lastClock;
  const list = siteTwin.workers;

  list.forEach((w) => {
    w.prevInRestricted = w.inRestricted;
    if (siteTwin.simFallWorkerId === w.id) {
      w.mode = 'fall';
      w.swing = 0;
      w.bob = 0;
      pushOutOfObstacles(w);
      return;
    }
    const isDangerEvac = siteTwin.sirenActive && w.inDanger;
    const isSirenHold = siteTwin.sirenActive && !w.inDanger;

    if (isDangerEvac) {
      w.mode = 'evac';
      const [tx, ty] = w.muster;
      const dx = tx - w.x;
      const dy = ty - w.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.45) {
        const runSpeed = 5.4;
        w.x += (dx / dist) * runSpeed * dt;
        w.y += (dy / dist) * runSpeed * dt;
        w.heading = Math.atan2(dx, -dy);
        const phase = tClock * 11 + w.speed * 10;
        w.swing = Math.sin(phase) * 0.72;
        w.bob = Math.abs(Math.sin(phase)) * 0.08;
      } else {
        w.mode = 'hold';
        w.heading = Math.atan2(CRANE_BASE_M[0] - w.x, -(CRANE_BASE_M[1] - w.y));
        w.swing = 0;
        w.bob = Math.abs(Math.sin(tClock * 4)) * 0.025;
      }
    } else if (isSirenHold) {
      w.mode = 'hold';
      w.heading = Math.atan2(OFFICE_RECT_M.x1 - w.x, -(OFFICE_RECT_M.y1 - w.y)) + Math.sin(tClock * 2.5 + w.speed * 8) * 0.16;
      w.swing = 0;
      w.bob = Math.abs(Math.sin(tClock * 4.5 + w.speed * 10)) * 0.02;
    } else if (siteTwin.sourceMode === 'sim') {
      w.mode = 'walk';
      const slow = siteTwin.craneHalted && w.inRestricted ? 0.35 : 1.0;
      const pts = w.pts;
      w.progress = (w.progress + dt * w.speed * slow) % pts.length;
      const i0 = Math.floor(w.progress);
      const i1 = (i0 + 1) % pts.length;
      const frac = w.progress - i0;
      const [x0, y0] = pts[i0];
      const [x1, y1] = pts[i1];
      w.x = x0 + (x1 - x0) * frac;
      w.y = y0 + (y1 - y0) * frac;
      w.heading = Math.atan2(x1 - x0, -(y1 - y0));
      const phase = tClock * 5.2 * slow + w.speed * 10;
      w.swing = Math.sin(phase) * 0.48;
      w.bob = Math.abs(Math.sin(phase)) * 0.045;
    }

    pushOutOfObstacles(w);
  });

  // Pair-wise separation so no two workers overlap
  const minDist = 2.6;
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minDist) {
        const push = (minDist - d) * 0.25;
        const ux = dx / d;
        const uy = dy / d;
        a.x += ux * push;
        a.y += uy * push;
        b.x -= ux * push;
        b.y -= uy * push;
        pushOutOfObstacles(a);
        pushOutOfObstacles(b);
      }
    }
  }

  // Final authoritative zone check + simulated pose update + breach alert trigger
  list.forEach((w, idx) => {
    w.pose = computeSimulatedPose(w, tClock, idx, siteTwin.simFallWorkerId === w.id);
    w.inRestricted = isInRestricted(w.x, w.y);
    const poseHigh = w.pose.fall_vector_detected || w.pose.posture_risk === 'CRITICAL';
    w.risk = siteTwin.sirenActive || w.inRestricted || poseHigh
      ? 'CRITICAL'
      : zoneRiskAt(w.x, w.y);

    if (w.inRestricted && !w.prevInRestricted && !siteTwin.sirenActive) {
      emitBreachAlert(w);
    }
  });
}

export async function toggleTwinSiren(next) {
  siteTwin.sirenActive = next;
  notify();
  await axios.post(next ? '/api/iot/siren/trigger' : '/api/iot/siren/reset').catch(() => {});
  await refreshTwinBackend();
}

export async function toggleTwinCrane(next) {
  siteTwin.craneHalted = next;
  notify();
  await axios.post(next ? '/api/iot/crane/estop/CRANE-01' : '/api/iot/crane/reset/CRANE-01').catch(() => {});
  await refreshTwinBackend();
}
