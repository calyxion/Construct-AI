import React, { useLayoutEffect, useRef, useState } from 'react';

export default function LiquidTabs({ items = [], value, onChange, ariaLabel = 'Switch view' }) {
  const wrapRef = useRef(null);
  const btnRefs = useRef({});
  const [pill, setPill] = useState({ x: 0, w: 0, ready: false });

  useLayoutEffect(() => {
    const update = () => {
      const wrap = wrapRef.current;
      const btn = btnRefs.current[value];
      if (!wrap || !btn) return;
      const wr = wrap.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      setPill({
        x: br.left - wr.left + wrap.scrollLeft,
        w: br.width,
        ready: true,
      });
    };
    update();
    const raf = requestAnimationFrame(update);
    const ro = typeof ResizeObserver !== 'undefined' && wrapRef.current ? new ResizeObserver(update) : null;
    if (ro && wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [value, items.length]);

  return (
    <div ref={wrapRef} className="cx-tabs" role="tablist" aria-label={ariaLabel}>
      {pill.ready && (
        <span
          aria-hidden="true"
          className="cx-tab-pill"
          style={{ width: `${pill.w}px`, transform: `translateX(${pill.x}px)` }}
        />
      )}
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            className={`cx-tab-btn${active ? ' is-active' : ''}`}
            onClick={() => onChange(item.id)}
          >
            {item.dot !== undefined && (
              <span
                className={`cx-tab-dot${item.dot ? ' is-live' : ''}`}
                aria-hidden="true"
              />
            )}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
