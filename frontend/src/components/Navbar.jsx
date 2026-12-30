import React, { useState, useEffect, useMemo, useRef } from 'react';
import { UploadCloud, KeyRound, Sun, Moon, Clock, Search, X, ArrowRight, ShieldAlert, Users, MapPin } from 'lucide-react';
import { ALL_NAV_ITEMS } from './Sidebar';
import CustomSelect from './CustomSelect';

const SCENARIOS = [
  { value: 'scenario_1', label: 'All PPE worn' },
  { value: 'scenario_2', label: 'Missing helmet' },
  { value: 'scenario_3', label: 'Restricted zone entry' },
  { value: 'scenario_4', label: 'Worker fall' },
];

function enterKey() {
  const key = window.prompt('Access key');
  if (!key) return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `api_key=${encodeURIComponent(key.trim())}; path=/; SameSite=Strict${secure}`;
  window.location.reload();
}

export default function Navbar({
  activeTab,
  activeScenario,
  onScenarioChange,
  wsStatus,
  onUploadClick,
  theme = 'light',
  onToggleTheme,
  liveClock = '',
  workers = [],
  zones = [],
  alerts = [],
  onNavigate,
}) {
  const current = ALL_NAV_ITEMS.find((item) => item.id === activeTab);
  const title = current?.label || 'Overview';
  const isLive = wsStatus === 'connected';
  const showKeyBtn = !['localhost', '127.0.0.1'].includes(window.location.hostname);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showKbdHint, setShowKbdHint] = useState(() => {
    try { return localStorage.getItem('cx_search_hint_seen') !== '1'; } catch { return true; }
  });
  const inputRef = useRef(null);

  const openSearch = () => {
    setSearchOpen(true);
    if (showKbdHint) {
      setShowKbdHint(false);
      try { localStorage.setItem('cx_search_hint_seen', '1'); } catch {}
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showKbdHint]);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [searchOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pages = ALL_NAV_ITEMS.filter((p) => !q || p.label.toLowerCase().includes(q)).slice(0, 6);
    const matchedWorkers = q
      ? workers
          .filter((w) => (w.name || '').toLowerCase().includes(q) || (w.worker_id || '').toLowerCase().includes(q))
          .slice(0, 4)
      : [];
    const matchedZones = q
      ? zones
          .filter((z) => (z.name || '').toLowerCase().includes(q) || (z.id || '').toLowerCase().includes(q))
          .slice(0, 4)
      : [];
    const matchedAlerts = q
      ? alerts
          .filter((a) =>
            (a.event_type || '').toLowerCase().includes(q)
            || (a.worker_id || '').toLowerCase().includes(q)
            || (a.zone_id || '').toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    return { pages, matchedWorkers, matchedZones, matchedAlerts };
  }, [query, workers, zones, alerts]);

  const go = (tab) => {
    onNavigate?.(tab);
    setSearchOpen(false);
  };

  return (
    <>
      <header className="cx-topbar">
        <div className="cx-topbar-left">
          <span className="cx-topbar-title">{title}</span>
          <span className={`cx-live-pill${isLive ? ' is-live' : ''}`}>
            <span className="cx-live-dot" aria-hidden="true" />
            <span className="cx-live-text">{isLive ? 'LIVE' : 'OFFLINE'}</span>
          </span>
        </div>

        <button
          type="button"
          className="cx-cmd-bar"
          onClick={openSearch}
          aria-label="Global search"
        >
          <Search size={14} className="shrink-0" />
          <span className="truncate flex-1 text-left">Search pages, workers, zones…</span>
          {showKbdHint && <kbd className="cx-cmd-kbd">Ctrl K</kbd>}
        </button>

        <div className="cx-topbar-right">
          {liveClock && (
            <div className="cx-top-clock hidden sm:inline-flex" aria-label="Current time">
              <Clock size={14} className="text-amber-500 shrink-0" />
              <span>{liveClock}</span>
            </div>
          )}

          <div className="cx-scenario hidden xl:flex">
            <span className="cx-scenario-label">Scenario</span>
            <CustomSelect
              ariaLabel="Demo scenario"
              value={activeScenario}
              onChange={onScenarioChange}
              options={SCENARIOS}
            />
          </div>

          <button
            type="button"
            className="cx-theme-btn"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {showKeyBtn && (
            <button type="button" className="cx-key-btn" onClick={enterKey}>
              <KeyRound size={14} aria-hidden="true" />
              <span>Access key</span>
            </button>
          )}

          <button type="button" className="cx-inspect-btn" onClick={onUploadClick}>
            <UploadCloud size={15} aria-hidden="true" />
            <span>Inspect photo</span>
          </button>
        </div>
      </header>

      {searchOpen && (
        <div className="cx-cmd-backdrop" onClick={() => setSearchOpen(false)}>
          <div className="cx-cmd-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Global search">
            <div className="cx-cmd-input-row">
              <Search size={16} className="text-slate-500 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pages, workers, zones, incidents…"
                className="cx-cmd-input"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="cx-inline-btn text-slate-500 cursor-pointer"
                aria-label="Close search"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-2 max-h-[60vh] overflow-y-auto space-y-2">
              {results.pages.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pages</div>
                  {results.pages.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button key={item.id} type="button" className="cx-cmd-row" onClick={() => go(item.id)}>
                        <Icon size={15} className="text-amber-500 shrink-0" />
                        <span className="text-sm font-semibold text-slate-100 flex-1">{item.label}</span>
                        <ArrowRight size={14} className="text-slate-500 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}

              {results.matchedWorkers.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Workers</div>
                  {results.matchedWorkers.map((w) => (
                    <button key={w.worker_id} type="button" className="cx-cmd-row" onClick={() => go('workers')}>
                      <Users size={15} className="text-blue-400 shrink-0" />
                      <span className="text-sm font-semibold text-slate-100 flex-1">{w.name || w.worker_id}</span>
                      <span className="text-xs text-slate-500">{w.worker_id}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.matchedZones.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Zones</div>
                  {results.matchedZones.map((z) => (
                    <button key={z.id} type="button" className="cx-cmd-row" onClick={() => go('zones')}>
                      <MapPin size={15} className="text-emerald-400 shrink-0" />
                      <span className="text-sm font-semibold text-slate-100 flex-1">{z.name}</span>
                      <span className="text-xs text-slate-500">{z.id}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.matchedAlerts.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Incidents</div>
                  {results.matchedAlerts.map((a, idx) => (
                    <button key={a.id || idx} type="button" className="cx-cmd-row" onClick={() => go('alerts')}>
                      <ShieldAlert size={15} className="text-red-400 shrink-0" />
                      <span className="text-sm font-semibold text-slate-100 flex-1 truncate">
                        {(a.event_type || 'Alert').replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs text-slate-500">{a.worker_id || a.severity}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.pages.length === 0
                && results.matchedWorkers.length === 0
                && results.matchedZones.length === 0
                && results.matchedAlerts.length === 0 && (
                  <div className="py-8 text-center text-sm text-slate-500">No matches found.</div>
                )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
