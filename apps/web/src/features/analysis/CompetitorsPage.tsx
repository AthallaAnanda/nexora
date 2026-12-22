import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { OVERVIEW_EVIDENCE } from '@/features/overview/mockData';
import { COMPETITOR_ROWS } from '@/features/analysis/mockAnalysisData';

export function CompetitorsPage() {
  const { openEvidence, runId } = useShellOverlays();
  const [peerProduct, setPeerProduct] = useState('Peer Mini EDP 10 ml');

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Competitors
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Perbandingan persepsi publik terhadap produk sejenis pada periode dan platform setara.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="simulated">Simulated</Badge>
          <select
            aria-label="Select competitor product"
            value={peerProduct}
            onChange={(e) => setPeerProduct(e.target.value)}
            className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary"
          >
            <option value="Peer Mini EDP 10 ml">Peer Mini EDP 10 ml (equivalent)</option>
            <option value="Peer Travel Bottle 15 ml">Peer Travel Bottle 15 ml (size mismatch)</option>
          </select>
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border border-warning-border bg-warning-subtle px-3.5 py-2.5 text-[12px] text-warning-text">
        <AlertTriangle className="size-4 shrink-0" strokeWidth={1.5} />
        <span>
          Volume penjualan kompetitor berada di luar cakupan MVP.{' '}
          {peerProduct.includes('15 ml')
            ? 'Peringatan ukuran berbeda: harga per ml dan peringkat ditahan sampai ukuran disetarakan (CI-08).'
            : 'Perbandingan memakai cakupan ulasan setara; perhatikan perbedaan ukuran sampel tiap aspek.'}
        </span>
      </div>

      <Card>
        <CardHeader
          title={`Parfum Mini 10 ml vs ${peerProduct}`}
          subtitle="Sumber setara · Shopee & TikTok Shop · Last 28 days"
        />
        <div className="overflow-x-auto">
          <DataTable className="w-full min-w-[740px] border-collapse text-[13px]">
            <thead className="bg-bg-surface text-text-secondary">
              <tr className="h-9 border-b border-separator">
                <th className="px-4 text-start font-medium">Aspect</th>
                <th className="px-4 text-end font-medium">Own satisfaction</th>
                <th className="px-4 text-end font-medium">Peer satisfaction</th>
                <th className="px-4 text-end font-medium">Difference</th>
                <th className="px-4 text-end font-medium">Samples (Own / Peer)</th>
                <th className="px-4 text-end font-medium">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {COMPETITOR_ROWS.map((row) => (
                <tr key={row.aspect} className="h-[52px] border-b border-separator last:border-b-0">
                  <td className="px-4 font-medium text-text-primary">{row.aspect}</td>
                  <td className="px-4 text-end tabular-nums text-text-primary">{row.ownSat}%</td>
                  <td className="px-4 text-end tabular-nums text-text-secondary">{row.peerSat}%</td>
                  <td className="px-4 text-end">
                    <Badge tone={row.diffPp <= -10 ? 'danger' : 'warning'}>{row.diffPp} pp</Badge>
                  </td>
                  <td className="px-4 text-end tabular-nums text-text-muted">
                    {row.ownSample} / {row.peerSample}
                  </td>
                  <td className="px-4 text-end">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(event) =>
                        openEvidence(
                          {
                            cardId: `comp-${row.aspect}`,
                            title: `Comparison · ${row.aspect}`,
                            originPage: 'Competitors',
                            runId,
                            denominatorLabel: `${row.ownSample} own vs ${row.peerSample} peer reviews`,
                            records: OVERVIEW_EVIDENCE,
                          },
                          event.currentTarget,
                        )
                      }
                    >
                      View both sides
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
        <CardBody className="border-t border-separator bg-bg-surface py-2.5 text-[12px] text-text-muted">
          Bukti kompetitor yang kosong tidak pernah dianggap sebagai celah pasar (OPP-01).
        </CardBody>
      </Card>
    </div>
  );
}
