import React, { useState, useEffect, useRef } from 'react';
import { Box, Layers, Volume2, StopCircle, Activity, ShieldAlert, X, Minus, Maximize2 } from 'lucide-react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Grid, Environment } from '@react-three/drei';
import axios from 'axios';
import {
  SITE_W,
  SITE_H,
  SCALE_X,
  SCALE_Z,
  ZONES_2D,
  CRANE_BASE_M,
  OFFICE_RECT_M,
  MUSTER_RECT_M,
  ENTRY_GATE_M,
  CAMERAS_M,
  meterTo3D,
  zoneRect3D,
  isInRestricted,
  siteTwin,
  startTwinPolling,
  stepSiteTwin,
  subscribeSiteTwin,
  clearTwinAlerts,
  toggleTwinSiren,
  toggleTwinCrane,
  triggerSimFall,
} from '../utils/siteTwinStore';
import { startSirenAudio, stopSirenAudio } from '../utils/sirenAudio';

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

function TwinTicker() {
  useFrame(() => {
    stepSiteTwin(performance.now());
  });
  return null;
}

function SimSkeletonSvg({ pose, swing = 0 }) {
  if (!pose) return null;
  const riskColor = pose.posture_risk === 'CRITICAL' || pose.posture_risk === 'HIGH'
    ? '#dc2626'
    : pose.posture_risk === 'WARNING'
    ? '#d97706'
    : '#059669';

  if (pose.fall_vector_detected) {
    return (
      <svg viewBox="0 0 120 76" className="w-full h-24 rounded-lg bg-slate-900 border border-slate-800">
        <line x1="8" y1="64" x2="112" y2="64" stroke="#d5cfbe" strokeWidth="1" strokeDasharray="3 3" />
        {/* Fallen horizontal skeleton */}
        <line x1="22" y1="54" x2="54" y2="56" stroke={riskColor} strokeWidth="2.4" strokeLinecap="round" />
        <line x1="54" y1="56" x2="82" y2="58" stroke={riskColor} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="82" y1="58" x2="100" y2="52" stroke={riskColor} strokeWidth="2" strokeLinecap="round" />
        <line x1="54" y1="56" x2="72" y2="48" stroke={riskColor} strokeWidth="2" strokeLinecap="round" />
        <line x1="28" y1="54" x2="18" y2="44" stroke={riskColor} strokeWidth="2" strokeLinecap="round" />
        <circle cx="15" cy="52" r="5" fill={riskColor} />
        {[22, 54, 82, 100, 72, 18].map((cx, i) => (
          <circle key={i} cx={cx} cy={[54, 56, 58, 52, 48, 44][i]} r="2.2" fill="#ffd21f" />
        ))}
        <text x="60" y="16" textAnchor="middle" fill={riskColor} fontSize="9" fontWeight="700">FALL VECTOR</text>
      </svg>
    );
  }

  const leanRad = (Math.min(62, pose.lumbar_angle || 0) * Math.PI) / 180;
  const squatDrop = Math.max(0, (165 - (pose.knee_angle || 165)) * 0.14);
  const hipX = 56;
  const hipY = 44 + squatDrop;
  const torsoLen = 20;
  const shX = hipX + Math.sin(leanRad) * torsoLen;
  const shY = hipY - Math.cos(leanRad) * torsoLen;
  const headX = shX + Math.sin(leanRad) * 7;
  const headY = shY - Math.cos(leanRad) * 7;

  const stride = swing * 12;
  const lKneeX = hipX - 4 + stride * 0.5;
  const lKneeY = hipY + (68 - hipY) * 0.52;
  const lFootX = hipX - 5 + stride;
  const lFootY = 68;
  const rKneeX = hipX + 4 - stride * 0.5;
  const rKneeY = hipY + (68 - hipY) * 0.52;
  const rFootX = hipX + 5 - stride;
  const rFootY = 68;

  const lHandX = pose.arms_overhead ? shX - 10 : shX - 7 - stride * 0.6;
  const lHandY = pose.arms_overhead ? Math.max(6, shY - 17) : shY + 14;
  const rHandX = pose.arms_overhead ? shX + 10 : shX + 7 + stride * 0.6;
  const rHandY = pose.arms_overhead ? Math.max(6, shY - 17) : shY + 14;

  const joints = [
    [headX, headY], [shX, shY], [hipX, hipY],
    [lHandX, lHandY], [rHandX, rHandY],
    [lKneeX, lKneeY], [rKneeX, rKneeY],
    [lFootX, lFootY], [rFootX, rFootY],
  ];

  return (
    <svg viewBox="0 0 120 76" className="w-full h-24 rounded-lg bg-slate-900 border border-slate-800">
      <line x1="16" y1="69" x2="104" y2="69" stroke="#d5cfbe" strokeWidth="1" strokeDasharray="3 3" />
      <line x1={hipX} y1={hipY} x2={shX} y2={shY} stroke={riskColor} strokeWidth="2.6" strokeLinecap="round" />
      <line x1={shX} y1={shY} x2={lHandX} y2={lHandY} stroke={riskColor} strokeWidth="2" strokeLinecap="round" />
      <line x1={shX} y1={shY} x2={rHandX} y2={rHandY} stroke={riskColor} strokeWidth="2" strokeLinecap="round" />
      <line x1={hipX} y1={hipY} x2={lKneeX} y2={lKneeY} stroke={riskColor} strokeWidth="2.2" strokeLinecap="round" />
      <line x1={lKneeX} y1={lKneeY} x2={lFootX} y2={lFootY} stroke={riskColor} strokeWidth="2.2" strokeLinecap="round" />
      <line x1={hipX} y1={hipY} x2={rKneeX} y2={rKneeY} stroke={riskColor} strokeWidth="2.2" strokeLinecap="round" />
      <line x1={rKneeX} y1={rKneeY} x2={rFootX} y2={rFootY} stroke={riskColor} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx={headX} cy={headY} r="4.6" fill="none" stroke={riskColor} strokeWidth="2" />
      {joints.slice(1).map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="2.2" fill="#ffd21f" />
      ))}
    </svg>
  );
}

