import { ArrowUpRight, ChevronDown, PanelLeft, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { WorkspaceRail } from '@/components/layout/WorkspaceChrome';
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

const chromeControl = 'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus md:size-7';

export function GroupedSidebar({
  collapsed,
  onToggleCollapse,
  searchParams,
  brandLabel,
  workspaceLabel,
  onMobileClose,
}: GroupedSidebarProps) {
  const { pathname } = useLocation();
  const [search, setSearch] = useState('');
  const [hiddenGroups, setHiddenGroups] = useState<string[]>([]);
  const query = collapsed ? '' : search.trim().toLowerCase();
  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(({ label }) => label.toLowerCase().includes(query)),
  })).filter(({ items }) => items.length > 0);
  const currentPath = pathname.toLowerCase();
  const NavigationIcon = onMobileClose ? X : PanelLeft;

  function navigate() {
    setSearch('');
    onMobileClose?.();
  }

  return (
    <WorkspaceRail
      className={[
        'h-full overflow-hidden px-1 py-2 motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(.16,1,.3,1)]',
        onMobileClose ? 'w-full border-e-0' : collapsed ? 'w-16' : 'w-[var(--workspace-rail-width)]',
      ].join(' ')}
    >
      <div className={`flex shrink-0 items-center gap-1 px-2 ${collapsed ? 'flex-col py-1' : 'min-h-[var(--workspace-bar-height)] justify-between'}`}>
        <Link
          to={buildScopedPath(collapsed ? '/overview' : '/settings', searchParams)}
          aria-label={collapsed ? 'NEXORA overview' : `${workspaceLabel} settings`}
          title={brandLabel}
          onClick={navigate}
          className="flex min-h-8 min-w-0 items-center gap-2 rounded-[var(--radius-control)] px-1.5 text-[13px] font-medium hover:bg-bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
        >
          <span aria-hidden="true" className="size-4 shrink-0 rounded bg-accent-solid text-center text-[10px]/4 font-semibold text-text-on-accent">N</span>
          {!collapsed && <span className="truncate">{workspaceLabel}</span>}
        </Link>

        <button
          type="button"
          onClick={onMobileClose ?? onToggleCollapse}
          aria-label={onMobileClose ? 'Close navigation menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={onMobileClose ? undefined : !collapsed}
          className={chromeControl}
        >
          <NavigationIcon aria-hidden="true" size={15} strokeWidth={1.5} />
        </button>
      </div>

      {!collapsed && (
        <label className="mx-2 mt-1.5 flex min-h-10 shrink-0 items-center gap-2 rounded-[var(--radius-control)] border border-separator bg-bg-page px-2 text-text-muted focus-within:outline-2 focus-within:outline-border-focus md:min-h-7">
          <Search aria-hidden="true" size={15} className="shrink-0" />
          <input
            type="search"
            aria-label="Search workspace navigation"
            placeholder="Search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full min-w-0 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-muted"
          />
        </label>
      )}

      <nav aria-label="Workspace navigation" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-2 pb-2 pt-4">
        {query && groups.length === 0 && <p role="status" className="px-2 text-xs text-text-muted">No matching pages</p>}
        {groups.map((group) => {
          const expanded = collapsed || !!query || !hiddenGroups.includes(group.id);
          return (
          <section key={group.id} aria-label={group.label} className={collapsed ? 'border-t border-separator pt-2 first:border-t-0 first:pt-0' : undefined}>
            {!collapsed && group.id !== 'summary' && (
              <button
                type="button"
                aria-expanded={expanded}
                disabled={!!query}
                onClick={() => setHiddenGroups((hidden) => expanded ? [...hidden, group.id] : hidden.filter((id) => id !== group.id))}
                className="mb-2 flex min-h-8 w-full items-center gap-1 rounded-[var(--radius-control)] px-1.5 text-left text-xs text-text-muted hover:text-text-primary focus-visible:outline-2 focus-visible:outline-border-focus md:min-h-4"
              >
                {group.label}
                <ChevronDown aria-hidden="true" size={12} className={expanded ? undefined : '-rotate-90'} />
              </button>
            )}
            {expanded && <ul className="space-y-0.5">
              {group.items.map(({ id, label, path, icon: Icon, badgeCount }) => {
                const isActive = currentPath === path || currentPath.startsWith(path + '/');

                return (
                  <li key={id}>
                    <Link
                      to={buildScopedPath(path, searchParams)}
                      onClick={navigate}
                      aria-label={collapsed ? label : undefined}
                      title={collapsed ? label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={[
                        'flex min-h-11 items-center gap-2.5 rounded-[var(--radius-control)] text-[13px] leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-border-focus md:min-h-7',
                        collapsed ? 'justify-center' : 'ps-1.5 pe-2',
                        isActive ? 'bg-[var(--demo-nav-active)] text-text-primary' : 'text-text-secondary hover:bg-bg-sunken hover:text-text-primary',
                      ].join(' ')}
                    >
                      <Icon aria-hidden="true" size={16} strokeWidth={isActive ? 2 : 1.5} absoluteStrokeWidth className="shrink-0" />
                      {!collapsed && <span className="min-w-0 flex-1">{label}</span>}
                      {!collapsed && badgeCount && (
                        <span className="rounded-full bg-[var(--demo-nav-count)] px-1.5 py-0.5 text-[11px] font-medium leading-none text-text-secondary tabular-nums">
                          {badgeCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>}
          </section>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="shrink-0 border-t border-separator p-2">
          <Link
            to={buildScopedPath('/settings?tab=billing', searchParams)}
            onClick={navigate}
            className="block rounded-[var(--radius-control)] px-2 py-2 hover:bg-bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          >
            <span className="flex items-center justify-between gap-2 text-xs font-semibold">
              Pilot plan usage
              <ArrowUpRight aria-hidden="true" size={14} strokeWidth={1.5} absoluteStrokeWidth className="shrink-0 text-text-muted" />
            </span>
            <span className="mt-1 block text-xs text-text-secondary tabular-nums">14/50 runs, 2/3 stores</span>
          </Link>
        </div>
      )}
    </WorkspaceRail>
  );
}
