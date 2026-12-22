import { ArrowUpRight, ChevronRight, PanelLeft, Settings, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { WorkspaceRail } from '@/components/layout/WorkspaceChrome';
import { ALL_NAV_ITEMS } from '@/lib/navigation';
import { buildScopedPath } from '@/lib/scope';

export interface GroupedSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  searchParams: URLSearchParams;
  brandLabel: string;
  workspaceLabel: string;
  onMobileClose?: () => void;
}

export function GroupedSidebar({
  collapsed,
  onToggleCollapse,
  searchParams,
  brandLabel,
  workspaceLabel,
  onMobileClose,
}: GroupedSidebarProps) {
  const location = useLocation();

  return (
    <WorkspaceRail
      aria-label="Workspace navigation"
      className={[
        'flex h-full shrink-0 flex-col bg-bg-workspace transition-[width] duration-150',
        collapsed ? 'w-14' : 'w-[var(--workspace-rail-width)]',
      ].join(' ')}
    >
      {/* Top workspace header */}
      <div className={`flex shrink-0 items-center px-3 ${collapsed ? 'flex-col gap-2 py-3' : 'min-h-[var(--workspace-bar-height)] justify-between'}`}>
        <Link
          to={buildScopedPath('/overview', searchParams)}
          aria-label="NEXORA overview"
          onClick={onMobileClose}
          className="flex min-w-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus rounded-[var(--radius-control)]"
        >
          <span className="truncate text-sm font-medium text-text-primary">{collapsed ? 'N' : 'NEXORA'}</span>
        </Link>

        {onMobileClose ? (
          <button
            type="button"
            onClick={onMobileClose}
            aria-label="Close navigation menu"
            className="inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken hover:text-text-primary cursor-pointer"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden md:inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken hover:text-text-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          >
            <PanelLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="mx-2.5 shrink-0 pb-1">
          <p className="px-2 pt-1 text-xs text-text-muted">Workspace</p>
          <Link to={buildScopedPath('/settings', searchParams)} onClick={onMobileClose}
            className="flex h-8 items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 text-sm font-medium hover:bg-bg-sunken"
            title={brandLabel}>
            <span className="truncate">{workspaceLabel}</span>
            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" strokeWidth={1.5} />
          </Link>
        </div>
      )}

      {/* Workspace pages */}
      <nav className="flex-1 overflow-y-auto overscroll-contain px-2 py-1.5">
        <ul className="space-y-0.5">
          {ALL_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  location.pathname === item.path ||
                  (item.path === '/products' && location.pathname.startsWith('/products/')) ||
                  (item.path === '/monitoring' && location.pathname.startsWith('/monitoring/'));

                return (
                  <li key={item.id}>
                    <Link
                      aria-label={collapsed ? item.label : undefined}
                      to={buildScopedPath(item.path, searchParams)}
                      onClick={onMobileClose}
                      title={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={[
                        'group flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] px-2 py-1 text-sm leading-tight md:min-h-8 transition-colors',
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
                        collapsed ? 'justify-center' : 'justify-between',
                        isActive
                          ? 'bg-bg-nav-active text-text-primary font-medium'
                          : 'text-text-secondary font-medium hover:bg-bg-navigation hover:text-text-primary',
                      ].join(' ')}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon className="size-4 shrink-0" strokeWidth={1.5} />
                        {!collapsed ? <span className="break-words">{item.label}</span> : null}
                      </span>
                      {!collapsed && item.badgeCount ? (
                        <span className="tabular-nums rounded-full border border-separator bg-bg-page px-1.5 py-0.5 text-[11px] font-medium leading-none text-text-secondary">
                          {item.badgeCount}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
          })}
        </ul>
      </nav>


      {!collapsed ? (
        <div className="shrink-0 px-2 pt-2 pb-2">
          <div className="rounded-[var(--radius-card)] border border-separator bg-bg-sunken">
            <div className="flex items-center justify-between gap-2 px-2.5 pt-2.5">
              <span className="text-xs font-medium text-text-primary">Pilot plan usage</span>
              <ArrowUpRight aria-hidden="true" className="size-3 text-text-muted" />
            </div>
            <div className="space-y-2 p-2.5">
              <div>
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>Analysis runs</span>
                  <span className="tabular-nums text-text-primary">14 / 50</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-sunken">
                  <div className="h-full w-[28%] rounded-full bg-border-default" />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>Connected stores</span>
                  <span className="tabular-nums text-text-primary">2 / 3</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-sunken">
                  <div className="h-full w-[67%] rounded-full bg-border-default" />
                </div>
              </div>
            </div>
            <Link
              to={buildScopedPath('/settings?tab=billing', searchParams)}
              onClick={onMobileClose}
              className="block border-t border-separator bg-bg-navigation px-2.5 py-1.5 text-center text-xs font-medium text-accent-text hover:underline"
            >
              Manage billing &amp; quotas
            </Link>
          </div>
          <Link to={buildScopedPath('/settings', searchParams)} onClick={onMobileClose}
            className="mt-1.5 flex items-center justify-end gap-1.5 rounded-[var(--radius-control)] px-2 py-1 text-xs text-text-secondary hover:bg-bg-sunken hover:text-text-primary">
            <Settings aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
            Workspace settings
          </Link>
        </div>
      ) : null}
    </WorkspaceRail>
  );
}
