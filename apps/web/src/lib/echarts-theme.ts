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

// Application chart colors for the indigo and violet workspace palette.
export const NEXORA_CHART_COLORS = {
  seriesPrimary: '#394bf7',
  seriesComparison: '#8054d1',
  medianBand: '#eeeeff',
  categorical: ['#394bf7', '#8054d1', '#317d99', '#42706a', '#996810', '#8f5755'] as const,
  positive: '#197746',
  neutral: '#8a8f98',
  negative: '#b02429',
  insufficientData: '#ccd0d6',
  warning: '#996810',
  gridline: '#e4e4e6',
  axisText: '#6b707a',
  tooltipBg: '#24282f',
  tooltipText: '#ffffff',
} as const;

export const CHART_TEXT_STYLE = {
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSize: 11,
  color: NEXORA_CHART_COLORS.axisText,
};

export const CHART_AXIS_LABEL = { ...CHART_TEXT_STYLE, hideOverlap: true };
export const CHART_GRID_LINE = { lineStyle: { color: NEXORA_CHART_COLORS.gridline } };
export const CHART_TOOLTIP = {
  backgroundColor: '#ffffff',
  borderColor: NEXORA_CHART_COLORS.gridline,
  borderWidth: 1,
  textStyle: { ...CHART_TEXT_STYLE, color: NEXORA_CHART_COLORS.tooltipBg },
  confine: true,
};