function SyncedHuman({ index, livePose, simPoseOn }) {
  const rootRef = useRef();
  const bodyRef = useRef();
  const torsoRef = useRef();
  const leftLegRef = useRef();
  const rightLegRef = useRef();
  const leftArmRef = useRef();
  const rightArmRef = useRef();
  const skelRef = useRef();
  const ringMatRef = useRef();
  const pulseRingRef = useRef();
  const vestMatRef = useRef();
  const helmetMatRef = useRef();
  const brimMatRef = useRef();

  const wInit = siteTwin.workers[index];

  useFrame((state) => {
    const w = siteTwin.workers[index];
    if (!w) return;
    const t = state.clock.elapsedTime;
    const [wx, wz] = meterTo3D(w.x, w.y);
    const camPose = index === 0 ? livePose?.workers?.[0]?.analysis : null;
    const poseAnalysis = camPose || (simPoseOn ? w.pose : null);
    const poseRisk = poseAnalysis?.posture_risk;
    // Authoritative zone check + active pose risk
    const inRed = Boolean(
      siteTwin.sirenActive
      || w.inRestricted
      || isInRestricted(w.x, w.y)
      || poseRisk === 'CRITICAL'
      || poseRisk === 'HIGH'
    );
    const isWarn = !inRed && (w.risk === 'WARNING' || poseRisk === 'WARNING');

    const fallen = Boolean(poseAnalysis?.fall_vector_detected);
    const squatDrop = poseAnalysis && !fallen
      ? Math.max(0, (145 - (poseAnalysis.knee_angle || 160)) * 0.003)
      : 0;
    const waistLeanRad = poseAnalysis && !fallen
      ? Math.min(0.55, Math.max(0, (((poseAnalysis.lumbar_angle || 0) - 18) * 0.75 * Math.PI) / 180))
      : 0;

    if (rootRef.current) {
      // Keep root flat on the floor so ground rings never tilt or clip
      rootRef.current.position.set(wx, 0, wz);
      rootRef.current.rotation.y = w.heading || 0;
      rootRef.current.rotation.x = 0;
    }
    if (bodyRef.current) {
      bodyRef.current.position.set(0, fallen ? 0.22 : Math.max(0, (w.bob || 0) - squatDrop), 0);
      bodyRef.current.rotation.x = fallen ? 1.48 : 0;
    }
    if (torsoRef.current) {
      torsoRef.current.rotation.x = waistLeanRad;
    }
    if (leftLegRef.current) leftLegRef.current.rotation.x = w.swing || 0;
    if (rightLegRef.current) rightLegRef.current.rotation.x = -(w.swing || 0);

    if (poseAnalysis?.arms_overhead) {
      if (leftArmRef.current) leftArmRef.current.rotation.x = -2.45;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -2.45;
    } else if (w.mode === 'hold') {
      if (leftArmRef.current) leftArmRef.current.rotation.x = -1.15;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -1.15;
    } else {
      if (leftArmRef.current) leftArmRef.current.rotation.x = -(w.swing || 0) * 0.72;
      if (rightArmRef.current) rightArmRef.current.rotation.x = (w.swing || 0) * 0.72;
    }

    if (skelRef.current) {
      skelRef.current.visible = Boolean(simPoseOn || camPose);
      const c = inRed ? '#ef4444' : isWarn ? '#f59e0b' : '#10b981';
      skelRef.current.children.forEach((child) => {
        if (child.material?.color) child.material.color.set(c);
      });
    }

    if (ringMatRef.current) {
      ringMatRef.current.color.set(inRed ? '#dc2626' : isWarn ? '#d97706' : '#059669');
      ringMatRef.current.opacity = inRed
        ? 0.65 + Math.abs(Math.sin(t * 8)) * 0.35
        : 0.78;
    }
    if (pulseRingRef.current) {
      if (inRed) {
        const s = 1.0 + ((t * 1.6) % 1.15);
        pulseRingRef.current.scale.set(s, s, 1);
        pulseRingRef.current.material.opacity = Math.max(0, 0.72 - (s - 1.0) * 0.62);
        pulseRingRef.current.visible = true;
      } else {
        pulseRingRef.current.visible = false;
      }
    }
    if (vestMatRef.current) {
      vestMatRef.current.color.set(inRed ? '#dc2626' : w.vest);
    }
    if (helmetMatRef.current && brimMatRef.current) {
      const hc = inRed ? '#ffffff' : '#ffd21f';
      helmetMatRef.current.color.set(hc);
      brimMatRef.current.color.set(hc);
    }
  });

  return (
    <group ref={rootRef}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.028, 0]}>
        <ringGeometry args={[0.38, 0.5, 28]} />
        <meshBasicMaterial ref={ringMatRef} color="#059669" transparent opacity={0.78} />
      </mesh>
      <mesh ref={pulseRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 0]} visible={false}>
        <ringGeometry args={[0.5, 0.62, 28]} />
        <meshBasicMaterial color="#dc2626" transparent opacity={0.6} />
      </mesh>

      <group ref={bodyRef}>
      <group ref={leftLegRef} position={[-0.12, 0.76, 0]}>
        <mesh position={[0, -0.34, 0]}>
          <capsuleGeometry args={[0.085, 0.5, 6, 10]} />
          <meshStandardMaterial color={wInit.pants} roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.68, 0.05]}>
          <boxGeometry args={[0.14, 0.12, 0.24]} />
          <meshStandardMaterial color="#18181b" roughness={0.9} />
        </mesh>
      </group>
      <group ref={rightLegRef} position={[0.12, 0.76, 0]}>
        <mesh position={[0, -0.34, 0]}>
          <capsuleGeometry args={[0.085, 0.5, 6, 10]} />
          <meshStandardMaterial color={wInit.pants} roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.68, 0.05]}>
          <boxGeometry args={[0.14, 0.12, 0.24]} />
          <meshStandardMaterial color="#18181b" roughness={0.9} />
        </mesh>
      </group>

      {/* Upper body pivoted at the hips so lumbar bend tilts only torso, not legs or floor ring */}
      <group ref={torsoRef} position={[0, 0.78, 0]}>
        <mesh position={[0, 0.30, 0]}>
          <boxGeometry args={[0.42, 0.58, 0.24]} />
          <meshStandardMaterial ref={vestMatRef} color={wInit.vest} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <boxGeometry args={[0.435, 0.06, 0.25]} />
          <meshStandardMaterial color="#e5e7eb" emissive="#d4d4d8" emissiveIntensity={0.2} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.39, 0]}>
          <boxGeometry args={[0.435, 0.05, 0.25]} />
          <meshStandardMaterial color="#e5e7eb" emissive="#d4d4d8" emissiveIntensity={0.2} roughness={0.3} />
        </mesh>

        <group ref={leftArmRef} position={[-0.29, 0.54, 0]}>
          <mesh position={[0, -0.24, 0]}>
            <capsuleGeometry args={[0.065, 0.38, 6, 10]} />
            <meshStandardMaterial color="#374151" roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.5, 0]}>
            <sphereGeometry args={[0.065, 10, 10]} />
            <meshStandardMaterial color={wInit.skin} roughness={0.65} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.29, 0.54, 0]}>
          <mesh position={[0, -0.24, 0]}>
            <capsuleGeometry args={[0.065, 0.38, 6, 10]} />
            <meshStandardMaterial color="#374151" roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.5, 0]}>
            <sphereGeometry args={[0.065, 10, 10]} />
            <meshStandardMaterial color={wInit.skin} roughness={0.65} />
          </mesh>
        </group>

        <mesh position={[0, 0.64, 0]}>
          <cylinderGeometry args={[0.07, 0.08, 0.1, 10]} />
          <meshStandardMaterial color={wInit.skin} roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.78, 0]}>
          <sphereGeometry args={[0.145, 16, 16]} />
          <meshStandardMaterial color={wInit.skin} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.84, 0]}>
          <sphereGeometry args={[0.165, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial ref={helmetMatRef} color="#ffd21f" roughness={0.32} metalness={0.1} />
        </mesh>
        <mesh position={[0, 0.83, 0.03]}>
          <cylinderGeometry args={[0.185, 0.185, 0.025, 16]} />
          <meshStandardMaterial ref={brimMatRef} color="#ffd21f" roughness={0.32} />
        </mesh>
        {/* 3D keypoint spine & shoulder markers shown when pose analysis is active */}
        <group ref={skelRef} visible={false}>
          <mesh position={[0, 0.58, 0]}><sphereGeometry args={[0.045, 8, 8]} /><meshBasicMaterial color="#10b981" /></mesh>
          <mesh position={[-0.27, 0.54, 0]}><sphereGeometry args={[0.04, 8, 8]} /><meshBasicMaterial color="#10b981" /></mesh>
          <mesh position={[0.27, 0.54, 0]}><sphereGeometry args={[0.04, 8, 8]} /><meshBasicMaterial color="#10b981" /></mesh>
          <mesh position={[0, 0.02, 0]}><sphereGeometry args={[0.045, 8, 8]} /><meshBasicMaterial color="#10b981" /></mesh>
          <mesh position={[0, 0.30, 0.14]}><boxGeometry args={[0.03, 0.54, 0.03]} /><meshBasicMaterial color="#10b981" /></mesh>
          <mesh position={[0, 0.54, 0.14]}><boxGeometry args={[0.56, 0.03, 0.03]} /><meshBasicMaterial color="#10b981" /></mesh>
        </group>
      </group>
      </group>
    </group>
  );
}

