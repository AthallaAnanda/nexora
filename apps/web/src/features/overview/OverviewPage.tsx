import { Link, useSearchParams } from 'react-router-dom';
import { ListChecks, RefreshCw } from 'lucide-react';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useShellOverlays } from '@/components/layout/AppShell';
import { OVERVIEW_KPIS, PRIORITY_PRODUCTS } from '@/features/overview/mockData';
import { OverviewMetric } from '@/features/overview/OverviewMetric';
import { PriorityProductsTable } from '@/features/overview/PriorityProductsTable';
import { TrendChartCard } from '@/features/overview/TrendChartCard';
import { buildScopedPath, formatModeLabel, formatPeriodLabel } from '@/lib/scope';

export function OverviewPage() {
  const { scope, runId, openAskAi } = useShellOverlays();
  const [searchParams] = useSearchParams();

  return (
    <div className="space-y-3">
      <PageHeader className="items-center gap-y-2 pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <PageTitle className="md:sr-only">Overview</PageTitle>
          <Badge tone="simulated">Simulated</Badge>
          <details className="text-xs text-text-secondary">
            <summary className="cursor-pointer rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-border-focus">
              Data coverage
            </summary>
            <div className="mt-1 max-w-lg space-y-1">
              <p>{formatModeLabel(scope.mode)} · {formatPeriodLabel(scope.period)} · <span className="font-mono">{runId}</span></p>
              <p>Fixture Serum A dan Parfum Mini 10 ml. Sinkronisasi sumber terpisah: TikTok 12m lalu, Shopee 18m lalu.</p>
              <p>Partial coverage: 0 missing stores</p>
            </div>
          </details>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={openAskAi}>Analyze with AI</Button>
          <Button variant="primary">
            <RefreshCw aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.5} />
            Run analysis
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {OVERVIEW_KPIS.map((metric) => <OverviewMetric key={metric.id} metric={metric} />)}
        <TrendChartCard compact />
        <section className="min-w-0 rounded-[var(--radius-card)] bg-bg-navigation p-3">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <ListChecks aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Priority products
          </h2>
          <ul className="mt-3 divide-y divide-separator">
            {PRIORITY_PRODUCTS.map((product) => (
              <li key={product.productId} className="flex flex-wrap items-center justify-between gap-x-2 py-2 text-xs">
                <Link to={buildScopedPath(`/products/${product.productId}`, searchParams)} className="nexora-link">
                  {product.name}
                </Link>
                <span className="text-text-muted">{product.statusLabel}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* TanStack Table priority queue */}
      <PriorityProductsTable />
    </div>
  );
}
