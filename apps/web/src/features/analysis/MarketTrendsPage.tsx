import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { AlertTriangle, ArrowRight, CheckCircle2, HelpCircle } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import { TrendChartCard } from '@/features/overview/TrendChartCard';
import { CATEGORY_TREND_ROWS } from '@/features/analysis/mockAnalysisData';
import { buildScopedPath } from '@/lib/scope';

export function MarketTrendsPage() {
  const [searchParams] = useSearchParams();
  const { openEvidence, runId } = useShellOverlays();

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Market Trends
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Perubahan topik di luar nama brand dalam kategori terpantau beserta status konsentrasi utas dominan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="simulated">Simulated</Badge>
          <Link to={buildScopedPath('/opportunities', searchParams)}>
            <Button variant="primary" size="sm">
              <span>Open Opportunity Discovery</span>
              <ArrowRight className="size-3.5" strokeWidth={1.5} />
            </Button>
          </Link>
        </div>
      </PageHeader>

      <TrendChartCard />

      <Card>
        <CardHeader
          title="Category topic breakdown"
          subtitle="Jumlah absolut dan pangsa kategori wajib dibaca bersamaan (TREND-01). Tanpa ID utas, konsentrasi ditandai belum terukur (TREND-02)."
        />
        <div className="overflow-x-auto">
          <DataTable className="w-full min-w-[820px] border-collapse text-[13px]">
            <thead className="bg-bg-surface text-text-secondary">
              <tr className="h-9 border-b border-separator">
                <th className="px-4 text-start font-medium">Topic</th>
                <th className="px-4 text-end font-medium">Prev period</th>
                <th className="px-4 text-end font-medium">Current period</th>
                <th className="px-4 text-start font-medium">Change (Count / Share)</th>
                <th className="px-4 text-start font-medium">Thread concentration</th>
                <th className="px-4 text-end font-medium">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {CATEGORY_TREND_ROWS.map((row) => (
                <tr key={row.id} className="border-b border-separator last:border-b-0">
                  <td className="px-4 py-3 align-top">
                    <span className="block font-medium text-text-primary">{row.topic}</span>
                    <span className="block text-[11px] text-text-muted">{row.category}</span>
                  </td>
                  <td className="px-4 py-3 text-end align-top tabular-nums text-text-secondary">
                    {row.prevRatio}
                  </td>
                  <td className="px-4 py-3 text-end align-top tabular-nums font-medium text-text-primary">
                    {row.currRatio}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex flex-col gap-1 items-start tabular-nums">
                      <Badge tone="neutral">{row.countDeltaLabel}</Badge>
                      <Badge tone={row.shareDeltaLabel.startsWith('−') ? 'warning' : 'positive'}>
                        {row.shareDeltaLabel}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    {row.concentrationStatus === 'concentrated' ? (
                      <Badge tone="warning" icon={<AlertTriangle className="size-3" strokeWidth={1.5} />}>
                        Concentrated
                      </Badge>
                    ) : row.concentrationStatus === 'distributed' ? (
                      <Badge tone="positive" icon={<CheckCircle2 className="size-3" strokeWidth={1.5} />}>
                        Distributed
                      </Badge>
                    ) : (
                      <Badge tone="neutral" icon={<HelpCircle className="size-3" strokeWidth={1.5} />}>
                        Not measurable
                      </Badge>
                    )}
                    <p className="mt-1 text-[11px] text-text-muted">{row.concentrationNote}</p>
                  </td>
                  <td className="px-4 py-3 text-end align-top">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(event) =>
                        openEvidence(
                          {
                            cardId: `trend-row-${row.id}`,
                            title: row.topic,
                            originPage: 'Market Trends',
                            runId,
                            denominatorLabel: `${row.prevRatio} → ${row.currRatio}`,
                            records: getEvidenceByIds(row.evidenceIds),
                          },
                          event.currentTarget,
                        )
                      }
                    >
                      View Evidence
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </Card>
    </div>
  );
}
