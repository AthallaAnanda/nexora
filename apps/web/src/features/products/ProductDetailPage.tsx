import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds, PRIORITY_PRODUCTS } from '@/features/overview/mockData';
import { PRODUCT_DETAIL_TABS, type ProductDetailTabId } from '@/lib/navigation';
import { buildScopedPath } from '@/lib/scope';

export function ProductDetailPage() {
  const { productId } = useParams<{ productId: string }>();
  const [searchParams] = useSearchParams();
  const { runId, openEvidence, openAskAi } = useShellOverlays();
  const [activeTab, setActiveTab] = useState<ProductDetailTabId>('overview');

  const product = PRIORITY_PRODUCTS.find((p) => p.productId === productId) ?? {
    productId: productId ?? 'unknown',
    name: productId ?? 'Product Detail',
    category: 'Catalog',
    unitsSold: 0,
    reviewCount: 0,
    avgRating: 0,
    mentionCount: 0,
    negativeMentions: 0,
    topTheme: 'Insufficient Data',
    status: 'needs-review' as const,
    statusLabel: 'Needs review',
    evidenceIds: ['EV-SER-01'],
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to={buildScopedPath('/products', searchParams)}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="size-3.5" strokeWidth={1.5} />
            <span>Back to Products</span>
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-text-primary">
              {product.name}
            </h1>
            <Badge tone="simulated">Simulated</Badge>
          </div>
          <p className="mt-0.5 text-[12px] text-text-muted">
            {product.category} &middot; <span className="font-mono">{product.productId}</span> &middot;{' '}
            <span className="font-mono">{runId}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={(event) =>
              openEvidence(
                {
                  cardId: `detail-${product.productId}-${activeTab}`,
                  title: `${product.name} · ${activeTab}`,
                  originPage: 'Product Detail',
                  runId,
                  denominatorLabel: `${product.unitsSold} units · ${product.reviewCount} reviews · ${product.mentionCount} mentions`,
                  records: getEvidenceByIds(product.evidenceIds),
                },
                event.currentTarget,
              )
            }
          >
            View Evidence
          </Button>
          <Button variant="primary" size="sm" onClick={openAskAi}>
            Ask AI
          </Button>
        </div>
      </div>

      {/* 6 required Product Detail tabs (underline indicator per DESIGN.md §2.4) */}
      <div className="overflow-x-auto border-b border-separator">
        <div role="tablist" aria-label="Product detail sections" className="flex items-center gap-5">
          {PRODUCT_DETAIL_TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={[
                  'shrink-0 border-b-2 pb-2.5 text-[13px] transition-colors cursor-pointer whitespace-nowrap',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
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

      <Card>
        <CardHeader
          title={`Tab: ${PRODUCT_DETAIL_TABS.find((t) => t.id === activeTab)?.label ?? activeTab}`}
          subtitle="Filter toko dan periode terbawa dari URL halaman sebelumnya."
        />
        <CardBody className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
          <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface p-3">
            <p className="text-[12px] text-text-muted">Units sold</p>
            <p className="mt-1 tabular-nums text-[20px] font-semibold text-text-primary">
              {product.unitsSold}
            </p>
          </div>
          <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface p-3">
            <p className="text-[12px] text-text-muted">Average rating</p>
            <p className="mt-1 tabular-nums text-[20px] font-semibold text-text-primary">
              {product.avgRating > 0 ? `${product.avgRating.toFixed(1)} (${product.reviewCount})` : 'Insufficient Data'}
            </p>
          </div>
          <div className="rounded-[var(--radius-control)] border border-separator bg-bg-surface p-3">
            <p className="text-[12px] text-text-muted">Negative mentions</p>
            <p className="mt-1 tabular-nums text-[20px] font-semibold text-danger-text">
              {product.negativeMentions} / {product.mentionCount}
            </p>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
