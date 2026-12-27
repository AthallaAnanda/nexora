import { Link, useSearchParams } from 'react-router-dom';
import { ListChecks } from 'lucide-react';
import { useShellOverlays } from '@/components/layout/AppShell';
import { OVERVIEW_KPIS, PRIORITY_PRODUCTS } from '@/features/overview/mockData';
import { OverviewMetric } from '@/features/overview/OverviewMetric';
import { PriorityProductsTable } from '@/features/overview/PriorityProductsTable';
import { TrendChartCard } from '@/features/overview/TrendChartCard';
import { buildScopedPath } from '@/lib/scope';

export function OverviewPage() {
  const { scope } = useShellOverlays();
  const [searchParams] = useSearchParams();
  const showCombined = scope.mode === 'combined';
  const metrics = OVERVIEW_KPIS.filter((metric) => showCombined || metric.scope === scope.mode);

  return (
    <div className="space-y-4">
      <div className={`grid gap-4 ${showCombined ? 'grid-cols-2 min-[1100px]:grid-cols-4' : 'sm:grid-cols-2'}`}>
        {metrics.map((metric) => <OverviewMetric key={metric.id} metric={metric} />)}
      </div>

      {scope.mode !== 'business' && (
        <div className={showCombined ? 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : undefined}>
          <TrendChartCard compact />
          {showCombined && (
            <section className="min-w-0 rounded-[var(--radius-card)] border border-separator bg-bg-page p-4">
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
          )}
        </div>
      )}

      {showCombined && <PriorityProductsTable />}
    </div>
  );
}