function SirenBeacon({ active }) {
  const matRef = useRef();
  const waveRef = useRef();
  const [ox, oz] = meterTo3D((OFFICE_RECT_M.x1 + OFFICE_RECT_M.x2) / 2 + 1.0, (OFFICE_RECT_M.y1 + OFFICE_RECT_M.y2) / 2);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (matRef.current) matRef.current.emissiveIntensity = active ? 1.5 + Math.abs(Math.sin(t * 9)) * 3.5 : 0.15;
    if (waveRef.current) {
      if (active) {
        const s = 0.6 + ((t * 1.8) % 2.4);
        waveRef.current.scale.set(s, s, 1);
        waveRef.current.material.opacity = Math.max(0, 0.7 - (s - 0.6) * 0.28);
        waveRef.current.visible = true;
      } else {
        waveRef.current.visible = false;
      }
    }
  });

  return (
    <group position={[ox, 2.3, oz]}>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.9, 8]} />
        <meshStandardMaterial color="#374151" />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <sphereGeometry args={[0.2, 16, 16]} />
        <meshStandardMaterial ref={matRef} color={active ? '#ef4444' : '#7f1d1d'} emissive="#ef4444" emissiveIntensity={0.15} toneMapped={false} />
      </mesh>
      {active && <pointLight position={[0, 1.1, 0]} color="#ef4444" intensity={18} distance={14} />}
      <mesh ref={waveRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.26, 0]} visible={false}>
        <ringGeometry args={[1.4, 1.65, 32]} />
        <meshBasicMaterial color="#ef4444" transparent opacity={0.5} />
      </mesh>
    </group>
  );
}

