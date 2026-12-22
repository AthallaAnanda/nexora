import { DataTable } from '@/components/ui/DataTable';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { CHART_AXIS_LABEL, CHART_GRID_LINE, CHART_TEXT_STYLE, CHART_TOOLTIP, echarts, NEXORA_CHART_COLORS } from '@/lib/echarts-theme';
import { TREND_SERIES } from '@/features/overview/mockData';

type ViewMode = 'chart' | 'table';
type UnitMode = 'count' | 'percentage';

const VIEW_OPTIONS = [
  { value: 'chart', label: 'Chart' },
  { value: 'table', label: 'Table' },
] as const;

const UNIT_OPTIONS = [
  { value: 'percentage', label: 'Percentage' },
  { value: 'count', label: 'Count' },
] as const;

export function TrendChartCard({ compact = false }: { compact?: boolean }) {
  const [viewMode, setViewMode] = useState<ViewMode>('chart');
  const [unitMode, setUnitMode] = useState<UnitMode>('percentage');
  const [excludeDominantThread, setExcludeDominantThread] = useState(false);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);

  const summary = useMemo(() => {
    if (excludeDominantThread) {
      return {
        headline: '12 / 200 (6.0%)',
        note: 'Video dominan V dikeluarkan. Pangsa kembali sejajar periode sebelumnya (6.0%).',
      };
    }
    return {
      headline: '36 / 300 (12.0%)',
      note: 'Naik +6 pp dari periode lalu (12 / 200 · 6.0%). Video V menyumbang 24/100 mention.',
    };
  }, [excludeDominantThread]);

  useEffect(() => {
    if (viewMode !== 'chart' || !chartContainerRef.current) return;

    const chart = echarts.init(chartContainerRef.current);
    const categories = TREND_SERIES.map((p) => p.date);
    const currentValues = TREND_SERIES.map((p) => {
      if (unitMode === 'count') {
        return excludeDominantThread ? p.withoutDominantThreadCount : p.currentCount;
      }
      return excludeDominantThread ? p.withoutDominantThreadPct : p.currentSharePct;
    });
    const prevValues = TREND_SERIES.map((p) =>
      unitMode === 'count' ? p.previousCount : p.previousSharePct,
    );

    chart.setOption({
      textStyle: CHART_TEXT_STYLE,
      animationDuration: 240,
      grid: { top: 12, right: 16, bottom: 48, left: 44 },
      tooltip: {
        trigger: 'axis',
        ...CHART_TOOLTIP,
        valueFormatter: (value: number | string) =>
          unitMode === 'percentage' ? `${value}%` : `${value} mentions`,
      },
      legend: {
        left: 0,
        bottom: 0,
        itemWidth: 12,
        itemHeight: 2,
        textStyle: { color: NEXORA_CHART_COLORS.axisText, fontSize: 12 },
      },
      xAxis: {
        type: 'category',
        data: categories,
        boundaryGap: false,
        axisLine: { lineStyle: { color: NEXORA_CHART_COLORS.gridline } },
        axisTick: { show: false },
        axisLabel: { ...CHART_AXIS_LABEL },
      },
      yAxis: {
        type: 'value',
        splitLine: CHART_GRID_LINE,
        axisLabel: {
          color: NEXORA_CHART_COLORS.axisText,
          fontSize: 11,
          formatter: unitMode === 'percentage' ? '{value}%' : '{value}',
        },
      },
      series: [
        {
          name: excludeDominantThread ? 'Current (excl. Video V)' : 'Current period',
          type: 'line',
          data: currentValues,
          smooth: false,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { width: 2, color: NEXORA_CHART_COLORS.seriesPrimary },
          itemStyle: { color: NEXORA_CHART_COLORS.seriesPrimary },
          ...(unitMode === 'percentage'
            ? {
                markArea: {
                  silent: true,
                  itemStyle: { color: NEXORA_CHART_COLORS.medianBand, opacity: 0.7 },
                  data: [[{ yAxis: 5 }, { yAxis: 7 }]],
                },
              }
            : {}),
        },
        {
          name: 'Previous period',
          type: 'line',
          data: prevValues,
          smooth: false,
          symbol: 'none',
          lineStyle: {
            width: 1.5,
            type: 'dashed',
            color: NEXORA_CHART_COLORS.seriesComparison,
          },
          itemStyle: { color: NEXORA_CHART_COLORS.seriesComparison },
        },
      ],
    });

    const resizeObserver = new ResizeObserver(() => {
      chart.resize();
    });
    resizeObserver.observe(chartContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.dispose();
    };
  }, [viewMode, unitMode, excludeDominantThread]);

  return (
    <Card className={compact ? 'min-w-0 border-transparent bg-bg-navigation' : undefined}>
      <CardHeader
        title="Category topic trend: Mini / travel size demand"
        subtitle="Denominator: percakapan unik relevan pada kategori dan kanal sama (TREND-01, TREND-02). Pita referensi menandai rentang referensi 5%–7%."
        actions={
          <>
            <SegmentedControl<UnitMode>
              ariaLabel="Toggle count or percentage"
              value={unitMode}
              options={UNIT_OPTIONS}
              onChange={setUnitMode}
              size="xs"
            />
            <SegmentedControl<ViewMode>
              ariaLabel="Toggle chart or table view"
              value={viewMode}
              options={VIEW_OPTIONS}
              onChange={setViewMode}
              size="xs"
            />
          </>
        }
      />

      <CardBody className={compact ? 'space-y-2 p-3' : 'space-y-3'}>

        {viewMode === 'chart' ? (
          <div
            key="chart"
            ref={chartContainerRef}
            className={compact ? 'h-36 w-full' : 'h-[260px] w-full'}
            role="img"
            aria-label={`Line chart comparing current and previous period mini-size topic ${unitMode}`}
          />
        ) : (
          <div key="table" className="overflow-x-auto rounded-[var(--radius-control)] border border-separator">
            <DataTable className="w-full border-collapse text-[13px]">
              <thead className="bg-bg-surface text-text-secondary">
                <tr className="h-9 border-b border-separator">
                  <th className="px-3 text-start font-medium">Day</th>
                  <th className="px-3 text-end font-medium">Current ({unitMode === 'percentage' ? '%' : 'count'})</th>
                  <th className="px-3 text-end font-medium">Previous ({unitMode === 'percentage' ? '%' : 'count'})</th>
                  <th className="px-3 text-end font-medium">Excl. Video V</th>
                </tr>
              </thead>
              <tbody>
                {TREND_SERIES.map((point) => (
                  <tr key={point.date} className="h-9 border-b border-separator last:border-b-0">
                    <td className="px-3 font-medium text-text-primary">{point.date}</td>
                    <td className="px-3 text-end tabular-nums text-text-primary">
                      {unitMode === 'percentage' ? `${point.currentSharePct.toFixed(1)}%` : point.currentCount}
                    </td>
                    <td className="px-3 text-end tabular-nums text-text-secondary">
                      {unitMode === 'percentage' ? `${point.previousSharePct.toFixed(1)}%` : point.previousCount}
                    </td>
                    <td className="px-3 text-end tabular-nums text-text-secondary">
                      {unitMode === 'percentage'
                        ? `${point.withoutDominantThreadPct.toFixed(1)}%`
                        : point.withoutDominantThreadCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-warning-border bg-warning-subtle px-3 py-2">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-warning-text">
            <AlertTriangle className="size-4 shrink-0" strokeWidth={1.5} />
            <span className="font-semibold">Concentrated in 1 thread</span>
            <span className="text-text-secondary">
              {summary.headline} &middot; {summary.note}
            </span>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-medium text-text-primary">
            <input
              type="checkbox"
              checked={excludeDominantThread}
              onChange={(e) => setExcludeDominantThread(e.target.checked)}
              className="size-3.5 accent-accent-solid"
            />
            <span>Exclude Video V</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px] text-text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Info className="size-3.5 shrink-0" strokeWidth={1.5} />
            <span>Volume absolut dan pangsa ditampilkan bersamaan untuk mencegah salah tafsir angka.</span>
          </span>
          <Badge tone="simulated">Fixture Parfum Mini</Badge>
        </div>
      </CardBody>
    </Card>
  );
}
