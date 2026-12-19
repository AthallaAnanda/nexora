import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds, OVERVIEW_KPIS } from '@/features/overview/mockData';
import { PriorityProductsTable } from '@/features/overview/PriorityProductsTable';
import { TrendChartCard } from '@/features/overview/TrendChartCard';
import { formatModeLabel, formatPeriodLabel } from '@/lib/scope';

export function OverviewPage() {
  const { scope, runId, openEvidence, openAskAi } = useShellOverlays();

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-text-primary text-balance">
            Overview
          </h1>
          <p className="mt-1 text-[13px] text-text-secondary text-pretty">
            Cakupan aktif: <span className="font-medium text-text-primary">{formatModeLabel(scope.mode)}</span>
            {' · '}
            <span>{formatPeriodLabel(scope.period)}</span>
            {' · '}
            <span className="font-mono text-[12px] text-text-muted">{runId}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={openAskAi}>
            Analyze with AI
          </Button>
          <Button variant="primary" size="sm">
            <RefreshCw className="size-3.5 shrink-0" strokeWidth={1.5} />
            <span>Run analysis</span>
          </Button>
        </div>
      </div>

      {/* Data coverage notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-separator bg-bg-surface px-3.5 py-2.5 text-[12px] text-text-secondary">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="simulated">Simulated</Badge>
          <span>
            Data demo memakai fixture <span className="font-medium text-text-primary">Serum A</span> dan{' '}
            <span className="font-medium text-text-primary">Parfum Mini 10 ml</span>. Sinkronisasi sumber terpisah: TikTok 12m lalu, Shopee 18m lalu.
          </span>
        </div>
        <span className="text-[11px] font-medium text-text-muted">Partial coverage: 0 missing stores</span>
      </div>

      {/* Stripe-style hairline 4-up KPI grid */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:gap-px bg-separator">
          {OVERVIEW_KPIS.map((kpi) => (
            <button
              key={kpi.id}
              type="button"
              onClick={(event) =>
                openEvidence(
                  {
                    cardId: kpi.id,
                    title: kpi.evidenceTitle,
                    originPage: 'Overview',
                    runId,
                    denominatorLabel: kpi.denominator,
                    records: getEvidenceByIds(kpi.evidenceIds),
                  },
                  event.currentTarget,
                )
              }
              className="group flex flex-col items-start bg-bg-page p-4 text-start transition-colors hover:bg-bg-surface cursor-pointer focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <span className="text-[12px] font-medium text-text-secondary">{kpi.label}</span>
                <ArrowUpRight
                  className="size-3.5 shrink-0 text-text-muted opacity-0 transition-opacity group-hover:opacity-100"
                  strokeWidth={1.5}
                />
              </div>

              <div className="mt-2 flex flex-wrap items-baseline gap-2">
                <span className="tabular-nums text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-text-primary">
                  {kpi.value}
                </span>
                <Badge
                  tone={
                    kpi.deltaTone === 'positive'
                      ? 'positive'
                      : kpi.deltaTone === 'negative'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {kpi.deltaLabel}
                </Badge>
              </div>

              <p className="mt-2 text-[12px] leading-[1.4] text-text-secondary">{kpi.denominator}</p>
              <p className="mt-1 text-[11px] text-text-muted">{kpi.syncNote}</p>
            </button>
          ))}
        </div>
      </Card>

      {/* Main trend chart with Chart|Table & Count|Percentage toggles */}
      <TrendChartCard />

      {/* TanStack Table priority queue */}
      <PriorityProductsTable />
    </div>
  );
}
