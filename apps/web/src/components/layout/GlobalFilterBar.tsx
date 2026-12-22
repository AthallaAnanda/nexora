import { Clock, Menu, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { DataScopeMode, GlobalScope, PeriodOption } from '@/lib/scope';

const MODE_OPTIONS = [
  { value: 'market', label: 'Market Data' },
  { value: 'business', label: 'My Business Data' },
  { value: 'combined', label: 'Both' },
] as const;

const PERIOD_OPTIONS: { value: PeriodOption; label: string }[] = [
  { value: '7d', label: 'Last 7 days' },
  { value: '28d', label: 'Last 28 days' },
  { value: '90d', label: 'Last 90 days' },
];

export interface GlobalFilterBarProps {
  scope: GlobalScope;
  onUpdateScope: (patch: Partial<GlobalScope>) => void;
  onOpenMobileMenu: () => void;
  askAiOpen: boolean;
  onToggleAskAi: () => void;
  runId: string;
}

export function GlobalFilterBar({
  scope,
  onUpdateScope,
  onOpenMobileMenu,
  askAiOpen,
  onToggleAskAi,
  runId,
}: GlobalFilterBarProps) {
  return (
    <header className="z-20 grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 border-b border-separator bg-bg-page px-3 py-2 md:flex md:min-h-11 md:gap-2 md:px-3.5">
      <button
        type="button"
        onClick={onOpenMobileMenu}
        aria-label="Open navigation menu"
        className="inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] border border-border-default bg-bg-page text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus md:hidden"
      >
        <Menu aria-hidden="true" className="size-4" strokeWidth={1.75} />
      </button>

      <div className="order-last col-span-3 min-w-0 md:order-none">
        <SegmentedControl<DataScopeMode>
          ariaLabel="Data scope"
          value={scope.mode}
          options={MODE_OPTIONS}
          onChange={(mode) => onUpdateScope({ mode })}
          className="w-full bg-bg-surface [&>button]:min-h-7 [&>button]:flex-1 [&>button]:px-1.5 [&>button[aria-selected=true]]:border-accent-solid [&>button[aria-selected=true]]:text-accent-text md:w-auto md:[&>button]:px-2.5"
        />
      </div>

      <label className="sr-only" htmlFor="global-period-select">Reporting period</label>
      <select
        id="global-period-select"
        value={scope.period}
        onChange={(e) => onUpdateScope({ period: e.target.value as PeriodOption })}
        className="h-11 min-w-0 max-w-full rounded-[var(--radius-control)] border border-accent-solid bg-bg-page px-2.5 text-base font-medium text-accent-text focus-visible:outline-2 focus-visible:outline-border-focus md:h-[var(--workspace-control-height)] md:shrink-0 md:text-xs"
      >
        {PERIOD_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
      </select>
      <span className="hidden items-center gap-1.5 text-xs whitespace-nowrap text-text-secondary xl:inline-flex">
        <Clock aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.5} />
        {scope.tz}
      </span>

      <div className="flex shrink-0 items-center gap-2 md:ml-auto">
        <span title="Active published analysis run" className="hidden font-mono text-[11px] whitespace-nowrap text-text-muted xl:inline">
          {runId}
        </span>
        <Button variant="primary" size="sm" onClick={onToggleAskAi} aria-expanded={askAiOpen}>
          <Sparkles aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.5} />
          <span>Ask AI</span>
        </Button>
      </div>
    </header>
  );
}
