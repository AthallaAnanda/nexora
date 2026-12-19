import * as echarts from 'echarts/core';
import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  LineChart,
  BarChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

export { echarts };

// Exact hex palette locked in docs/DESIGN.md §6 (Crisp Cool Neutral + desaturated categorical)
export const NEXORA_CHART_COLORS = {
  seriesPrimary: '#24282f',
  seriesComparison: '#8a8f98',
  medianBand: '#f0f2f6',
  categorical: ['#24282f', '#515760', '#4e6c81', '#42706a', '#8e6c35', '#8f5755'] as const,
  positive: '#197746',
  neutral: '#8a8f98',
  negative: '#b02429',
  insufficientData: '#ccd0d6',
  warning: '#996810',
  gridline: '#e2e5ea',
  axisText: '#6b707a',
  tooltipBg: '#24282f',
  tooltipText: '#ffffff',
} as const;
