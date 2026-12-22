import { useMemo } from 'react';
import { ChartPlot } from '@/components/ui/ChartPlot';
import { CHART_AXIS_LABEL, CHART_GRID_LINE, CHART_TOOLTIP, NEXORA_CHART_COLORS } from '@/lib/echarts-theme';
import { Activity, ArrowUpRight, MessageCircle, ShoppingBag, Star, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds, TREND_SERIES, type KpiMetricItem } from '@/features/overview/mockData';
import { INITIAL_PRODUCT_LISTINGS } from '@/features/products/mockProductsData';

const serumListings = INITIAL_PRODUCT_LISTINGS.filter((listing) => listing.productId === 'serum-a-30ml');
const previousMentionCount = TREND_SERIES.reduce((total, day) => total + day.previousCount, 0);
const categorySizeSatisfaction = 82;

interface MetricBar {
  label: string;
  value: number;
  display?: string;
}

function metricBars(id: string, value: string): { Icon: LucideIcon; rows: MetricBar[]; max: number } {
  switch (id) {
    case 'kpi-mentions':
      return { Icon: MessageCircle, rows: [{ label: 'Current period', value: Number(value) }, { label: 'Previous period', value: previousMentionCount }], max: Math.max(Number(value), previousMentionCount) };
    case 'kpi-sentiment':
      return { Icon: Activity, rows: [{ label: 'Product', value: Number.parseFloat(value), display: value }, { label: 'Category', value: categorySizeSatisfaction, display: `${categorySizeSatisfaction}%` }], max: 100 };
    case 'kpi-units':
      return { Icon: ShoppingBag, rows: serumListings.map(({ platform, unitsSold }) => ({ label: platform, value: unitsSold })), max: Number(value) };
    default:
      return { Icon: Star, rows: [{ label: 'Average rating', value: Number(value), display: `${value} / 5` }], max: 5 };
  }
}

export function OverviewMetric({ metric }: { metric: KpiMetricItem }) {
  const { openEvidence, runId } = useShellOverlays();
  const { Icon, rows } = metricBars(metric.id, metric.value);
  const isRating = Icon === Star;
  const option = useMemo(() => {
    const { rows: values, max } = metricBars(metric.id, metric.value);
    const daily = metric.id === 'kpi-mentions';
    const series = daily
      ? [
        { name: 'Current period', type: 'bar', data: TREND_SERIES.map((day) => day.currentCount) },
        { name: 'Previous period', type: 'bar', data: TREND_SERIES.map((day) => day.previousCount) },
      ]
      : [{ type: 'bar', data: values.map((value, index) => ({
        value: value.value,
        itemStyle: { color: index ? NEXORA_CHART_COLORS.seriesComparison : NEXORA_CHART_COLORS.seriesPrimary },
      })) }];
    return {
      animation: false,
      color: [NEXORA_CHART_COLORS.seriesPrimary, NEXORA_CHART_COLORS.seriesComparison],
      grid: { top: 12, right: 10, bottom: 28, left: metric.id === 'kpi-sentiment' ? 37 : 29 },
      tooltip: { ...CHART_TOOLTIP, trigger: 'axis', valueFormatter: (value: unknown) => metric.id === 'kpi-sentiment' ? `${value}%` : String(value) },
      xAxis: {
        type: 'category',
        data: daily ? TREND_SERIES.map((day) => day.date) : values.map((value) => value.label),
        axisLabel: CHART_AXIS_LABEL,
        axisTick: { show: false },
        axisLine: CHART_GRID_LINE,
      },
      yAxis: {
        type: 'value',
        max: daily ? undefined : max || undefined,
        axisLabel: { ...CHART_AXIS_LABEL, formatter: metric.id === 'kpi-sentiment' ? '{value}%' : '{value}' },
        splitLine: CHART_GRID_LINE,
        splitNumber: 3,
        minInterval: 1,
      },
      series: series.map((item) => ({ ...item, barMaxWidth: daily ? 12 : 26 })),
    };
  }, [metric.id, metric.value]);
  const badgeTone = metric.deltaTone === 'negative' ? 'danger' : metric.deltaTone;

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
      className="flex min-h-[274px] min-w-0 cursor-pointer flex-col rounded-[var(--radius-card)] bg-bg-navigation p-3 text-start hover:bg-bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus"
    >
      <span className="flex w-full items-center gap-2 text-sm font-medium text-text-primary">
        <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
        <span>{metric.label}</span>
        <ArrowUpRight aria-hidden="true" className="ml-auto size-3.5 shrink-0 text-text-muted" />
      </span>
      {isRating ? (
        <span className="grid min-h-36 w-full place-content-center text-center">
          <span className="text-3xl font-semibold tabular-nums">{metric.value}</span>
          <span className="text-xs text-text-muted">out of 5</span>
        </span>
      ) : (
        <ChartPlot label={metric.label} option={option} className="mt-2 h-36" />
      )}

      <span className="grid w-full gap-1.5 py-3">
        {rows.map((row, index) => (
          <span className="flex items-center justify-between gap-2 text-xs text-text-secondary" key={row.label}>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={`size-2 rounded-[1px] ${index === 0 ? 'bg-accent-solid' : 'bg-chart-comparison'}`} />
              {row.label}
            </span>
            <span className="font-medium tabular-nums text-text-primary">{row.display ?? row.value}</span>
          </span>
        ))}
      </span>

      <span className="mt-auto"><Badge tone={badgeTone}>{metric.deltaLabel}</Badge></span>
      <span className="mt-1 text-xs text-text-secondary">{metric.denominator}</span>
      <span className="mt-1 text-[11px] text-text-muted">{metric.syncNote}</span>
    </button>
  );
}
