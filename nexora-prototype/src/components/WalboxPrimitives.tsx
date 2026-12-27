import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  ListFilter,
  Search,
  X,
} from 'lucide-react';

export type WalboxBadgeTone = 'neutral' | 'outline' | 'danger' | 'inverse' | 'success';

export const WalboxBadge: React.FC<{
  children: React.ReactNode;
  tone?: WalboxBadgeTone;
  className?: string;
}> = ({ children, tone = 'neutral', className = '' }) => {
  const toneClasses: Record<WalboxBadgeTone, string> = {
    neutral: 'bg-muted text-fg',
    outline: 'border border-line-control text-fg-2 rounded-md',
    danger: 'bg-danger text-on-accent',
    inverse: 'bg-inverse text-fg-inverse',
    success: 'bg-muted text-fg-success',
  };

  return (
    <span
      className={`text-micro inline-flex shrink-0 items-center rounded-full px-[7px] py-0.5 font-medium whitespace-nowrap ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

export const WalboxStatusPill: React.FC<{
  label: string;
  dotColor: string;
}> = ({ label, dotColor }) => (
  <WalboxBadge tone="neutral">
    <span
      className="mr-1.5 size-1.5 rounded-full shrink-0"
      style={{ backgroundColor: dotColor }}
    />
    {label}
  </WalboxBadge>
);

export const WalboxSectionHeader: React.FC<{
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  title: string;
  meta?: string;
  metaMuted?: boolean;
  right?: React.ReactNode;
}> = ({ icon: Icon, title, meta, metaMuted = false, right }) => (
  <header className="flex items-center gap-2.5">
    <span className="bg-tile text-fg-2 grid size-8 shrink-0 place-items-center rounded-full">
      <Icon size={16} strokeWidth={1.7} />
    </span>
    <h2 className="text-body min-w-0 flex-1 truncate font-medium m-0 text-fg">
      {title}
    </h2>
    {right}
    {meta && (
      <span
        className={`bg-muted text-caption inline-flex h-5 shrink-0 items-center rounded-full px-2 font-medium whitespace-nowrap tnum ${
          metaMuted ? 'text-fg-2' : 'text-fg'
        }`}
      >
        {meta}
      </span>
    )}
  </header>
);

export type WalboxKpiTone = 'neutral' | 'danger' | 'blue' | 'success';

export interface WalboxKpiItem {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  badge?: { label: string; tone?: WalboxBadgeTone };
  valueClassName?: string;
  tone?: WalboxKpiTone;
  sparkline?: number[];
}

const DEFAULT_SPARKLINES: number[][] = [
  [2, 4, 4, 9, 4, 2, 2],
  [2, 8, 2, 8, 2, 8, 8],
  [9, 4, 2, 2, 4, 2, 4],
  [3, 4, 5, 6, 7, 8, 9],
];

const KPI_TONE_COLOR: Record<WalboxKpiTone, string> = {
  neutral: '#5c6370',
  danger: 'var(--status-danger)',
  blue: 'var(--project-blue)',
  success: 'var(--status-success)',
};

function buildSmoothSparkline(points: number[], w = 88, h = 34, padX = 4, padY = 5) {
  const safe = points.length >= 2 ? points : [2, 2, 2, 2, 2, 2, 2];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min;
  const coords = safe.map((v, i) => {
    const x = padX + (i / (safe.length - 1)) * (w - padX * 2);
    const y =
      span === 0
        ? h - padY - 3
        : h - padY - ((v - min) / span) * (h - padY * 2);
    return { x, y, v };
  });

  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  const last = coords[coords.length - 1];
  const area = `${d} L ${last.x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`;
  let highlightIdx = coords.length - 1;
  if (span > 0) {
    let maxV = -Infinity;
    coords.forEach((c, idx) => {
      if (c.v > maxV) {
        maxV = c.v;
        highlightIdx = idx;
      }
    });
  }
  return { line: d, area, coords, highlightIdx };
}

export const WalboxKpiGrid: React.FC<{ items: WalboxKpiItem[] }> = ({ items }) => (
  <div className="nx-kpi-grid-4">
    {items.map((item, idx) => {
      const Icon = item.icon;
      const inferredTone: WalboxKpiTone =
        item.tone ??
        (item.badge?.tone === 'danger' || item.valueClassName?.includes('danger')
          ? 'danger'
          : item.badge?.tone === 'success' || item.valueClassName?.includes('success')
            ? 'success'
            : idx === 2
              ? 'blue'
              : idx === 3
                ? 'success'
                : 'neutral');

      const stroke = KPI_TONE_COLOR[inferredTone];
      const series = item.sparkline ?? DEFAULT_SPARKLINES[idx % DEFAULT_SPARKLINES.length];
      const spark = buildSmoothSparkline(series);
      const gradId = `nx-kpi-grad-${idx}-${item.label.replace(/[^a-z0-9]/gi, '').toLowerCase()}`;

      const footerText = item.badge ? item.badge.label : item.sublabel;
      const footerToneClass =
        item.badge?.tone === 'danger' || inferredTone === 'danger'
          ? 'text-fg-danger'
          : item.badge?.tone === 'success' || inferredTone === 'success'
            ? 'text-fg-success'
            : 'text-fg-2';

      return (
        <section
          key={item.label}
          className="card flex flex-col justify-between gap-2.5 min-w-0"
          style={{ padding: '18px 20px', minHeight: '112px' }}
        >
          {/* Top Row: Label (left) + Subtle Outline Icon (right) */}
          <header className="flex items-center justify-between gap-2 min-w-0">
            <span className="text-small font-medium text-fg-2 truncate">{item.label}</span>
            <span className="text-fg-3 shrink-0" aria-hidden="true">
              <Icon size={16} strokeWidth={1.55} />
            </span>
          </header>

          {/* Bottom Row: Big KPI + Subtitle (left) | Smooth Sparkline (right) */}
          <div className="flex items-end justify-between gap-3 min-w-0">
            <div className="min-w-0 flex flex-col gap-1">
              <div
                className="font-medium tracking-tight text-fg tnum truncate"
                style={{ fontSize: '30px', lineHeight: '34px', letterSpacing: '-0.03em' }}
              >
                {item.value}
              </div>
              {footerText && (
                <div className={`text-caption truncate tnum ${footerToneClass}`}>
                  {footerText}
                </div>
              )}
            </div>

            <svg
              width="88"
              height="34"
              viewBox="0 0 88 34"
              className="shrink-0 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={stroke} stopOpacity="0.16" />
                  <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path d={spark.area} fill={`url(#${gradId})`} />
              <path
                d={spark.line}
                fill="none"
                stroke={stroke}
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {spark.coords.map((pt, cIdx) => (
                <circle
                  key={cIdx}
                  cx={pt.x}
                  cy={pt.y}
                  r={cIdx === spark.highlightIdx ? 2.6 : 1.7}
                  fill={stroke}
                />
              ))}
            </svg>
          </div>
        </section>
      );
    })}
  </div>
);

