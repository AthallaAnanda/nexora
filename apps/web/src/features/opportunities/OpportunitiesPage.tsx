import { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import {
  CATALOG_STATUS_META,
  INITIAL_OPPORTUNITIES,
  type CatalogMatchStatus,
  type OpportunityActionState,
  type OpportunityItem,
} from '@/features/opportunities/mockOpportunitiesData';
import { OpportunityMatrixCard } from '@/features/opportunities/OpportunityMatrixCard';

type FilterKey = 'all' | CatalogMatchStatus;

const ACTION_OPTIONS: OpportunityActionState[] = [
  'New',
  'Reviewing',
  'Testing',
  'Monitoring',
  'Dismissed',
];

export function OpportunitiesPage() {
  const { openEvidence, runId } = useShellOverlays();
  const [catalogFilter, setCatalogFilter] = useState<FilterKey>('all');
  const [bucketTab, setBucketTab] = useState<'ready' | 'monitor'>('ready');
  const [actionStates, setActionStates] = useState<Record<string, OpportunityActionState>>({});

  const filteredItems = useMemo(() => {
    if (catalogFilter === 'all') return INITIAL_OPPORTUNITIES;
    return INITIAL_OPPORTUNITIES.filter((item) => item.catalogStatus === catalogFilter);
  }, [catalogFilter]);

  const bucketItems = useMemo(() => {
    return filteredItems.filter((item) => item.bucket === bucketTab);
  }, [filteredItems, bucketTab]);

  const renderOpportunityCard = (item: OpportunityItem) => {
    const meta = CATALOG_STATUS_META[item.catalogStatus];
    const currentState = actionStates[item.id] ?? (item.bucket === 'ready' ? 'Reviewing' : 'Monitoring');

    return (
      <Card key={item.id}>
        <CardHeader
          title={item.title}
          subtitle={`${item.segment} · ${item.crossSourceCount} sources · Effort: ${item.effortLevel}`}
          actions={
            <>
              <Badge tone={meta.tone}>{meta.label}</Badge>
              {item.concentratedThread ? (
                <Badge tone="warning" icon={<AlertTriangle className="size-3" strokeWidth={1.5} />}>
                  1 thread spike
                </Badge>
              ) : null}
            </>
          }
        />
        <CardBody className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
            <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface px-3 py-2">
              <p className="text-text-muted">Demand</p>
              <p className="mt-0.5 tabular-nums text-[14px] font-semibold text-text-primary">
                {item.demandSharePct.toFixed(1)}%
              </p>
              <p className="text-[11px] text-text-muted">{item.demandDenominator}</p>
            </div>
            <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface px-3 py-2">
              <p className="text-text-muted">Satisfaction</p>
              <p className="mt-0.5 tabular-nums text-[14px] font-semibold text-text-primary">
                {item.satisfactionPct !== null ? `${item.satisfactionPct}%` : 'Insufficient Data'}
              </p>
              <p className="text-[11px] text-text-muted">{item.satisfactionDenominator}</p>
            </div>
            <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface px-3 py-2">
              <p className="text-text-muted">Supporting / Contradicting</p>
              <p className="mt-0.5 tabular-nums text-[14px] font-semibold text-text-primary">
                {item.supportingCount} / {item.contradictingCount}
              </p>
              <p className="text-[11px] text-text-muted">Evidence records linked</p>
            </div>
          </div>

          <p className="text-[13px] leading-[1.5] text-text-primary text-pretty">
            <span className="font-semibold">Suggested action:</span> {item.recommendedAction}.{' '}
            <span className="text-text-secondary">{item.rationale}</span>
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separator pt-3">
            <div className="flex items-center gap-2">
              <label htmlFor={`state-${item.id}`} className="text-[12px] text-text-muted">
                Status
              </label>
              <select
                id={`state-${item.id}`}
                value={currentState}
                onChange={(e) =>
                  setActionStates((prev) => ({
                    ...prev,
                    [item.id]: e.target.value as OpportunityActionState,
                  }))
                }
                className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-base sm:text-[12px] font-medium text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
              >
                {ACTION_OPTIONS.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={(event) =>
                openEvidence(
                  {
                    cardId: `opp-card-${item.id}`,
                    title: item.title,
                    originPage: 'Opportunity Discovery',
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
          </div>
        </CardBody>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-text-primary">
            Opportunity Discovery
          </h1>
          <p className="mt-1 text-[13px] text-text-secondary text-pretty">
            Diurutkan berdasarkan bukti independen lintas sumber, kecocokan SKU terkonfirmasi, lalu upaya uji terendah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="simulated">Simulated</Badge>
          <select
            aria-label="Filter by catalog connection status"
            value={catalogFilter}
            onChange={(e) => setCatalogFilter(e.target.value as FilterKey)}
            className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          >
            <option value="all">All catalog statuses</option>
            <option value="sku-matched">SKU matched</option>
            <option value="complete-no-match">Complete · no match</option>
            <option value="ambiguous-pair">Ambiguous pair</option>
            <option value="not-connected">Not connected</option>
          </select>
        </div>
      </div>

      <OpportunityMatrixCard items={filteredItems} />

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            ariaLabel="Opportunity lists"
            value={bucketTab}
            options={[
              {
                value: 'ready',
                label: `Ready to test (${filteredItems.filter((i) => i.bucket === 'ready').length})`,
              },
              {
                value: 'monitor',
                label: `Monitor list (${filteredItems.filter((i) => i.bucket === 'monitor').length})`,
              },
            ]}
            onChange={setBucketTab}
          />
          <span className="text-[12px] text-text-muted">
            Daftar peluang siap uji dipisahkan dari topik yang masih perlu pemantauan.
          </span>
        </div>

        <div className="space-y-3">
          {bucketItems.length === 0 ? (
            <Card>
              <CardBody className="text-[13px] text-text-muted">
                Tidak ada peluang yang cocok dengan filter status katalog ini.
              </CardBody>
            </Card>
          ) : (
            bucketItems.map(renderOpportunityCard)
          )}
        </div>
      </div>
    </div>
  );
}