function SyncedCrane({ halted }) {
  const jibRef = useRef();
  const beaconMatRef = useRef();
  const [cx, cz] = meterTo3D(CRANE_BASE_M[0], CRANE_BASE_M[1]);

  useFrame((state) => {
    if (jibRef.current) jibRef.current.rotation.y = siteTwin.craneAngle;
    if (beaconMatRef.current) {
      beaconMatRef.current.emissiveIntensity = halted
        ? 1.2 + Math.abs(Math.sin(state.clock.elapsedTime * 8)) * 2.5
        : 0.25;
    }
  });

  return (
    <group position={[cx, 0, cz]}>
      <mesh position={[0, 0.2, 0]}><boxGeometry args={[2.0, 0.4, 2.0]} /><meshStandardMaterial color="#78716c" roughness={0.9} /></mesh>
      <mesh position={[0, 4.8, 0]}><boxGeometry args={[0.68, 9.2, 0.68]} /><meshStandardMaterial color={halted ? '#ef4444' : '#eab308'} wireframe /></mesh>
      <mesh position={[0, 4.8, 0]}><boxGeometry args={[0.52, 9.2, 0.52]} /><meshStandardMaterial color={halted ? '#b91c1c' : '#ca8a04'} roughness={0.5} metalness={0.3} opacity={0.35} transparent /></mesh>
      <mesh position={[0.55, 8.9, 0]}><boxGeometry args={[0.9, 0.85, 0.9]} /><meshStandardMaterial color="#1f2937" roughness={0.4} metalness={0.4} /></mesh>
      <mesh position={[0.55, 9.5, 0]}>
        <sphereGeometry args={[0.16, 12, 12]} />
        <meshStandardMaterial ref={beaconMatRef} color={halted ? '#ef4444' : '#10b981'} emissive={halted ? '#ef4444' : '#10b981'} emissiveIntensity={0.25} toneMapped={false} />
      </mesh>
      <group ref={jibRef} position={[0, 9.5, 0]}>
        <mesh position={[-3.2, 0, 0]}><boxGeometry args={[8.4, 0.42, 0.5]} /><meshStandardMaterial color={halted ? '#dc2626' : '#ffd21f'} roughness={0.4} metalness={0.25} /></mesh>
        <mesh position={[2.2, 0, 0]}><boxGeometry args={[2.6, 0.42, 0.6]} /><meshStandardMaterial color="#374151" roughness={0.7} /></mesh>
        <mesh position={[3.1, -0.35, 0]}><boxGeometry args={[1.1, 0.75, 0.9]} /><meshStandardMaterial color="#57534e" roughness={0.9} /></mesh>
        <mesh position={[-5.2, -2.8, 0]}><cylinderGeometry args={[0.03, 0.03, 5.4, 8]} /><meshStandardMaterial color="#1f1e1a" /></mesh>
        <mesh position={[-5.2, -5.65, 0]}><boxGeometry args={[1.4, 0.45, 0.7]} /><meshStandardMaterial color="#52525b" metalness={0.6} roughness={0.35} /></mesh>
      </group>
    </group>
  );
}

