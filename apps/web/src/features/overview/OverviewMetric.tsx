import { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ChartPlot } from '@/components/ui/ChartPlot';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds, TREND_SERIES, type KpiMetricItem } from '@/features/overview/mockData';
import { INITIAL_PRODUCT_LISTINGS } from '@/features/products/mockProductsData';
import { NEXORA_CHART_COLORS } from '@/lib/echarts-theme';

const serumListings = INITIAL_PRODUCT_LISTINGS.filter(({ productId }) => productId === 'serum-a-30ml');

function metricPlot(metric: KpiMetricItem) {
  switch (metric.id) {
    case 'kpi-mentions':
      return {
        xAxis: { type: 'category', data: TREND_SERIES.map(({ date }) => date), show: false },
        yAxis: { type: 'value', show: false },
        series: [{
          type: 'line',
          data: TREND_SERIES.map(({ currentCount }) => currentCount),
          showSymbol: false,
          lineStyle: { width: 1.5, color: NEXORA_CHART_COLORS.axisText },
        }],
      };
    case 'kpi-sentiment':
    case 'kpi-units': {
      const isSentiment = metric.id === 'kpi-sentiment';
      const categories = isSentiment ? ['Product', 'Category'] : serumListings.map(({ platform }) => platform);
      const values = isSentiment ? [Number.parseFloat(metric.value), 82] : serumListings.map(({ unitsSold }) => unitsSold);
      return {
        xAxis: { type: 'category', data: categories, show: false },
        yAxis: { type: 'value', max: isSentiment ? 100 : undefined, show: false },
        series: [{
          type: 'bar',
          data: values,
          barMaxWidth: 9,
          itemStyle: { color: NEXORA_CHART_COLORS.axisText, borderRadius: [2, 2, 0, 0] },
        }],
      };
    }
    default:
      return null;
  }
}

export function OverviewMetric({ metric }: { metric: KpiMetricItem }) {
  const { openEvidence, runId } = useShellOverlays();
  const plot = useMemo(() => metricPlot(metric), [metric]);

  return (
    <button
      type="button"
      onClick={(event) => openEvidence({
        cardId: metric.id,
        title: metric.evidenceTitle,
        originPage: 'Overview',
        runId,
        denominatorLabel: metric.denominator,
        records: getEvidenceByIds(metric.evidenceIds),
      }, event.currentTarget)}
      className="group flex min-h-36 min-w-0 cursor-pointer flex-col rounded-[var(--radius-card)] border border-separator bg-bg-page p-3 text-start transition-colors hover:border-text-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus sm:p-4"
    >
      <span className="flex w-full items-start gap-1.5 text-[13px] leading-snug text-text-secondary">
        <span className="min-w-0 flex-1">{metric.label}</span>
        <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
      </span>
      <span className="mt-2 flex w-full items-center justify-between gap-1.5">
        <span className="text-xl font-medium tracking-tight tabular-nums text-text-primary sm:text-2xl">
          {metric.value}
          {metric.id === 'kpi-rating' && <span className="ms-1 text-xs text-text-muted">/ 5</span>}
        </span>
        {plot && (
          <span className="hidden min-w-0 max-w-[72px] flex-1 sm:block">
            <ChartPlot
              label={metric.label}
              option={{ ...plot, animation: false, grid: { top: 2, right: 0, bottom: 2, left: 0 } }}
              className="h-8"
            />
          </span>
        )}
      </span>
      <span className={`mt-1 text-xs ${metric.deltaTone === 'negative' ? 'text-danger-text' : 'text-text-secondary'}`}>{metric.deltaLabel}</span>
      <span className="mt-auto pt-2 text-xs text-text-muted">{metric.denominator}</span>
      <span className="mt-1 text-[11px] text-text-muted">{metric.syncNote}</span>
    </button>
  );
}
