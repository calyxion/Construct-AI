import React, { useState, useLayoutEffect, useRef } from 'react';
import {
  LayoutDashboard,
  ShieldAlert,
  Sparkles,
  Video,
  UploadCloud,
  Activity,
  MessageSquareText,
  Map,
  MapPin,
  Users,
  Box,
  Siren,
  FileText,
  BarChart3,
  TrendingUp,
  Receipt,
  Settings,
  ChevronLeft,
  ChevronRight,
  HardHat,
} from 'lucide-react';

export const NAV_GROUPS = [
  {
    id: 'today',
    label: 'Today',
    icon: LayoutDashboard,
    items: [
      { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
      { id: 'alerts', label: 'Incidents', icon: ShieldAlert },
      { id: 'ai_alerts', label: 'Alert reasons', icon: Sparkles },
    ],
  },
  {
    id: 'cameras',
    label: 'Cameras',
    icon: Video,
    items: [
      { id: 'live', label: 'Live feed', icon: Video },
      { id: 'pose', label: 'Posture', icon: Activity },
      { id: 'vlm', label: 'Incident explainer', icon: MessageSquareText },
    ],
  },
  {
    id: 'site',
    label: 'Site',
    icon: Map,
    items: [
      { id: 'floormap', label: 'Floor map', icon: Map },
      { id: 'zones', label: 'Zones', icon: MapPin },
      { id: 'workers', label: 'Workers', icon: Users },
      { id: 'bim', label: 'BIM model', icon: Box },
      { id: 'iot', label: 'Siren & crane', icon: Siren },
    ],
  },
  {
    id: 'records',
    label: 'Records',
    icon: FileText,
    items: [
      { id: 'reports', label: 'Reports', icon: FileText },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'intelligence', label: 'Weekly summary', icon: TrendingUp },
      { id: 'payments', label: 'Fines', icon: Receipt },
    ],
  },
  {
    id: 'system',
    label: 'Settings',
    icon: Settings,
    items: [
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const ALL_NAV_ITEMS = [
  ...NAV_GROUPS.flatMap((g) => g.items),
  { id: 'upload', label: 'Inspect photo', icon: UploadCloud },
];

export function MobileSubNav({ activeTab, setActiveTab }) {
  const activeGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.id === activeTab)) || NAV_GROUPS[0];
  if (activeGroup.items.length <= 1) return null;
  return (
    <div className="cx-mobile-subnav" role="navigation" aria-label={`${activeGroup.label} sections`}>
      {activeGroup.items.map((item) => {
        const Icon = item.icon;
        const active = item.id === activeTab;
        return (
          <button
            key={item.id}
            type="button"
            className={`cx-mobile-subpill${active ? ' is-active' : ''}`}
            onClick={() => setActiveTab(item.id)}
          >
            <Icon size={13} strokeWidth={active ? 2.2 : 1.9} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MobileBottomNav({ activeTab, setActiveTab, openAlertsCount = 0 }) {
  const activeGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.id === activeTab)) || NAV_GROUPS[0];
  return (
    <nav className="cx-mobile-bottom-bar" aria-label="Mobile navigation">
      {NAV_GROUPS.map((group) => {
        const Icon = group.icon;
        const isActive = group.id === activeGroup.id;
        return (
          <button
            key={group.id}
            type="button"
            aria-current={isActive ? 'true' : undefined}
            className={`cx-mobile-btn${isActive ? ' is-active' : ''}`}
            onClick={() => setActiveTab(group.items[0].id)}
          >
            <span className="cx-mobile-icon">
              <Icon size={18} strokeWidth={isActive ? 2.2 : 1.9} aria-hidden="true" />
              {group.id === 'today' && openAlertsCount > 0 && (
                <span className="cx-mobile-dot" aria-hidden="true" />
              )}
            </span>
            <span>{group.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default function Sidebar({ activeTab, setActiveTab, openAlertsCount = 0, wsStatus, onProfileClick }) {
  const [sideOpen, setSideOpen] = useState(true);
  const navRef = useRef(null);
  const btnRefs = useRef({});
  const [pillPos, setPillPos] = useState({ y: 0, h: 38, ready: false });

  const activeGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.id === activeTab)) || NAV_GROUPS[0];

  useLayoutEffect(() => {
    const update = () => {
      const btn = btnRefs.current[activeTab];
      const nav = navRef.current;
      if (!btn || !nav) return;
      const btnRect = btn.getBoundingClientRect();
      const navRect = nav.getBoundingClientRect();
      setPillPos({
        y: btnRect.top - navRect.top + nav.scrollTop,
        h: btnRect.height,
        ready: true,
      });
    };
    update();
    const raf = requestAnimationFrame(update);
    const settle = setTimeout(update, 360);
    const ro = typeof ResizeObserver !== 'undefined' && navRef.current ? new ResizeObserver(update) : null;
    if (ro && navRef.current) ro.observe(navRef.current);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [activeTab, sideOpen]);

  return (
    <aside
      className={`cx-sidebar${sideOpen ? '' : ' is-collapsed'}`}
      aria-label="Main navigation"
    >
      {/* ParkNet-style logo + collapse button */}
      <div className="cx-sidebar-head">
        <div className="cx-brand">
          <div className="cx-brand-mark" aria-hidden="true">
            <HardHat size={18} strokeWidth={2.2} />
          </div>
          {sideOpen && (
            <div className="cx-brand-text">
              <div className="cx-brand-name">CONSTRUCT AI</div>
              <div className="cx-brand-sub">Site safety</div>
            </div>
          )}
        </div>
        <button
          type="button"
          className="cx-collapse-btn"
          aria-label={sideOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          title={sideOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          onClick={() => setSideOpen((p) => !p)}
        >
          {sideOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </button>
      </div>

      {/* Desktop scrollable nav with gliding liquid yellow pill */}
      <nav ref={navRef} className="cx-sidebar-nav">
        {pillPos.ready && (
          <div
            aria-hidden="true"
            className="cx-nav-pill"
            style={{
              height: `${pillPos.h}px`,
              transform: `translateY(${pillPos.y}px)`,
            }}
          />
        )}
        {NAV_GROUPS.map((group) => (
          <div key={group.id} className="cx-nav-group">
            {sideOpen && <div className="cx-nav-group-label">{group.label}</div>}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    btnRefs.current[item.id] = el;
                  }}
                  type="button"
                  title={!sideOpen ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={`cx-nav-btn${isActive ? ' is-active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <Icon size={17} strokeWidth={isActive ? 2.2 : 1.9} aria-hidden="true" />
                  {sideOpen && <span className="cx-nav-label">{item.label}</span>}
                  {sideOpen && item.id === 'alerts' && openAlertsCount > 0 && (
                    <b className="cx-nav-badge">{openAlertsCount}</b>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom clickable profile slot (ParkNet parity) */}
      <div className="cx-sidebar-foot">
        <button
          type="button"
          className="cx-site-chip"
          onClick={() => onProfileClick?.()}
          title="View site profile"
        >
          <div className="cx-site-avatar" aria-hidden="true">AI</div>
          {sideOpen && (
            <div className="cx-site-meta">
              <div className="cx-site-name">Site Operator</div>
              <div className={`cx-site-state${wsStatus === 'connected' ? ' is-live' : ''}`}>
                {wsStatus === 'connected' ? 'Sector 4B · Live' : 'Sector 4B · Offline'}
              </div>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
