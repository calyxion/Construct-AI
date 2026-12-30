import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

export default function CustomSelect({
  options = [],
  value,
  onChange,
  ariaLabel = 'Select option',
  placeholder = 'Select…',
  className = '',
  fullWidth = false,
  pill = true,
}) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState(null);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const normalized = options.map((opt) =>
    typeof opt === 'object' ? opt : { value: opt, label: String(opt) }
  );
  const active = normalized.find((o) => String(o.value) === String(value));

  const positionMenu = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estHeight = Math.min(280, normalized.length * 40 + 16);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const openUp = spaceBelow < estHeight && rect.top > spaceBelow;
    const style = {
      position: 'fixed',
      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 180) - 8))}px`,
      minWidth: `${rect.width}px`,
      maxWidth: `${Math.min(360, window.innerWidth - 16)}px`,
      maxHeight: `${Math.max(120, Math.min(320, openUp ? rect.top - 16 : spaceBelow))}px`,
      overflowY: 'auto',
      zIndex: 9999,
      right: 'auto',
      transformOrigin: openUp ? 'bottom left' : 'top left',
    };
    if (openUp) {
      style.bottom = `${window.innerHeight - rect.top + 6}px`;
      style.top = 'auto';
    } else {
      style.top = `${rect.bottom + 6}px`;
      style.bottom = 'auto';
    }
    setMenuStyle(style);
  }, [normalized.length]);

  useEffect(() => {
    if (!open) return undefined;
    positionMenu();
    const onDoc = (e) => {
      if (wrapRef.current?.contains(e.target)) return;
      if (menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => positionMenu();
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, positionMenu]);

  return (
    <div
      ref={wrapRef}
      className={`cx-select-wrap${fullWidth ? ' w-full' : ''} ${className}`}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`cx-select-trigger${open ? ' is-open' : ''}${fullWidth ? ' w-full' : ''}${pill ? '' : ' is-rounded'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((p) => !p)}
      >
        <span className="truncate">{active ? active.label : placeholder}</span>
        <ChevronDown size={14} className="cx-select-chevron" aria-hidden="true" />
      </button>

      {open && menuStyle && createPortal(
        <div
          ref={menuRef}
          className="cx-select-menu"
          style={menuStyle}
          role="listbox"
          aria-label={ariaLabel}
        >
          {normalized.map((opt) => {
            const selected = String(opt.value) === String(value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={selected}
                className={`cx-select-option${selected ? ' is-selected' : ''}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check size={14} className="shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}
