import { useEffect, useRef } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { echarts } from '@/lib/echarts-theme';

export function ChartPlot({ label, option, className = '' }: {
  label: string;
  option: EChartsCoreOption;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current);
    chart.setOption(option);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [option]);

  return <span ref={ref} className={`block min-w-0 w-full ${className}`} role="img" aria-label={label} />;
}
