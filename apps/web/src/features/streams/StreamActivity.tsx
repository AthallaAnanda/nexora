import { useMemo } from 'react';
import { ChartPlot } from '@/components/ui/ChartPlot';
import { CHART_AXIS_LABEL, CHART_GRID_LINE, CHART_TOOLTIP, NEXORA_CHART_COLORS } from '@/lib/echarts-theme';
import { streamDay } from './streamDates';

export function StreamActivity({ rows }: { rows: readonly { postedAt: string }[] }) {
  const { option, total } = useMemo(() => {
    const counts = new Map<number, number>();
    for (const { postedAt } of rows) {
      const day = streamDay(postedAt);
      if (Number.isFinite(day)) counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    const keys = [...counts.keys()].sort((first, second) => first - second);
    const days: number[] = [];
    for (let day = keys[0]; day <= keys[keys.length - 1]; day += 86_400_000) days.push(day);
    const format = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    return {
      total: counts.size,
      option: {
        animation: false,
        color: [NEXORA_CHART_COLORS.seriesPrimary],
        grid: { left: 8, right: 8, top: 6, bottom: 22 },
        tooltip: { ...CHART_TOOLTIP, trigger: 'axis' },
        xAxis: { type: 'category', data: days.map((day) => format.format(day)), axisLabel: CHART_AXIS_LABEL, axisLine: CHART_GRID_LINE, axisTick: { show: false } },
        yAxis: { type: 'value', show: false, minInterval: 1 },
        series: [{ type: 'bar', name: 'Records', data: days.map((day) => counts.get(day) ?? 0), barMaxWidth: 10 }],
      },
    };
  }, [rows]);

  return (
    <div className="border-y border-separator bg-bg-surface px-2">
      {total > 0 ? <ChartPlot label="Filtered records by day" option={option} className="h-16" /> : (
        <p className="px-1 py-2 text-xs text-text-muted">No dated records</p>
      )}
    </div>
  );
}
