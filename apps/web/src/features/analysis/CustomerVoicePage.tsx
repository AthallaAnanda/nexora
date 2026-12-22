import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import { CUSTOMER_VOICE_ROWS } from '@/features/analysis/mockAnalysisData';

export function CustomerVoicePage() {
  const { openEvidence, runId } = useShellOverlays();

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Customer Voice
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Bandingkan tema dan sentimen antarproduk dengan pemisahan motivasi membeli vs keluhan mutu (COM-12).
          </p>
        </div>
        <Badge tone="simulated">Simulated</Badge>
      </PageHeader>

      <div className="rounded-[var(--radius-card)] border border-separator bg-bg-surface px-3.5 py-2.5 text-[12px] text-text-secondary">
        <span className="font-semibold text-text-primary">Return caveat (COM-13):</span>{' '}
        Komentar seperti &ldquo;mau retur&rdquo; dicatat sebagai niat/keluhan dan tidak diklaim sebagai angka retur aktual tanpa data pesanan berizin.
      </div>

      <Card>
        <CardHeader
          title="Cross-product themes & sentiment split"
          subtitle="Klik View Evidence untuk membuka ulasan atau mention pendukung."
        />
        <div className="overflow-x-auto">
          <DataTable className="w-full min-w-[780px] border-collapse text-[13px]">
            <thead className="bg-bg-surface text-text-secondary">
              <tr className="h-9 border-b border-separator">
                <th className="px-4 text-start font-medium">Theme</th>
                <th className="px-4 text-start font-medium">Product</th>
                <th className="px-4 text-start font-medium">Classification</th>
                <th className="px-4 text-start font-medium">Sentiment split</th>
                <th className="px-4 text-end font-medium">Mentions</th>
                <th className="px-4 text-end font-medium">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {CUSTOMER_VOICE_ROWS.map((row) => (
                <tr key={row.id} className="h-[56px] border-b border-separator last:border-b-0">
                  <td className="px-4 font-medium text-text-primary">{row.theme}</td>
                  <td className="px-4 text-text-secondary">{row.productName}</td>
                  <td className="px-4">
                    <Badge
                      tone={
                        row.category === 'Reasons to buy'
                          ? 'positive'
                          : row.category === 'Quality complaints'
                            ? 'danger'
                            : row.category === 'Variant requests'
                              ? 'warning'
                              : 'neutral'
                      }
                    >
                      {row.category}
                    </Badge>
                  </td>
                  <td className="px-4">
                    <div className="w-[150px] space-y-1">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-bg-sunken">
                        <div className="bg-positive-solid" style={{ width: `${row.positivePct}%` }} />
                        <div className="bg-border-input" style={{ width: `${row.neutralPct}%` }} />
                        <div className="bg-danger-solid" style={{ width: `${row.negativePct}%` }} />
                      </div>
                      <p className="tabular-nums text-[11px] text-text-muted">
                        {row.positivePct}% / {row.neutralPct}% / {row.negativePct}%
                      </p>
                    </div>
                  </td>
                  <td className="px-4 text-end tabular-nums text-text-primary">{row.mentions}</td>
                  <td className="px-4 text-end">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(event) =>
                        openEvidence(
                          {
                            cardId: `voice-${row.id}`,
                            title: row.theme,
                            originPage: 'Customer Voice',
                            runId,
                            denominatorLabel: `${row.mentions} mentions (${row.productName})`,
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
