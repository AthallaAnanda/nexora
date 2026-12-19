import { ChevronLeft, ChevronRight, Layers, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { NAV_GROUPS } from '@/lib/navigation';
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
    <aside
      aria-label="Workspace navigation"
      className={[
        'flex h-full shrink-0 flex-col border-r border-separator bg-bg-surface transition-[width] duration-150',
        collapsed ? 'w-[60px]' : 'w-[240px]',
      ].join(' ')}
    >
      {/* Top workspace header */}
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-separator px-3">
        <Link
          to={buildScopedPath('/overview', searchParams)}
          onClick={onMobileClose}
          className="flex min-w-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus rounded-[var(--radius-control)]"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-accent-solid text-text-on-accent">
            <Layers className="size-4" strokeWidth={1.75} />
          </span>
          {!collapsed ? (
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold leading-[1.2] text-text-primary">
                NEXORA
              </span>
              <span className="block truncate text-[11px] leading-[1.2] text-text-muted">
                {brandLabel}
              </span>
            </span>
          ) : null}
        </Link>

        {onMobileClose ? (
          <button
            type="button"
            onClick={onMobileClose}
            aria-label="Close navigation menu"
            className="inline-flex size-7 items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken hover:text-text-primary cursor-pointer"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden md:inline-flex size-7 items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken hover:text-text-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          >
            {collapsed ? (
              <ChevronRight className="size-4" strokeWidth={1.5} />
            ) : (
              <ChevronLeft className="size-4" strokeWidth={1.5} />
            )}
          </button>
        )}
      </div>

      {/* Scrollable 6-group, 15-item menu */}
      <nav className="flex-1 overflow-y-auto overscroll-contain px-2 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.id}>
            {!collapsed ? (
              <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                {group.label}
              </p>
            ) : (
              <div className="mx-2 mb-1 border-t border-separator first:hidden" aria-hidden="true" />
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  location.pathname === item.path ||
                  (item.path === '/products' && location.pathname.startsWith('/products/')) ||
                  (item.path === '/monitoring' && location.pathname.startsWith('/monitoring/'));

                return (
                  <li key={item.id}>
                    <Link
                      to={buildScopedPath(item.path, searchParams)}
                      onClick={onMobileClose}
                      title={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={[
                        'group flex items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-[13px] leading-[1.35] transition-colors',
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
                        collapsed ? 'justify-center' : 'justify-between',
                        isActive
                          ? 'bg-accent-subtle text-text-primary font-semibold'
                          : 'text-text-secondary font-medium hover:bg-bg-sunken hover:text-text-primary',
                      ].join(' ')}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className="size-4 shrink-0" strokeWidth={1.5} />
                        {!collapsed ? <span className="truncate">{item.label}</span> : null}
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
          </div>
        ))}
      </nav>

      {/* Braintrust-style compact quota footer */}
      {!collapsed ? (
        <div className="shrink-0 border-t border-separator p-3">
          <div className="rounded-[var(--radius-card)] border border-separator bg-bg-page p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-text-primary">{workspaceLabel}</span>
              <span className="text-[11px] font-medium text-text-muted">Pilot</span>
            </div>
            <div className="mt-2 space-y-2">
              <div>
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>Analysis runs</span>
                  <span className="tabular-nums text-text-primary">14 / 50</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-sunken">
                  <div className="h-full w-[28%] rounded-full bg-accent-solid" />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>Connected stores</span>
                  <span className="tabular-nums text-text-primary">2 / 3</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-sunken">
                  <div className="h-full w-[67%] rounded-full bg-accent-solid" />
                </div>
              </div>
            </div>
            <Link
              to={buildScopedPath('/settings?tab=billing', searchParams)}
              onClick={onMobileClose}
              className="nexora-link mt-2.5 inline-block text-[11px] font-medium"
            >
              Manage billing &amp; quotas
            </Link>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
