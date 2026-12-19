import { Clock, Menu, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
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
    <header className="sticky top-0 z-20 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-separator bg-bg-page px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-2.5 overflow-x-auto">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex md:hidden size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border-default bg-bg-page text-text-primary cursor-pointer"
        >
          <Menu className="size-4" strokeWidth={1.5} />
        </button>

        <SegmentedControl<DataScopeMode>
          ariaLabel="Data scope"
          value={scope.mode}
          options={MODE_OPTIONS}
          onChange={(mode) => onUpdateScope({ mode })}
          className="shrink-0"
        />

        <label className="sr-only" htmlFor="global-period-select">
          Reporting period
        </label>
        <select
          id="global-period-select"
          value={scope.period}
          onChange={(e) => onUpdateScope({ period: e.target.value as PeriodOption })}
          className="h-8 shrink-0 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] font-medium text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus cursor-pointer"
        >
          {PERIOD_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <span className="hidden lg:inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-separator bg-bg-surface px-2 py-1 text-[12px] text-text-secondary whitespace-nowrap">
          <Clock className="size-3.5 shrink-0" strokeWidth={1.5} />
          <span>{scope.tz}</span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Badge tone="simulated" className="hidden sm:inline-flex">
          Simulated
        </Badge>
        <span
          title="Active published analysis run"
          className="hidden xl:inline-flex items-center font-mono text-[11px] font-medium text-text-muted whitespace-nowrap"
        >
          {runId}
        </span>
        <Button
          variant={askAiOpen ? 'primary' : 'secondary'}
          size="sm"
          onClick={onToggleAskAi}
          aria-expanded={askAiOpen}
        >
          <Sparkles className="size-3.5 shrink-0" strokeWidth={1.5} />
          <span>Ask AI</span>
        </Button>
      </div>
    </header>
  );
}