export interface WalboxTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function WalboxTabBar<T extends string>({
  items,
  value,
  onChange,
  pills = false,
  ariaLabel = 'Views',
}: {
  items: WalboxTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  pills?: boolean;
  ariaLabel?: string;
}) {
  const layoutId = `wb-tab-${useId()}`;
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`row max-w-full overflow-x-auto no-scrollbar ${
        pills ? 'bg-selected rounded-full p-[3px] gap-0.5' : 'gap-4 border-b border-line'
      }`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-tab={item.id}
            aria-selected={active}
            aria-pressed={active}
            onClick={() => onChange(item.id)}
            className={`text-small relative isolate flex items-center gap-1.5 whitespace-nowrap font-medium transition-colors border-0 cursor-pointer ${
              pills
                ? `rounded-full px-3 py-1.5 bg-transparent ${
                    active ? 'text-fg' : 'text-fg-2 hover:text-fg'
                  }`
                : `bg-transparent py-3 ${active ? 'text-fg' : 'text-fg-2 hover:text-fg'}`
            }`}
          >
            {pills && active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 38 }}
                className="absolute inset-0 -z-10 rounded-full bg-surface shadow-xs"
              />
            )}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <WalboxBadge tone={active ? 'inverse' : 'neutral'} className="tnum">
                {item.count}
              </WalboxBadge>
            )}
            {!pills && active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 38 }}
                className="absolute inset-x-0 bottom-0"
                style={{ height: '2px', backgroundColor: 'var(--nx-accent-solid)' }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface WalboxViewOption<T extends string> {
  id: T;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}

/**
 * 1:1 Walbox segmented pill toggle (e.g. [ Board | List ]) placed in the header action bar.
 */
export function WalboxViewToggle<T extends string>({
  items,
  value,
  onChange,
  ariaLabel = 'Display view',
}: {
  items: WalboxViewOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}) {
  const uid = useId();
  const layoutId = `wb-view-toggle-${uid}`;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex shrink-0 items-center"
      style={{
        height: '36px',
        padding: '3px',
        borderRadius: '9999px',
        backgroundColor: 'var(--bg-muted)',
        gap: '2px',
      }}
    >
      {items.map((item) => {
        const active = item.id === value;
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className="relative inline-flex items-center justify-center gap-1.5 border-0 bg-transparent cursor-pointer whitespace-nowrap transition-colors"
            style={{
              height: '30px',
              padding: '0 13px',
              borderRadius: '9999px',
              fontSize: '13px',
              fontWeight: 500,
              color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                className="pointer-events-none absolute inset-0"
                style={{
                  borderRadius: '9999px',
                  backgroundColor: 'var(--bg-surface)',
                  boxShadow:
                    '0 1px 2px rgba(0, 0, 0, 0.06), 0 0 0 1px rgba(0, 0, 0, 0.04)',
                }}
              />
            )}
            <span className="relative z-1 inline-flex items-center gap-1.5">
              <Icon size={14} strokeWidth={1.8} />
              <span>{item.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * 1:1 Walbox header Filter button (e.g. [ ≡ Filter (2) ]) placed beside the ViewToggle & CTA.
 */
export const WalboxFilterButton: React.FC<{
  activeCount: number;
  open: boolean;
  onClick: () => void;
}> = ({ activeCount, open, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-expanded={open}
    className="btn inline-flex shrink-0 items-center gap-1.5"
    style={{
      height: '36px',
      padding: '0 14px',
      borderRadius: '9999px',
      fontSize: '13px',
      fontWeight: 500,
      backgroundColor: open && activeCount > 0 ? 'var(--bg-subtle)' : 'var(--bg-surface)',
      borderColor: activeCount > 0 ? 'var(--border-strong)' : 'var(--border-control)',
    }}
  >
    <ListFilter size={14} strokeWidth={1.8} />
    <span>Filter</span>
    {activeCount > 0 && (
      <span
        className="inline-flex items-center justify-center rounded-full bg-inverse text-fg-inverse text-micro font-medium tnum"
        style={{ minWidth: '18px', height: '18px', padding: '0 5px' }}
      >
        {activeCount}
      </span>
    )}
  </button>
);

/**
 * 1:1 Walbox inline filter pill: [ Category  All ⌄ ] with floating portal menu.
 */
export function WalboxFilterPill<T extends string>({
  label,
  value,
  options,
  onChange,
  defaultValue,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; dotColor?: string }[];
  onChange: (next: T) => void;
  defaultValue?: T;
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    minWidth: number;
  } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? options[0];
  const isFiltered = defaultValue !== undefined ? value !== defaultValue : value !== options[0]?.value;

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = Math.max(rect.width, 168);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      setMenuPos({ top: rect.bottom + 6, left, minWidth: width });
    };
    updatePos();

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScroll = () => updatePos();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selected?.label ?? ''}`}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
        style={{
          height: '32px',
          padding: '0 12px',
          borderRadius: '9999px',
          fontSize: '13px',
          backgroundColor: 'var(--bg-surface)',
          border: `1px solid ${isFiltered ? 'var(--border-strong)' : 'var(--border-control)'}`,
        }}
      >
        <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>{label}</span>
        {selected?.dotColor && (
          <span
            className="size-1.5 rounded-full shrink-0"
            style={{ backgroundColor: selected.dotColor }}
          />
        )}
        <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
          {selected?.label}
        </span>
        <ChevronsUpDown
          size={13}
          strokeWidth={1.8}
          style={{ color: 'var(--text-tertiary)', marginLeft: '2px' }}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && menuPos && (
              <motion.div
                ref={menuRef}
                role="listbox"
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className="bg-surface border border-line-subtle p-1"
                style={{
                  position: 'fixed',
                  top: menuPos.top,
                  left: menuPos.left,
                  minWidth: menuPos.minWidth,
                  maxHeight: '260px',
                  overflowY: 'auto',
                  zIndex: 200,
                  borderRadius: '12px',
                  boxShadow: 'var(--walbox-shadow-menu)',
                }}
              >
                {options.map((opt) => {
                  const isSel = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-small border-0 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-selected text-fg font-medium'
                          : 'bg-transparent text-fg hover:bg-subtle'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        {opt.dotColor && (
                          <span
                            className="size-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: opt.dotColor }}
                          />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {isSel && <Check size={13} className="shrink-0 text-fg-2" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

export function WalboxSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  dotColor,
  variant = 'pill',
}: {
  value: T;
  options: { value: T; label: string; dotColor?: string }[];
  onChange: (next: T) => void;
  ariaLabel: string;
  dotColor?: string;
  variant?: 'pill' | 'field';
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    minWidth: number;
    openUp: boolean;
  } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const computePos = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estHeight = Math.min(280, options.length * 36 + 16);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const openUp = spaceBelow < estHeight && rect.top > estHeight;
    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      minWidth: variant === 'field' ? rect.width : Math.max(176, rect.width),
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    computePos();
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReflow = () => setOpen(false);
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('resize', onReflow);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('resize', onReflow);
    };
  }, [open, options.length, variant]);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div
      ref={rootRef}
      className={variant === 'field' ? 'relative block w-full' : 'relative inline-block'}
    >
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (!open) computePos();
          setOpen((v) => !v);
        }}
        className={
          variant === 'field'
            ? 'w-full flex items-center justify-between gap-2 rounded-[10px] border bg-surface px-3 text-left text-small text-fg transition-colors cursor-pointer'
            : 'btn h-8 px-3 py-1 text-caption cursor-pointer'
        }
        style={
          variant === 'field'
            ? {
                height: '38px',
                borderColor: open ? 'var(--border-strong)' : 'var(--border-control)',
                boxShadow: 'none',
              }
            : undefined
        }
      >
        <span className="inline-flex items-center gap-2 min-w-0 flex-1">
          {(dotColor ?? current?.dotColor) && (
            <span
              className="size-1.5 rounded-full shrink-0"
              style={{ backgroundColor: dotColor ?? current?.dotColor }}
            />
          )}
          <span className="truncate">{current?.label ?? value}</span>
        </span>
        <ChevronDown
          size={14}
          strokeWidth={1.8}
          className="text-fg-2 shrink-0 transition-transform"
          style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && menuPos && (
              <motion.div
                ref={menuRef}
                role="listbox"
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, y: menuPos.openUp ? 4 : -4, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: menuPos.openUp ? 4 : -4, scale: 0.985 }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                className="pop-panel rounded-xl p-1.5 overflow-y-auto"
                style={{
                  position: 'fixed',
                  top: menuPos.openUp ? undefined : `${menuPos.top}px`,
                  bottom: menuPos.openUp ? `${window.innerHeight - menuPos.top}px` : undefined,
                  left: `${menuPos.left}px`,
                  minWidth: `${menuPos.minWidth}px`,
                  maxWidth: 'min(420px, calc(100vw - 32px))',
                  maxHeight: '260px',
                  zIndex: 200,
                }}
              >
                {options.map((opt) => {
                  const active = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={active}
                      aria-pressed={active}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`pop-option w-full flex items-center gap-2 rounded-lg border-0 px-2.5 text-left text-small text-fg cursor-pointer ${
                        active ? 'bg-muted font-medium' : 'bg-transparent hover:bg-muted'
                      }`}
                    >
                      {opt.dotColor && (
                        <span
                          className="size-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: opt.dotColor }}
                        />
                      )}
                      <span className="flex-1 truncate">{opt.label}</span>
                      {active && <Check size={13} className="text-fg shrink-0" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

export function usePagination<T>(items: T[], defaultPageSize = 8) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(defaultPageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const setPageSize = (next: number) => {
    setPageSizeState(next);
    setPage(1);
  };

  const pageItems = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return items.slice(startIdx, startIdx + pageSize);
  }, [items, safePage, pageSize]);

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    pageItems,
  };
}

export const WalboxPagination: React.FC<{
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (next: number) => void;
  onPageSizeChange?: (next: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
  compact?: boolean;
  bordered?: boolean;
}> = ({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 8, 10, 25],
  itemLabel = 'items',
  compact = false,
  bordered = true,
}) => {
  const [sizeOpen, setSizeOpen] = useState(false);
  const [popPos, setPopPos] = useState<{ left: number; bottom: number } | null>(null);
  const sizeBtnRef = useRef<HTMLButtonElement>(null);
  const sizePopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sizeOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        sizeBtnRef.current?.contains(e.target as Node) ||
        sizePopRef.current?.contains(e.target as Node)
      ) {
        return;
      }
      setSizeOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSizeOpen(false);
    };
    const onClose = () => setSizeOpen(false);
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('resize', onClose);
    };
  }, [sizeOpen]);

  const toggleSizeMenu = () => {
    if (sizeOpen) {
      setSizeOpen(false);
      return;
    }
    const rect = sizeBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setPopPos({
        left: rect.left,
        bottom: window.innerHeight - rect.top + 6,
      });
    }
    setSizeOpen(true);
  };

  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    for (let i = 1; i <= totalPages; i += 1) {
      pages.push(i);
    }
    return pages;
  }, [totalPages]);

  const normalizedOptions = useMemo(() => {
    const set = new Set(pageSizeOptions);
    set.add(pageSize);
    return Array.from(set).sort((a, b) => a - b);
  }, [pageSizeOptions, pageSize]);

  return (
    <div
      className={`nx-pagination ${compact ? 'px-4 py-2' : 'px-5 py-3'} text-caption text-fg-3 tnum`}
      style={bordered ? { borderTop: '1px solid var(--border-default)' } : undefined}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          {totalItems === 0
            ? `0 ${itemLabel}`
            : compact
              ? `${start}–${end} of ${totalItems}`
              : `Showing ${start}–${end} of ${totalItems} ${itemLabel}`}
        </span>

        {onPageSizeChange && !compact && (
          <div className="inline-flex items-center gap-1.5">
            <span className="text-fg-3">Rows</span>
            <button
              ref={sizeBtnRef}
              type="button"
              onClick={toggleSizeMenu}
              aria-label="Rows per page"
              aria-expanded={sizeOpen}
              className="nx-page-size-btn tnum"
            >
              <span>{pageSize}</span>
              <ChevronDown size={12} strokeWidth={1.8} className="text-fg-2" />
            </button>

            {sizeOpen && popPos && (
              <div
                ref={sizePopRef}
                role="listbox"
                aria-label="Select rows per page"
                className="pop-panel rounded-xl p-1"
                style={{
                  position: 'fixed',
                  left: `${popPos.left}px`,
                  bottom: `${popPos.bottom}px`,
                  minWidth: '108px',
                  zIndex: 95,
                }}
              >
                {normalizedOptions.map((opt) => {
                  const active = opt === pageSize;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onPageSizeChange(opt);
                        setSizeOpen(false);
                      }}
                      className="pop-option w-full flex items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-2.5 text-left text-caption text-fg hover:bg-muted cursor-pointer tnum"
                    >
                      <span>{opt} / page</span>
                      {active && <Check size={12} className="text-fg shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          className="nx-page-btn"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft size={14} />
        </button>

        {compact ? (
          <span className="px-2 text-caption text-fg-2 font-medium">
            {page} / {totalPages}
          </span>
        ) : (
          pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              className="nx-page-btn"
              data-active={num === page ? 'true' : undefined}
              aria-label={`Page ${num}`}
              aria-current={num === page ? 'page' : undefined}
              onClick={() => onPageChange(num)}
            >
              {num}
            </button>
          ))
        )}

        <button
          type="button"
          className="nx-page-btn"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
};

export type SortDir = 'asc' | 'desc';

export interface ColumnConfig<T> {
  sortBy?: (row: T) => string | number;
  filterBy?: (row: T) => string;
  filterMode?: 'select' | 'text';
}

export function useTableSortFilter<T, K extends string>(
  items: T[],
  columns: Record<K, ColumnConfig<T>>
) {
  const [sortKey, setSortKey] = useState<K | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [filters, setFilters] = useState<Partial<Record<K, string>>>({});

  const toggleSort = (key: K) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortKey(null);
      setSortDir('asc');
    }
  };

  const setFilter = (key: K, value: string) => {
    setFilters((prev) => {
      const next = { ...prev };
      if (!value.trim()) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
  };

  const clearAllFilters = () => setFilters({});

  const activeFilterCount = Object.keys(filters).length;

  const getOptions = (key: K): string[] => {
    const cfg = columns[key];
    if (!cfg?.filterBy) return [];
    const set = new Set<string>();
    items.forEach((row) => {
      const val = cfg.filterBy!(row);
      if (val) set.add(val);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  };

  const processed = useMemo(() => {
    let result = items;
    const filterEntries = Object.entries(filters) as [K, string][];
    if (filterEntries.length > 0) {
      result = result.filter((row) =>
        filterEntries.every(([key, val]) => {
          const cfg = columns[key];
          if (!cfg?.filterBy || !val) return true;
          const cell = cfg.filterBy(row);
          if (cfg.filterMode === 'select') {
            return cell === val;
          }
          return cell.toLowerCase().includes(val.toLowerCase());
        })
      );
    }
    if (sortKey && columns[sortKey]?.sortBy) {
      const getter = columns[sortKey].sortBy!;
      result = [...result].sort((a, b) => {
        const av = getter(a);
        const bv = getter(b);
        let cmp = 0;
        if (typeof av === 'number' && typeof bv === 'number') {
          cmp = av - bv;
        } else {
          cmp = String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' });
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return result;
  }, [items, filters, sortKey, sortDir, columns]);

  return {
    rows: processed,
    sortKey,
    sortDir,
    toggleSort,
    filters,
    setFilter,
    clearAllFilters,
    activeFilterCount,
    getOptions,
  };
}

export const WalboxTh: React.FC<{
  label: string;
  align?: 'start' | 'end';
  sortable?: boolean;
  sortDir?: SortDir | null;
  onSort?: () => void;
  filterMode?: 'select' | 'text';
  filterValue?: string;
  filterOptions?: string[];
  onFilterChange?: (next: string) => void;
}> = ({
  label,
  align = 'start',
  sortable = false,
  sortDir = null,
  onSort,
  filterMode,
  filterValue = '',
  filterOptions = [],
  onFilterChange,
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (btnRef.current?.contains(e.target as Node) || popRef.current?.contains(e.target as Node)) {
        return;
      }
      setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClose = () => setOpen(false);
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('resize', onClose);
    };
  }, [open]);

  const toggleFilter = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const popWidth = 216;
      const left = Math.min(Math.max(12, rect.left), window.innerWidth - popWidth - 12);
      setPos({ left, top: rect.bottom + 6 });
    }
    setOpen(true);
  };

  const isFiltered = Boolean(filterValue.trim());

  return (
    <th style={align === 'end' ? { textAlign: 'end' } : undefined}>
      <div
        className={`nx-th-inner ${align === 'end' ? 'justify-end' : 'justify-start'}`}
      >
        {sortable && onSort ? (
          <button
            type="button"
            className="nx-th-sort-btn"
            data-sorted={sortDir ? 'true' : undefined}
            onClick={onSort}
            title={`Sort by ${label}`}
          >
            <span>{label}</span>
            {sortDir === 'asc' ? (
              <ArrowUp size={12} strokeWidth={2} className="shrink-0 text-fg" />
            ) : sortDir === 'desc' ? (
              <ArrowDown size={12} strokeWidth={2} className="shrink-0 text-fg" />
            ) : (
              <ArrowUpDown size={12} strokeWidth={1.7} className="shrink-0 nx-th-sort-idle" />
            )}
          </button>
        ) : (
          <span>{label}</span>
        )}

        {filterMode && onFilterChange && (
          <>
            <button
              ref={btnRef}
              type="button"
              className="nx-th-filter-btn"
              data-active={isFiltered ? 'true' : undefined}
              aria-label={`Filter ${label}`}
              aria-expanded={open}
              onClick={toggleFilter}
              title={isFiltered ? `Filtered: ${filterValue}` : `Filter ${label}`}
            >
              <ListFilter size={12} strokeWidth={1.8} />
            </button>

            {open && pos && (
              <div
                ref={popRef}
                className="pop-panel rounded-xl p-2"
                style={{
                  position: 'fixed',
                  left: `${pos.left}px`,
                  top: `${pos.top}px`,
                  width: '216px',
                  zIndex: 95,
                  textAlign: 'start',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
                  <span className="text-micro font-medium text-fg-3">Filter {label}</span>
                  {isFiltered && (
                    <button
                      type="button"
                      onClick={() => {
                        onFilterChange('');
                        setOpen(false);
                      }}
                      className="border-0 bg-transparent text-micro font-medium text-fg-2 hover:text-fg cursor-pointer"
                      style={{ padding: 0 }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                {filterMode === 'text' ? (
                  <label className="nx-inline-search w-full" style={{ height: '32px' }}>
                    <Search size={12} className="shrink-0 text-fg-3" />
                    <input
                      type="text"
                      autoFocus
                      value={filterValue}
                      onChange={(e) => onFilterChange(e.target.value)}
                      placeholder={`Search ${label.toLowerCase()}...`}
                      aria-label={`Filter ${label}`}
                    />
                    {isFiltered && (
                      <button
                        type="button"
                        onClick={() => onFilterChange('')}
                        className="border-0 bg-transparent text-fg-3 hover:text-fg cursor-pointer"
                        style={{ padding: 0 }}
                        aria-label="Clear search"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </label>
                ) : (
                  <div className="flex flex-col gap-0.5" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                    <button
                      type="button"
                      onClick={() => {
                        onFilterChange('');
                        setOpen(false);
                      }}
                      className="pop-option w-full flex items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-2 text-left text-caption text-fg hover:bg-muted cursor-pointer"
                    >
                      <span>All</span>
                      {!isFiltered && <Check size={12} className="text-fg shrink-0" />}
                    </button>
                    {filterOptions.map((opt) => {
                      const active = filterValue === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            onFilterChange(active ? '' : opt);
                            setOpen(false);
                          }}
                          className="pop-option w-full flex items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-2 text-left text-caption text-fg hover:bg-muted cursor-pointer"
                        >
                          <span className="truncate">{opt}</span>
                          {active && <Check size={12} className="text-fg shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </th>
  );
};