function SiteStructure({ sirenActive, craneHalted }) {
  const [mx, mz] = meterTo3D((MUSTER_RECT_M.x1 + MUSTER_RECT_M.x2) / 2, (MUSTER_RECT_M.y1 + MUSTER_RECT_M.y2) / 2);
  const [ox, oz] = meterTo3D((OFFICE_RECT_M.x1 + OFFICE_RECT_M.x2) / 2, (OFFICE_RECT_M.y1 + OFFICE_RECT_M.y2) / 2);
  const officeW = (OFFICE_RECT_M.x2 - OFFICE_RECT_M.x1) * SCALE_X;
  const officeD = (OFFICE_RECT_M.y2 - OFFICE_RECT_M.y1) * SCALE_Z;

  // All three zones derived 1-to-1 from ZONES_2D polygons
  const zoneA = zoneRect3D(ZONES_2D[0]);
  const zoneB = zoneRect3D(ZONES_2D[1]);
  const zoneC = zoneRect3D(ZONES_2D[2]);

  const colXs = [zoneC.cx - zoneC.w / 2 + 0.25, zoneC.cx, zoneC.cx + zoneC.w / 2 - 0.25];
  const colZs = [zoneC.cz - zoneC.d / 2 + 0.2, zoneC.cz + zoneC.d / 2 - 0.2];

  return (
    <group>
      {/* Site slab matching exact 40m x 30m perimeter */}
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <boxGeometry args={[SITE_W * SCALE_X, 0.12, SITE_H * SCALE_Z]} />
        <meshStandardMaterial color="#d6d1c6" roughness={0.92} />
      </mesh>

      {/* ZONE-A (General Assembly) */}
      <mesh position={[zoneA.cx, 0.008, zoneA.cz]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[zoneA.w, zoneA.d]} />
        <meshStandardMaterial color="#10b981" opacity={0.10} transparent />
      </mesh>

      {/* Safe muster pad (same coordinates as 2D Floor Map) */}
      <mesh position={[mx, 0.015, mz]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[(MUSTER_RECT_M.x2 - MUSTER_RECT_M.x1) * SCALE_X, (MUSTER_RECT_M.y2 - MUSTER_RECT_M.y1) * SCALE_Z]} />
        <meshStandardMaterial color="#10b981" opacity={sirenActive ? 0.42 : 0.18} transparent />
      </mesh>

      {/* ZONE-B (Restricted Crane Swing Zone) */}
      <mesh position={[zoneB.cx, 0.012, zoneB.cz]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[zoneB.w, zoneB.d]} />
        <meshStandardMaterial color="#dc2626" opacity={craneHalted || sirenActive ? 0.34 : 0.18} transparent />
      </mesh>

      {/* ZONE-C (Scaffold Deck floor + frame derived directly from ZONES_2D[2]) */}
      <mesh position={[zoneC.cx, 0.014, zoneC.cz]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[zoneC.w, zoneC.d]} />
        <meshStandardMaterial color="#d97706" opacity={0.18} transparent />
      </mesh>
      {colXs.flatMap((x) => colZs.map((z) => (
        <mesh key={`${x}-${z}`} position={[x, 2.2, z]}>
          <boxGeometry args={[0.26, 4.4, 0.26]} />
          <meshStandardMaterial color="#3f3d36" metalness={0.35} roughness={0.55} />
        </mesh>
      )))}
      <mesh position={[zoneC.cx, 2.25, zoneC.cz]}><boxGeometry args={[zoneC.w, 0.2, zoneC.d]} /><meshStandardMaterial color="#b5ad96" roughness={0.75} opacity={0.8} transparent /></mesh>
      <mesh position={[zoneC.cx, 4.35, zoneC.cz]}><boxGeometry args={[zoneC.w, 0.2, zoneC.d]} /><meshStandardMaterial color="#a39b84" opacity={0.62} transparent roughness={0.75} /></mesh>
      <mesh position={[zoneC.cx, 3.0, zoneC.cz + zoneC.d / 2 - 0.12]}><boxGeometry args={[zoneC.w - 0.2, 0.08, 0.08]} /><meshStandardMaterial color="#ffd21f" roughness={0.4} /></mesh>
      <mesh position={[zoneC.cx, 5.05, zoneC.cz + zoneC.d / 2 - 0.12]}><boxGeometry args={[zoneC.w - 0.2, 0.08, 0.08]} /><meshStandardMaterial color="#ffd21f" roughness={0.4} /></mesh>

      {/* Site office container (exact match to OFFICE_RECT_M) */}
      <mesh position={[ox, 1.15, oz]}>
        <boxGeometry args={[officeW, 2.3, officeD]} />
        <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.2} />
      </mesh>
      <SirenBeacon active={sirenActive} />
      <SyncedCrane halted={craneHalted} />

      {/* South Entry Gate matching 2D Floor Map */}
      {(() => {
        const [gx, gz] = meterTo3D((ENTRY_GATE_M.x1 + ENTRY_GATE_M.x2) / 2, ENTRY_GATE_M.y);
        const gw = (ENTRY_GATE_M.x2 - ENTRY_GATE_M.x1) * SCALE_X;
        return (
          <group position={[gx, 0, gz]}>
            <mesh position={[-gw / 2, 0.75, 0]}><boxGeometry args={[0.18, 1.5, 0.18]} /><meshStandardMaterial color="#1f1e1a" /></mesh>
            <mesh position={[gw / 2, 0.75, 0]}><boxGeometry args={[0.18, 1.5, 0.18]} /><meshStandardMaterial color="#1f1e1a" /></mesh>
            <mesh position={[0, 0.9, 0]}><boxGeometry args={[gw, 0.12, 0.1]} /><meshStandardMaterial color="#ffd21f" /></mesh>
          </group>
        );
      })()}

      {/* Matching blue camera poles from CAMERAS_M */}
      {CAMERAS_M.map((cam) => {
        const [px, pz] = meterTo3D(cam.x_m, cam.y_m);
        return (
          <group key={cam.id} position={[px, 0, pz]}>
            <mesh position={[0, 1.5, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 3.0, 8]} />
              <meshStandardMaterial color="#475569" />
            </mesh>
            <mesh position={[0, 3.08, 0]}>
              <boxGeometry args={[0.28, 0.22, 0.38]} />
              <meshStandardMaterial color="#1d57b8" />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export default function BimDigitalTwinPage() {
  const isDark = useIsDark();
  const [snap, setSnap] = useState({
    sirenActive: siteTwin.sirenActive,
    craneHalted: siteTwin.craneHalted,
    alerts: siteTwin.alerts,
  });
  const [poseOn, setPoseOn] = useState(false);
  const [poseBusy, setPoseBusy] = useState(false);
  const [poseData, setPoseData] = useState(null);
  const [poseErr, setPoseErr] = useState('');
  const [simPoseOn, setSimPoseOn] = useState(true);
  const [selectedWorkerId, setSelectedWorkerId] = useState('W-101');
  const [statusMin, setStatusMin] = useState(false);
  const [alertsMin, setAlertsMin] = useState(false);
  const [simTick, setSimTick] = useState(0);
  const startedCamRef = useRef(false);

  // Sample real-time simulated worker poses at ~6 Hz (zero R3F per-frame React overhead)
  useEffect(() => {
    if (!simPoseOn) return undefined;
    const id = setInterval(() => setSimTick((v) => (v + 1) % 10000), 160);
    return () => clearInterval(id);
  }, [simPoseOn]);

  useEffect(() => {
    const stopPoll = startTwinPolling();
    const unsub = subscribeSiteTwin(() => {
      setSnap({
        sirenActive: siteTwin.sirenActive,
        craneHalted: siteTwin.craneHalted,
        alerts: siteTwin.alerts,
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

  // Real-time posture polling against CAM-01 when toggled on
  useEffect(() => {
    if (!poseOn) return undefined;
    let cancelled = false;
    let running = false;

    const tick = async () => {
      if (running || cancelled) return;
      running = true;
      try {
        const res = await axios.get('/api/pose/live/CAM-01?include_image=true', { timeout: 15000 });
        if (!cancelled) {
          setPoseData(res.data);
          setPoseErr(res.data?.live ? '' : 'Start CAM-01 to stream live posture.');
        }
      } catch (e) {
        if (!cancelled) setPoseErr(e.response?.data?.detail || 'Live posture unavailable.');
      } finally {
        running = false;
      }
    };

    tick();
    const timer = setInterval(tick, 1400);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [poseOn]);

  // Release CAM-01 on unmount only if Live Posture started it
  useEffect(() => {
    return () => {
      if (startedCamRef.current) {
        startedCamRef.current = false;
        axios.delete('/api/stream/local-webcam/CAM-01/stop').catch(() => {});
      }
    };
  }, []);

  const toggleLivePosture = async () => {
    if (poseOn) {
      setPoseOn(false);
      setPoseData(null);
      setPoseErr('');
      if (startedCamRef.current) {
        startedCamRef.current = false;
        await axios.delete('/api/stream/local-webcam/CAM-01/stop').catch(() => {});
      }
      return;
    }

    setPoseBusy(true);
    setPoseErr('');
    try {
      const st = await axios.get('/api/stream/status', { timeout: 6000 }).then((r) => r.data).catch(() => null);
      if (!st?.cameras?.['CAM-01']?.live) {
        const startRes = await axios.post('/api/stream/local-webcam/CAM-01/start', null, { timeout: 15000 });
        startedCamRef.current = true;
        if (startRes?.data?.warming_up) {
          for (let i = 0; i < 10; i += 1) {
            await new Promise((r) => setTimeout(r, 800));
            const poll = await axios.get('/api/stream/status', { timeout: 4000 }).then((r) => r.data).catch(() => null);
            if (poll?.cameras?.['CAM-01']?.live) break;
            if (poll?.local_webcam?.error) throw new Error(poll.local_webcam.error);
          }
        }
      }
      setPoseOn(true);
    } catch (e) {
      setPoseErr(e.response?.data?.detail || e.message || 'Could not start CAM-01 for live posture.');
    } finally {
      setPoseBusy(false);
    }
  };

  const bgColor = isDark ? '#151411' : '#f4f2eb';
  const cellColor = isDark ? '#2c2923' : '#d5cfbe';
  const sectionColor = isDark ? '#4a463c' : '#b5ad96';
  const firstWorkerPose = poseData?.workers?.[0]?.analysis || null;
  const simWorker = siteTwin.workers.find((w) => w.id === selectedWorkerId) || siteTwin.workers[0];
  const simPose = simWorker?.pose || null;
  void simTick;

  return (
    <div className="space-y-4 sm:space-y-6 flex flex-col sm:h-[82vh]">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
            <Box className="w-6 h-6 text-amber-500" /> 3D Site Model
          </h2>
          <p className="text-sm text-slate-500">Live-linked with Floor Map, Siren, Crane &amp; Posture.</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSimPoseOn((v) => !v)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
              simPoseOn
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : 'bg-white border-slate-700 text-slate-100'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            {simPoseOn ? 'Sim pose: On' : 'Sim pose'}
          </button>
          <button
            type="button"
            onClick={toggleLivePosture}
            disabled={poseBusy}
            className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border disabled:opacity-60 ${
              poseOn
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : 'bg-white border-slate-700 text-slate-100'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            {poseBusy ? 'Starting…' : poseOn ? 'Cam pose: On' : 'Cam pose'}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !snap.sirenActive;
              if (next) startSirenAudio(); else stopSirenAudio();
              toggleTwinSiren(next);
            }}
            className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
              snap.sirenActive ? 'bg-red-600 text-white border-red-600' : 'bg-white border-slate-700 text-slate-100'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            {snap.sirenActive ? 'Reset siren' : 'Trigger siren'}
          </button>
          <button
            type="button"
            onClick={() => toggleTwinCrane(!snap.craneHalted)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
              snap.craneHalted ? 'bg-red-600 text-white border-red-600' : 'bg-amber-500 text-slate-950 border-amber-500'
            }`}
          >
            <StopCircle className="w-3.5 h-3.5" />
            {snap.craneHalted ? 'Restore crane' : 'Halt crane'}
          </button>
        </div>
      </div>

      <div className="glass-panel relative overflow-hidden h-[340px] sm:h-auto sm:flex-1 sm:min-h-[440px]">
        <div className="absolute top-2.5 left-2.5 right-2.5 sm:top-3 sm:left-3 sm:right-3 z-10 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
          <div className={`pointer-events-auto glass-panel text-[11px] sm:text-xs max-w-full ${statusMin ? 'px-2.5 py-1.5 rounded-full' : 'px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 space-y-0.5 sm:space-y-1'}`}>
            <div className="font-bold text-slate-100 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0">
                <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
                <span className="truncate">{snap.sirenActive ? 'Evacuating' : snap.craneHalted ? 'Crane halted' : `${siteTwin.workers.length} workers active`}</span>
              </span>
              <button
                type="button"
                onClick={() => setStatusMin((v) => !v)}
                className="cx-inline-btn text-slate-500 hover:text-slate-100 cursor-pointer shrink-0"
                aria-label={statusMin ? 'Expand status' : 'Minimize status'}
                title={statusMin ? 'Expand' : 'Minimize'}
              >
                {statusMin ? <Maximize2 className="w-3 h-3" /> : <Minus className="w-3.5 h-3.5" />}
              </button>
            </div>
            {!statusMin && (
              <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-500">
                <span className="flex items-center gap-1 whitespace-nowrap"><span className={`w-2 h-2 rounded-full ${snap.sirenActive ? 'bg-red-500' : 'bg-emerald-500'}`} />Siren: {snap.sirenActive ? 'On' : 'Off'}</span>
                <span className="flex items-center gap-1 whitespace-nowrap"><span className={`w-2 h-2 rounded-full ${snap.craneHalted ? 'bg-red-500' : 'bg-emerald-500'}`} />Crane: {snap.craneHalted ? 'Halted' : 'Running'}</span>
              </div>
            )}
          </div>

          {snap.alerts.length > 0 && (
            <div className={`pointer-events-auto glass-panel ${alertsMin ? 'px-2.5 py-1.5 rounded-full w-auto' : 'p-2 sm:p-3 w-full sm:w-60 space-y-1.5 sm:space-y-2'}`}>
              <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs">
                <span className="font-bold text-red-400 inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" /> Zone alerts ({snap.alerts.length})
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {!alertsMin && (
                    <button type="button" onClick={clearTwinAlerts} className="cx-inline-btn text-[11px] text-slate-500 hover:text-slate-100 cursor-pointer">
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAlertsMin((v) => !v)}
                    className="cx-inline-btn text-slate-500 hover:text-slate-100 cursor-pointer"
                    aria-label={alertsMin ? 'Expand zone alerts' : 'Minimize zone alerts'}
                    title={alertsMin ? 'Expand' : 'Minimize'}
                  >
                    {alertsMin ? <Maximize2 className="w-3 h-3" /> : <Minus className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              {!alertsMin && (
                <div className="space-y-1 max-h-20 sm:max-h-36 overflow-y-auto">
                  {snap.alerts.slice(0, 4).map((a) => (
                    <div key={a.id} className="px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-[10px] sm:text-[11px] flex items-center justify-between gap-2">
                      <span className="font-bold text-red-400 truncate">{a.worker_id} → {a.zone_id}</span>
                      <span className="text-slate-500 tabular-nums shrink-0">
                        {new Date(a.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live 3D Canvas */}
        <div className="absolute inset-0" style={{ backgroundColor: bgColor }}>
          <Canvas shadows camera={{ position: [12, 13, 18], fov: 44 }}>
            <color attach="background" args={[bgColor]} />
            <ambientLight intensity={0.75} />
            <directionalLight position={[12, 16, 10]} intensity={1.05} castShadow />

            <TwinTicker />
            <SiteStructure sirenActive={snap.sirenActive} craneHalted={snap.craneHalted} />
            {siteTwin.workers.map((w, i) => (
              <SyncedHuman key={w.id} index={i} livePose={poseData} simPoseOn={simPoseOn} />
            ))}

            <Grid
              renderOrder={-1}
              position={[0, -0.12, 0]}
              infiniteGrid
              cellSize={1}
              cellThickness={0.5}
              sectionSize={5}
              sectionThickness={1}
              cellColor={cellColor}
              sectionColor={sectionColor}
              fadeDistance={52}
            />
            <OrbitControls maxPolarAngle={Math.PI / 2.08} minDistance={5} maxDistance={35} />
            <Environment preset="studio" />
          </Canvas>
        </div>

        {/* Real-time Pose Analysis panel (desktop overlay; rendered below canvas on mobile) */}
        {(simPoseOn || poseOn || poseErr) && (
          <div className="hidden sm:block absolute bottom-3 left-3 w-64 z-10 glass-panel p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-100 inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-amber-500" />
                {poseOn ? 'Cam Pose (CAM-01)' : `Sim Pose · ${simWorker?.id || 'W-101'}`}
              </span>
              <button
                type="button"
                onClick={poseOn || poseErr ? toggleLivePosture : () => setSimPoseOn(false)}
                className="cx-inline-btn text-slate-500 hover:text-slate-100 cursor-pointer"
                aria-label="Close pose panel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {poseOn || poseErr ? (
              <>
                {poseErr && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-red-400">
                    <span className="leading-snug">{poseErr}</span>
                    {!poseOn && !poseBusy && (
                      <button
                        type="button"
                        onClick={toggleLivePosture}
                        className="cx-inline-btn text-amber-600 font-bold shrink-0 cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
                {poseData?.annotated_image_base64 && (
                  <img
                    src={`data:image/jpeg;base64,${poseData.annotated_image_base64}`}
                    alt="Live posture feed"
                    className="w-full aspect-video object-cover rounded-lg border border-slate-800"
                  />
                )}
                {poseData && (
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                    <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-500 block">Risk</span>
                      <strong className={
                        poseData.overall_risk === 'CRITICAL' || poseData.overall_risk === 'HIGH'
                          ? 'text-red-400'
                          : poseData.overall_risk === 'WARNING'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }>{poseData.overall_risk}</strong>
                    </div>
                    <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-500 block">Lumbar</span>
                      <strong className="text-slate-100">
                        {firstWorkerPose ? `${firstWorkerPose.lumbar_angle.toFixed(1)}°` : '—'}
                      </strong>
                    </div>
                    <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-500 block">Detected</span>
                      <strong className="text-slate-100">{poseData.total_workers}</strong>
                    </div>
                    <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-500 block">Fall</span>
                      <strong className={firstWorkerPose?.fall_vector_detected ? 'text-red-400' : 'text-emerald-400'}>
                        {firstWorkerPose?.fall_vector_detected ? 'Yes' : 'No'}
                      </strong>
                    </div>
                  </div>
                )}
              </>
            ) : (
              simPose && (
                <>
                  <div className="flex items-center gap-1 flex-wrap">
                    {siteTwin.workers.map((w) => {
                      const active = w.id === selectedWorkerId;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setSelectedWorkerId(w.id)}
                          className={`cx-inline-btn px-2 rounded-full text-[10px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-amber-500 text-slate-950 border-amber-500'
                              : 'bg-white border-slate-700 text-slate-500'
                          }`}
                        >
                          {w.id.replace('W-', '')}
                        </button>
                      );
                    })}
                  </div>
                  <SimSkeletonSvg pose={simPose} swing={simWorker.swing || 0} />
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 truncate">{simWorker.name} · {simPose.label}</span>
                    <button
                      type="button"
                      onClick={() => triggerSimFall(simWorker.id)}
                      className={`cx-inline-btn px-2 rounded text-[10px] font-bold cursor-pointer ${
                        siteTwin.simFallWorkerId === simWorker.id
                          ? 'text-emerald-600'
                          : 'text-red-600'
                      }`}
                    >
                      {siteTwin.simFallWorkerId === simWorker.id ? 'Recover' : 'Test fall'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                    <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-500 block">Risk</span>
                      <strong className={
                        simPose.posture_risk === 'CRITICAL' || simPose.posture_risk === 'HIGH'
                          ? 'text-red-400'
                          : simPose.posture_risk === 'WARNING'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }>{simPose.posture_risk}</strong>
                    </div>
                    <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-500 block">Lumbar</span>
                      <strong className="text-slate-100">{simPose.lumbar_angle.toFixed(1)}°</strong>
                    </div>
                    <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-500 block">Knee</span>
                      <strong className="text-slate-100">{simPose.knee_angle.toFixed(0)}°</strong>
                    </div>
                    <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-500 block">Fall</span>
                      <strong className={simPose.fall_vector_detected ? 'text-red-400' : 'text-emerald-400'}>
                        {simPose.fall_vector_detected ? 'Yes' : 'No'}
                      </strong>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        )}
      </div>

      {/* Mobile Pose Analysis panel below 3D canvas so the scene stays unobstructed */}
      {(simPoseOn || poseOn || poseErr) && (
        <div className="sm:hidden glass-panel p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-100 inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-amber-500" />
              {poseOn ? 'Cam Pose (CAM-01)' : `Sim Pose · ${simWorker?.id || 'W-101'}`}
            </span>
            <button
              type="button"
              onClick={poseOn || poseErr ? toggleLivePosture : () => setSimPoseOn(false)}
              className="cx-inline-btn text-slate-500 hover:text-slate-100 cursor-pointer"
              aria-label="Close pose panel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {poseOn || poseErr ? (
            <>
              {poseErr && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-red-400">
                  <span>{poseErr}</span>
                  {!poseOn && !poseBusy && (
                    <button type="button" onClick={toggleLivePosture} className="cx-inline-btn text-amber-600 font-bold shrink-0 cursor-pointer">
                      Retry
                    </button>
                  )}
                </div>
              )}
              {poseData?.annotated_image_base64 && (
                <img
                  src={`data:image/jpeg;base64,${poseData.annotated_image_base64}`}
                  alt="Live posture feed"
                  className="w-full aspect-video object-cover rounded-lg border border-slate-800"
                />
              )}
              {poseData && (
                <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                  <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Risk</span>
                    <strong className={poseData.overall_risk === 'CRITICAL' || poseData.overall_risk === 'HIGH' ? 'text-red-400' : poseData.overall_risk === 'WARNING' ? 'text-amber-400' : 'text-emerald-400'}>{poseData.overall_risk}</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Lumbar</span>
                    <strong className="text-slate-100">{firstWorkerPose ? `${firstWorkerPose.lumbar_angle.toFixed(1)}°` : '—'}</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Detected</span>
                    <strong className="text-slate-100">{poseData.total_workers}</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Fall</span>
                    <strong className={firstWorkerPose?.fall_vector_detected ? 'text-red-400' : 'text-emerald-400'}>{firstWorkerPose?.fall_vector_detected ? 'Yes' : 'No'}</strong>
                  </div>
                </div>
              )}
            </>
          ) : (
            simPose && (
              <>
                <div className="flex items-center gap-1 flex-wrap">
                  {siteTwin.workers.map((w) => {
                    const active = w.id === selectedWorkerId;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setSelectedWorkerId(w.id)}
                        className={`cx-inline-btn px-2 rounded-full text-[10px] font-bold border cursor-pointer ${
                          active ? 'bg-amber-500 text-slate-950 border-amber-500' : 'bg-white border-slate-700 text-slate-500'
                        }`}
                      >
                        {w.id.replace('W-', '')}
                      </button>
                    );
                  })}
                </div>
                <SimSkeletonSvg pose={simPose} swing={simWorker.swing || 0} />
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 truncate">{simWorker.name} · {simPose.label}</span>
                  <button
                    type="button"
                    onClick={() => triggerSimFall(simWorker.id)}
                    className={`cx-inline-btn px-2 rounded text-[10px] font-bold cursor-pointer ${
                      siteTwin.simFallWorkerId === simWorker.id ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {siteTwin.simFallWorkerId === simWorker.id ? 'Recover' : 'Test fall'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                  <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Risk</span>
                    <strong className={simPose.posture_risk === 'CRITICAL' || simPose.posture_risk === 'HIGH' ? 'text-red-400' : simPose.posture_risk === 'WARNING' ? 'text-amber-400' : 'text-emerald-400'}>{simPose.posture_risk}</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Lumbar</span>
                    <strong className="text-slate-100">{simPose.lumbar_angle.toFixed(1)}°</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Knee</span>
                    <strong className="text-slate-100">{simPose.knee_angle.toFixed(0)}°</strong>
                  </div>
                  <div className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Fall</span>
                    <strong className={simPose.fall_vector_detected ? 'text-red-400' : 'text-emerald-400'}>{simPose.fall_vector_detected ? 'Yes' : 'No'}</strong>
                  </div>
                </div>
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
