import { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import {
  CATALOG_STATUS_META,
  type OpportunityItem,
} from '@/features/opportunities/mockOpportunitiesData';
import { echarts, NEXORA_CHART_COLORS } from '@/lib/echarts-theme';

export interface OpportunityMatrixCardProps {
  items: OpportunityItem[];
}

export function OpportunityMatrixCard({ items }: OpportunityMatrixCardProps) {
  const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');
  const chartRef = useRef<HTMLDivElement | null>(null);
  const { openEvidence, runId } = useShellOverlays();

  const plottedItems = items.filter((item) => item.satisfactionPct !== null);
  const insufficientItems = items.filter((item) => item.satisfactionPct === null);

  useEffect(() => {
    if (viewMode !== 'chart' || !chartRef.current) return;

    const chart = echarts.init(chartRef.current);

    chart.setOption({
      animationDuration: 240,
      grid: { top: 28, right: 28, bottom: 44, left: 54 },
      tooltip: {
        trigger: 'item',
        backgroundColor: NEXORA_CHART_COLORS.tooltipBg,
        borderWidth: 0,
        textStyle: {
          color: NEXORA_CHART_COLORS.tooltipText,
          fontSize: 12,
          fontFamily: 'Inter, sans-serif',
        },
        formatter: (params: { data: { item: OpportunityItem } }) => {
          const it = params.data.item;
          return [
            `<strong>${it.title}</strong>`,
            `Demand: ${it.demandSharePct}% (${it.demandDenominator})`,
            `Satisfaction: ${it.satisfactionPct}% (${it.satisfactionDenominator})`,
            `Catalog: ${it.catalogLabel}`,
          ].join('<br/>');
        },
      },
      xAxis: {
        type: 'value',
        name: 'Demand share (%)',
        nameLocation: 'middle',
        nameGap: 28,
        min: 0,
        max: 24,
        nameTextStyle: { color: NEXORA_CHART_COLORS.axisText, fontSize: 11 },
        axisLabel: { color: NEXORA_CHART_COLORS.axisText, fontSize: 11, formatter: '{value}%' },
        splitLine: { lineStyle: { color: NEXORA_CHART_COLORS.gridline } },
      },
      yAxis: {
        type: 'value',
        name: 'Aspect satisfaction (%)',
        nameLocation: 'middle',
        nameGap: 38,
        min: 40,
        max: 100,
        nameTextStyle: { color: NEXORA_CHART_COLORS.axisText, fontSize: 11 },
        axisLabel: { color: NEXORA_CHART_COLORS.axisText, fontSize: 11, formatter: '{value}%' },
        splitLine: { lineStyle: { color: NEXORA_CHART_COLORS.gridline } },
      },
      series: [
        {
          type: 'scatter',
          symbolSize: (val: number[]) => 16 + Math.min(val[2] * 5, 18),
          data: plottedItems.map((item) => ({
            value: [item.demandSharePct, item.satisfactionPct, item.crossSourceCount],
            item,
            itemStyle: {
              color: item.concentratedThread
                ? NEXORA_CHART_COLORS.warning
                : item.catalogStatus === 'sku-matched'
                  ? NEXORA_CHART_COLORS.seriesPrimary
                  : item.catalogStatus === 'ambiguous-pair'
                    ? NEXORA_CHART_COLORS.warning
                    : NEXORA_CHART_COLORS.categorical[2],
              borderColor: '#ffffff',
              borderWidth: 2,
            },
          })),
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: NEXORA_CHART_COLORS.insufficientData, type: 'dashed', width: 1 },
            label: { show: false },
            data: [{ xAxis: 10 }, { yAxis: 70 }],
          },
        },
      ],
    });

    chart.on('click', (params: unknown) => {
      const clicked = params as { data?: { item?: OpportunityItem } };
      const item = clicked.data?.item;
      if (!item) return;
      openEvidence({
        cardId: `opp-matrix-${item.id}`,
        title: item.title,
        originPage: 'Opportunity Discovery · Matrix',
        runId,
        denominatorLabel: `Demand: ${item.demandDenominator} · Satisfaction: ${item.satisfactionDenominator}`,
        records: getEvidenceByIds(item.evidenceIds),
      });
    });

    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(chartRef.current);

    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [viewMode, plottedItems, openEvidence, runId]);

  return (
    <Card>
      <CardHeader
        title="Opportunity Matrix"
        subtitle="Klik titik untuk membuka kedua sampel bukti melalui View Evidence. Sumbu putus-putus memisahkan permintaan >=10% dan kepuasan >=70%."
        actions={
          <SegmentedControl
            ariaLabel="Toggle matrix chart or table"
            value={viewMode}
            options={[
              { value: 'chart', label: 'Chart' },
              { value: 'table', label: 'Table' },
            ]}
            onChange={setViewMode}
            size="xs"
          />
        }
      />

      <CardBody className="space-y-4">
        {viewMode === 'chart' ? (
          <div
            ref={chartRef}
            className="h-[300px] w-full"
            role="img"
            aria-label="Scatter plot mapping opportunity demand share against aspect satisfaction"
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-control)] border border-separator">
            <table className="w-full min-w-[700px] border-collapse text-[13px]">
              <thead className="bg-bg-surface text-text-secondary">
                <tr className="h-9 border-b border-separator">
                  <th className="px-3 text-start font-medium">Opportunity</th>
                  <th className="px-3 text-end font-medium">Demand</th>
                  <th className="px-3 text-end font-medium">Satisfaction</th>
                  <th className="px-3 text-start font-medium">Catalog status</th>
                  <th className="px-3 text-end font-medium">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const meta = CATALOG_STATUS_META[item.catalogStatus];
                  return (
                    <tr key={item.id} className="h-11 border-b border-separator last:border-b-0">
                      <td className="px-3 font-medium text-text-primary">{item.title}</td>
                      <td className="px-3 text-end tabular-nums text-text-primary">
                        {item.demandSharePct.toFixed(1)}%{' '}
                        <span className="text-[11px] text-text-muted">({item.demandDenominator})</span>
                      </td>
                      <td className="px-3 text-end tabular-nums">
                        {item.satisfactionPct !== null ? (
                          <span className="text-text-primary">
                            {item.satisfactionPct}%{' '}
                            <span className="text-[11px] text-text-muted">({item.satisfactionDenominator})</span>
                          </span>
                        ) : (
                          <span className="text-[12px] text-text-disabled">Insufficient Data</span>
                        )}
                      </td>
                      <td className="px-3">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td className="px-3 text-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={(event) =>
                            openEvidence(
                              {
                                cardId: `opp-table-${item.id}`,
                                title: item.title,
                                originPage: 'Opportunity Discovery · Matrix Table',
                                runId,
                                denominatorLabel: `${item.demandDenominator} · ${item.satisfactionDenominator}`,
                                records: getEvidenceByIds(item.evidenceIds),
                              },
                              event.currentTarget,
                            )
                          }
                        >
                          View Evidence
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Dedicated Insufficient Data cluster (always inspectable per Hierarchy & OPP-02) */}
        {insufficientItems.length > 0 ? (
          <div className="rounded-[var(--radius-control)] border border-dashed border-border-default bg-bg-surface p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-text-primary">
                <AlertCircle className="size-4 text-text-muted" strokeWidth={1.5} />
                <span>Insufficient Data ({insufficientItems.length})</span>
              </span>
              <span className="text-[11px] text-text-muted">
                Sumbu permintaan tetap ditampilkan; label kepuasan aspek kosong sehingga tidak diplot.
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {insufficientItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={(event) =>
                    openEvidence(
                      {
                        cardId: `opp-insuff-${item.id}`,
                        title: item.title,
                        originPage: 'Opportunity Discovery · Insufficient Data',
                        runId,
                        denominatorLabel: `${item.demandDenominator} · ${item.satisfactionDenominator}`,
                        records: getEvidenceByIds(item.evidenceIds),
                      },
                      event.currentTarget,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-separator bg-bg-page px-2.5 py-1.5 text-[12px] text-text-primary hover:bg-bg-sunken cursor-pointer"
                >
                  <span className="font-medium">{item.title}</span>
                  <span className="tabular-nums text-text-muted">{item.demandDenominator}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
