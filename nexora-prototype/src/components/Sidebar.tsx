import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  Check,
  CheckSquare,
  ChevronsUpDown,
  Database,
  GitBranch,
  Inbox,
  LayoutGrid,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radar,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import type { RouteId, WorkspaceSummary } from '../data/types';
import { NexoraMark } from './BrandAssets';

interface SidebarProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary;
  onSwitchWorkspace: (workspaceId: string) => void;
  onOpenCreateWorkspace: () => void;
  activeSourcesCount: number;
  totalSourcesCount: number;
  counts: {
    opportunities: number;
    activeConversations: number;
    ambiguousCatalog: number;
    activeDecisions: number;
    activeMonitors: number;
  };
}

interface NavItem {
  id: RouteId;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  badge?: number;
  alert?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  workspaces,
  activeWorkspace,
  onSwitchWorkspace,
  onOpenCreateWorkspace,
  activeSourcesCount,
  totalSourcesCount,
  counts,
}) => {
  const [wsOpen, setWsOpen] = useState(false);
  const wsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wsRef.current && !wsRef.current.contains(e.target as Node)) {
        setWsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const planLabel = (ws: WorkspaceSummary) => {
    const base = ws.planId.charAt(0).toUpperCase() + ws.planId.slice(1);
    return ws.billingKind === 'pilot' ? `${base} pilot` : base;
  };
  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: 'Daily',
      items: [
        { id: 'overview', label: 'Overview', icon: LayoutGrid },
        {
          id: 'conversations',
          label: 'Inbox',
          icon: Inbox,
          badge: counts.activeConversations,
          alert: counts.activeConversations > 0,
        },
        { id: 'ai-analyst', label: 'AI Analyst', icon: Sparkles },
      ],
    },
    {
      title: 'Monitor & Commerce',
      items: [
        { id: 'monitors', label: 'Social Listening', icon: Radar },
        { id: 'catalog', label: 'Products & Stores', icon: Package },
      ],
    },
    {
      title: 'Strategy & Action',
      items: [
        { id: 'trends', label: 'Market Insights', icon: Activity },
        { id: 'opportunities', label: 'Opportunities', icon: CheckSquare, badge: counts.opportunities },
        { id: 'decisions', label: 'Decisions', icon: GitBranch },
      ],
    },
    {
      title: 'Workspace',
      items: [
        { id: 'sources', label: 'Integrations', icon: Database },
        { id: 'settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const handleSelect = (id: RouteId) => {
    onNavigate(id);
    onCloseMobile();
  };

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-30 lg:hidden"
            style={{ backgroundColor: 'var(--overlay-panel)' }}
            onClick={onCloseMobile}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>
      <motion.aside
        animate={{ width: collapsed ? 72 : 247 }}
        transition={{ type: 'spring', stiffness: 400, damping: 38 }}
        className="nx-sidebar no-scrollbar"
        data-collapsed={collapsed ? 'true' : 'false'}
        data-mobile-open={mobileOpen ? 'true' : 'false'}
        aria-label="Primary"
      >
        {/* Unified Workspace & Brand Header (Linear × Walbox) */}
        <div
          ref={wsRef}
          className={
            collapsed
              ? 'relative flex shrink-0 flex-col items-center gap-2.5 pb-3 border-b border-line-subtle'
              : 'relative flex shrink-0 items-center justify-between gap-2 pb-3 border-b border-line-subtle'
          }
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() => handleSelect('overview')}
              title={`${activeWorkspace.name} — Nexora`}
              className="grid size-8 shrink-0 place-items-center rounded-lg border-0 bg-transparent p-0 cursor-pointer"
            >
              <NexoraMark size={26} />
            </button>
          ) : (
            <button
              type="button"
              aria-expanded={wsOpen}
              aria-label="Switch workspace"
              onClick={() => setWsOpen((v) => !v)}
              className="nx-ws-trigger min-w-0 flex-1 flex items-center gap-2.5 rounded-[10px] border-0 bg-transparent px-1.5 py-1 text-left transition-colors cursor-pointer"
            >
              <NexoraMark size={26} />
              <span className="min-w-0 flex-1">
                <span className="block text-small font-semibold text-fg truncate leading-tight">
                  {activeWorkspace.name}
                </span>
                <span className="block text-micro text-fg-3 truncate mt-0.5">
                  nexora · {planLabel(activeWorkspace)}
                </span>
              </span>
              <ChevronsUpDown size={13} strokeWidth={1.7} className="text-fg-3 shrink-0" />
            </button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onToggleCollapse}
            className={`hidden lg:grid place-items-center border-0 bg-transparent text-fg-3 hover:text-fg hover:bg-muted rounded-lg transition-colors cursor-pointer shrink-0 ${
              collapsed ? 'size-8' : 'size-7'
            }`}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen size={16} strokeWidth={1.6} />
            ) : (
              <PanelLeftClose size={16} strokeWidth={1.6} />
            )}
          </motion.button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="grid lg:hidden size-7 place-items-center border-0 bg-transparent text-fg-2 hover:text-fg hover:bg-muted rounded-lg cursor-pointer shrink-0"
            aria-label="Close navigation"
          >
            <X size={16} strokeWidth={1.6} />
          </button>

          <AnimatePresence>
            {!collapsed && wsOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="pop-panel absolute left-0 right-0 rounded-xl p-1.5"
                style={{ top: 'calc(100% + 4px)', zIndex: 65 }}
              >
                <div className="px-2 py-1 text-micro text-fg-3 font-medium">
                  Workspaces
                </div>
                {workspaces.map((ws) => {
                  const selected = ws.id === activeWorkspace.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        onSwitchWorkspace(ws.id);
                        setWsOpen(false);
                      }}
                      className={`pop-option w-full flex items-center gap-2 rounded-lg border-0 px-2 py-1.5 text-left cursor-pointer ${
                        selected ? 'bg-muted font-medium text-fg' : 'bg-transparent text-fg-2 hover:bg-muted'
                      }`}
                    >
                      <span
                        className="bg-tile text-fg grid shrink-0 place-items-center rounded-md text-micro font-semibold"
                        style={{ width: '22px', height: '22px' }}
                      >
                        {ws.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-small text-fg truncate">{ws.name}</span>
                        <span className="block text-micro text-fg-3">{planLabel(ws)}</span>
                      </span>
                      {selected && <Check size={14} className="text-fg shrink-0" />}
                    </button>
                  );
                })}
                <div className="mt-1 pt-1" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setWsOpen(false);
                      onOpenCreateWorkspace();
                    }}
                    className="pop-option w-full flex items-center gap-2 rounded-lg border-0 px-2 py-1.5 text-left text-small font-medium text-fg bg-transparent hover:bg-muted cursor-pointer"
                  >
                    <Plus size={14} className="text-fg-2 shrink-0" />
                    <span>Create workspace</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Navigation Groups (Walbox × Linear clean rhythm) */}
        <nav className={`mt-3 mb-3 flex flex-1 flex-col ${collapsed ? 'gap-2.5' : 'gap-3.5'}`}>
          {groups.map((group, groupIdx) => (
            <div key={group.title} className={`flex flex-col ${collapsed ? 'items-center gap-0.5' : 'gap-0.5'}`}>
              {collapsed ? (
                groupIdx > 0 && <span className="bg-line-subtle mx-auto mb-1.5 h-px w-6" />
              ) : (
                <p className="m-0 text-micro text-fg-3 px-2.5 pb-1 font-medium">
                  {group.title}
                </p>
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    className={`nx-nav-item ${collapsed ? 'nx-nav-item-collapsed' : ''}`}
                    data-active={active ? 'true' : 'false'}
                    onClick={() => handleSelect(item.id)}
                    title={collapsed ? item.label : undefined}
                  >
                    {active && (
                      <motion.span
                        layoutId="active-nav"
                        transition={{ type: 'spring', stiffness: 460, damping: 38 }}
                        className="absolute inset-0 -z-10 rounded-[inherit] bg-selected"
                      />
                    )}
                    <Icon size={16} strokeWidth={active ? 1.85 : 1.55} />
                    {!collapsed ? (
                      <>
                        <motion.span
                          initial={{ opacity: 0, x: -4 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.2, delay: 0.05 }}
                          className="flex-1 truncate"
                        >
                          {item.label}
                        </motion.span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className="nx-nav-badge tnum"
                            data-alert={item.alert ? 'true' : 'false'}
                          >
                            {item.badge}
                          </span>
                        )}
                      </>
                    ) : (
                      item.badge !== undefined &&
                      item.badge > 0 &&
                      (item.alert ? (
                        <span className="bg-alert ring-surface text-micro absolute top-0.5 right-0.5 min-w-4 rounded-full px-1 text-center font-medium text-on-accent ring-2 tnum">
                          {item.badge}
                        </span>
                      ) : (
                        <span className="bg-fg-3 absolute top-2 right-2 size-1.5 rounded-full" />
                      ))
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Status Card (1:1 Walbox AnimatePresence card ↔ circular progress ring) */}
        <AnimatePresence mode="wait" initial={false}>
          {collapsed ? (
            <motion.button
              key="mini"
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => handleSelect('sources')}
              title={`Data coverage: ${activeWorkspace.dataCoveragePct}% verified (${activeSourcesCount}/${totalSourcesCount} active)`}
              className="mx-auto flex flex-col items-center gap-1 border-0 bg-transparent p-0 cursor-pointer"
            >
              <span className="relative grid size-10 place-items-center">
                <svg
                  width="40"
                  height="40"
                  viewBox="0 0 40 40"
                  className="absolute inset-0 -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="20"
                    cy="20"
                    r="16"
                    fill="none"
                    stroke="var(--bg-track)"
                    strokeWidth="4"
                  />
                  <motion.circle
                    cx="20"
                    cy="20"
                    r="16"
                    fill="none"
                    stroke="var(--nx-accent-solid)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 16}
                    initial={{ strokeDashoffset: 2 * Math.PI * 16 }}
                    animate={{
                      strokeDashoffset:
                        2 * Math.PI * 16 * (1 - activeWorkspace.dataCoveragePct / 100),
                    }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>
                <span className="text-micro font-medium text-fg tnum">
                  {activeWorkspace.dataCoveragePct}
                </span>
              </span>
            </motion.button>
          ) : (
            <motion.div
              key="card"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="border-line-control flex shrink-0 flex-col gap-3 rounded-[14px] border bg-surface p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-small text-fg-2 font-medium">Data coverage</span>
                <span className="bg-muted text-micro text-fg-2 rounded-full px-2 py-0.5 font-medium tnum">
                  {activeSourcesCount}/{totalSourcesCount} active
                </span>
              </div>

              <p className="m-0 flex items-baseline gap-1.5">
                <span className="text-heading font-semibold text-fg tnum">
                  {activeWorkspace.dataCoveragePct}%
                </span>
                <span className="text-caption text-fg-2">verified</span>
              </p>

              <div className="flex gap-[3px]" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, idx) => {
                  const filled = idx < Math.round((activeWorkspace.dataCoveragePct / 100) * 5);
                  return (
                    <span
                      key={idx}
                      className={`h-1 flex-1 rounded-[2px] ${filled ? 'bg-success' : 'bg-track'}`}
                    />
                  );
                })}
              </div>

              <div className="text-caption text-fg flex items-center gap-3 font-medium tnum">
                {totalSourcesCount - activeSourcesCount > 0 && (
                  <span className="flex items-center gap-1.5">
                    <span className="bg-danger size-1.5 rounded-full shrink-0" />
                    {totalSourcesCount - activeSourcesCount} expired
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <span className="bg-success size-1.5 rounded-full shrink-0" />
                  {activeSourcesCount} healthy
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleSelect('sources')}
                className="bg-muted hover:bg-selected text-small flex w-full items-center justify-center gap-1.5 rounded-[10px] py-2 font-medium transition-colors border-0 cursor-pointer text-fg"
              >
                <span>Manage integrations</span>
                <ArrowRight size={14} strokeWidth={1.7} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.aside>
    </>
  );
};
