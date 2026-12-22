import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useState } from 'react';
import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useShellOverlays } from '@/components/layout/AppShell';
import { OVERVIEW_EVIDENCE } from '@/features/overview/mockData';
import { AUDIENCE_NEED_ROWS, REPEAT_COHORTS } from '@/features/analysis/mockAnalysisData';

export function AudienceInsightsPage() {
  const { openEvidence, runId } = useShellOverlays();
  const [activeTab, setActiveTab] = useState<'needs' | 'segments'>('needs');
  const [txConnected, setTxConnected] = useState(false);

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Audience Insights
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Bandingkan kebutuhan dari percakapan dan buka Customer Segments untuk data transaksi berizin.
          </p>
        </div>
        <Badge tone="simulated">Simulated</Badge>
      </PageHeader>

      <div className="border-b border-separator">
        <div role="tablist" aria-label="Audience views" className="flex items-center gap-5">
          {[
            { id: 'needs' as const, label: 'Conversation Needs' },
            { id: 'segments' as const, label: 'Customer Segments' },
          ].map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={[
                  'border-b-2 pb-2.5 text-[13px] cursor-pointer whitespace-nowrap',
                  active
                    ? 'border-accent-solid font-semibold text-accent-text'
                    : 'border-transparent font-medium text-text-secondary hover:text-text-primary',
                ].join(' ')}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'needs' ? (
        <div className="space-y-4">
          <div className="rounded-[var(--radius-card)] border border-separator bg-bg-surface px-3.5 py-2.5 text-[12px] text-text-secondary">
            <span className="font-semibold text-text-primary">Unique counting rule (SEG-02):</span>{' '}
            Satu komentar yang menyebut &ldquo;coba dulu&rdquo; dan &ldquo;dibawa traveling&rdquo; tampil pada dua kelompok kebutuhan, tetapi total responden unik tetap dihitung <span className="tabular-nums font-medium text-text-primary">1</span>.
          </div>

          <Card>
            <CardHeader
              title="Expressed needs from conversations"
              subtitle="Denominator: 50 percakapan unik berlabel kebutuhan (bukan identitas lintas kanal)."
              actions={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={(event) =>
                    openEvidence(
                      {
                        cardId: 'aud-needs',
                        title: 'Audience Conversation Needs',
                        originPage: 'Audience Insights',
                        runId,
                        denominatorLabel: '50 unique conversations',
                        records: OVERVIEW_EVIDENCE,
                      },
                      event.currentTarget,
                    )
                  }
                >
                  View Evidence
                </Button>
              }
            />
            <CardBody className="space-y-4">
              {AUDIENCE_NEED_ROWS.map((row) => (
                <div key={row.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                    <span className="font-medium text-text-primary">{row.needLabel}</span>
                    <span className="tabular-nums text-[12px] text-text-secondary">
                      {row.uniqueCount} unique ({row.sharePct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-bg-sunken">
                    <div
                      className="h-full rounded-full bg-accent-solid"
                      style={{ width: `${row.sharePct}%` }}
                    />
                  </div>
                  <p className="text-[12px] text-text-muted">&ldquo;{row.sampleQuote}&rdquo;</p>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-separator bg-bg-surface px-3.5 py-2.5 text-[12px]">
            <span className="text-text-secondary">
              Simulasi ketersediaan data transaksi (SEG-01):
            </span>
            <SegmentedControl
              ariaLabel="Transaction data mode"
              value={txConnected ? 'licensed' : 'daily'}
              options={[
                { value: 'daily', label: 'Daily units only' },
                { value: 'licensed', label: 'Licensed tx IDs connected' },
              ]}
              onChange={(v) => setTxConnected(v === 'licensed')}
              size="xs"
            />
          </div>

          {!txConnected ? (
            <Card>
              <CardBody className="flex flex-col items-start gap-2 p-6">
                <Lock className="size-5 text-text-muted" strokeWidth={1.5} />
                <h2 className="text-[15px] font-semibold text-text-primary">
                  Repeat-purchase segments unavailable
                </h2>
                <p className="max-w-[65ch] text-[13px] text-text-secondary text-pretty">
                  Data yang tersedia saat ini hanya volume unit harian tanpa ID pelanggan stabil. Sesuai SEG-01, segmen pembelian ulang dinonaktifkan sampai transaksi berizin terhubung.
                </p>
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardHeader
                title="Repeat-purchase cohorts (Licensed IDs)"
                subtitle="Diduping per ID pesanan & ID pelanggan stabil dalam satu sumber toko."
              />
              <div className="overflow-x-auto">
                <DataTable className="w-full border-collapse text-[13px]">
                  <thead className="bg-bg-surface text-text-secondary">
                    <tr className="h-9 border-b border-separator">
                      <th className="px-4 text-start font-medium">Segment</th>
                      <th className="px-4 text-end font-medium">Unique customers</th>
                      <th className="px-4 text-end font-medium">Orders</th>
                      <th className="px-4 text-end font-medium">Repeat share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {REPEAT_COHORTS.map((c) => (
                      <tr key={c.segment} className="h-11 border-b border-separator last:border-b-0">
                        <td className="px-4 font-medium text-text-primary">{c.segment}</td>
                        <td className="px-4 text-end tabular-nums text-text-primary">{c.uniqueCustomers}</td>
                        <td className="px-4 text-end tabular-nums text-text-secondary">{c.orders}</td>
                        <td className="px-4 text-end tabular-nums font-medium text-text-primary">{c.repeatRate}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
