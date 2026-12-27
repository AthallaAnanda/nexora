import { Clock, LayoutDashboard, Menu, Sparkles, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { WorkspaceBar } from '@/components/layout/WorkspaceChrome';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { STREAM_SNAPSHOT_DATE } from '@/features/streams/streamDates';
import { formatPeriodLabel, type DataScopeMode, type GlobalScope, type PeriodOption } from '@/lib/scope';

const MODE_OPTIONS = [
  { value: 'market', label: 'Market Data' },
  { value: 'business', label: 'My Business Data' },
  { value: 'combined', label: 'Both' },
] as const;

const PERIOD_OPTIONS: PeriodOption[] = ['7d', '28d', '90d'];

interface GlobalFilterBarProps {
  pageIcon?: LucideIcon;
  pageLabel: string;
  scope: GlobalScope;
  onUpdateScope: (patch: Partial<GlobalScope>) => void;
  showScope: boolean;
  showPeriod: boolean;
  overviewActions?: ReactNode;
  onOpenMobileMenu: () => void;
  askAiOpen: boolean;
  onToggleAskAi: () => void;
}

export function GlobalFilterBar({
  pageIcon: PageIcon = LayoutDashboard,
  pageLabel,
  scope,
  onUpdateScope,
  showScope,
  showPeriod,
  overviewActions,
  onOpenMobileMenu,
  askAiOpen,
  onToggleAskAi,
}: GlobalFilterBarProps) {
  return (
    <div className="shrink-0 bg-bg-page">
      <WorkspaceBar className="flex justify-between border-b border-separator px-2 md:px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            aria-haspopup="dialog"
            className="size-11 md:hidden"
          >
            <Menu aria-hidden="true" size={16} strokeWidth={1.5} absoluteStrokeWidth />
          </Button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2">
            <PageIcon aria-hidden="true" size={15} strokeWidth={1.5} className="shrink-0 text-text-muted" />
            {showScope
              ? <h1 className="truncate text-sm font-medium">{pageLabel}</h1>
              : <span aria-current="page" className="truncate font-medium">{pageLabel}</span>}
          </nav>
        </div>
        <Button
          variant="secondary"
          onClick={onToggleAskAi}
          aria-expanded={askAiOpen}
          className="shrink-0 gap-1.5 ps-2 pe-2.5 md:min-h-7! aria-expanded:bg-bg-sunken"
        >
          <Sparkles aria-hidden="true" size={14} strokeWidth={1.75} className="text-text-secondary" />
          Ask AI
        </Button>
      </WorkspaceBar>

      {(showScope || showPeriod) && (
        <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-separator px-2 py-1.5">
          {showScope && (
            <SegmentedControl<DataScopeMode>
              ariaLabel="Data scope"
              value={scope.mode}
              options={MODE_OPTIONS}
              onChange={(mode) => onUpdateScope({ mode })}
              className="w-full border-transparent! bg-transparent! p-0! md:w-auto [&>button]:min-h-10 [&>button]:flex-1 [&>button]:border-transparent! [&>button]:shadow-none! [&>button[aria-selected=true]]:bg-bg-sunken! md:[&>button]:min-h-7 md:[&>button]:px-2.5"
            />
          )}
          {overviewActions}
          {showPeriod && (
            <>
              <label className="sr-only" htmlFor="global-period-select">Reporting period</label>
              <select
                id="global-period-select"
                aria-describedby="global-period-snapshot"
                value={scope.period}
                onChange={(event) => onUpdateScope({ period: event.target.value as PeriodOption })}
                className="min-h-10 max-w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page ps-2.5 pe-2 text-[13px] text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus md:min-h-7"
              >
                {PERIOD_OPTIONS.map((period) => <option key={period} value={period}>{formatPeriodLabel(period)}</option>)}
              </select>
              <span id="global-period-snapshot" className="flex min-w-0 items-center gap-1.5 text-xs text-text-secondary">
                <Clock aria-hidden="true" size={14} strokeWidth={1.5} className="shrink-0" />
                Through {STREAM_SNAPSHOT_DATE} (WIB)
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
