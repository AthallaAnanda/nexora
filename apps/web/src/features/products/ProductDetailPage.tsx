import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  Undo2,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds, OVERVIEW_EVIDENCE } from '@/features/overview/mockData';
import {
  formatIdr,
  INITIAL_MASTER_PRODUCTS,
  INITIAL_PRODUCT_LISTINGS,
  PRODUCT_BENCHMARK_ASPECTS,
  PRODUCT_FEEDBACK_BUCKETS,
  STORE_SUMMARIES,
} from '@/features/products/mockProductsData';
import { PRODUCT_DETAIL_TABS, type ProductDetailTabId } from '@/lib/navigation';
import { buildScopedPath } from '@/lib/scope';

const VALID_TABS = new Set<ProductDetailTabId>(PRODUCT_DETAIL_TABS.map((t) => t.id));

export function ProductDetailPage() {
  const { productId } = useParams<{ productId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { runId, openEvidence, openAskAi } = useShellOverlays();

  const rawTab = searchParams.get('tab') as ProductDetailTabId | null;
  const activeTab: ProductDetailTabId = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'overview';

  const [feedbackSubTab, setFeedbackSubTab] = useState<'summary' | 'reviews' | 'social'>('summary');
  const [bundleResolved, setBundleResolved] = useState(false);

  const product = useMemo(
    () =>
      INITIAL_MASTER_PRODUCTS.find((p) => p.productId === productId) ?? {
        productId: productId ?? 'unknown',
        name: productId ?? 'Product Detail',
        category: 'Catalog',
        unitsSold: 0,
        reviewCount: 0,
        avgRating: null,
        mentionCount: 0,
        negativeMentions: 0,
        storesMapped: 0,
        status: 'unmapped' as const,
        statusLabel: 'Unmapped',
        statusNote: 'Produk belum memiliki listing terpetakan.',
        evidenceIds: ['EV-SER-01'],
      },
    [productId],
  );

  const listings = useMemo(() => {
    const exact = INITIAL_PRODUCT_LISTINGS.filter((row) => row.productId === product.productId);
    // Show bundle comparison alongside M10 so CAT-11/CI-08 resolution is inspectable on both items
    if (product.productId === 'parfum-mini-10ml' || product.productId === 'parfum-bundle-2x10ml') {
      return INITIAL_PRODUCT_LISTINGS.filter((row) => row.productId.startsWith('parfum-'));
    }
    return exact;
  }, [product.productId]);

  const setActiveTab = (tabId: ProductDetailTabId) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tabId);
        return next;
      },
      { replace: true },
    );
  };

  const activeStoreFilter = searchParams.get('store');

  return (
    <div className="space-y-5">
      {/* Header */}
      <PageHeader>
        <div>
          <Link
            to={buildScopedPath('/products', searchParams)}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="size-3.5" strokeWidth={1.5} />
            <span>Back to Products</span>
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <PageTitle>
              {product.name}
            </PageTitle>
            <Badge tone="simulated">Simulated</Badge>
            {activeStoreFilter ? (
              <Badge tone="neutral">Store filter: {activeStoreFilter}</Badge>
            ) : null}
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
                  records: getEvidenceByIds(
                    product.evidenceIds.length > 0 ? product.evidenceIds : ['EV-SER-01'],
                  ),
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
      </PageHeader>

      {/* 6 required Product Detail tabs */}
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

      {/* Tab content */}
      {activeTab === 'overview' ? (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:gap-px bg-separator">
              <div className="bg-bg-page p-4">
                <p className="text-[12px] text-text-muted">Units sold</p>
                <p className="mt-1 tabular-nums text-[24px] font-semibold text-text-primary">
                  {product.unitsSold}
                </p>
                <p className="mt-1 text-[11px] text-text-muted">{product.storesMapped} stores mapped</p>
              </div>
              <div className="bg-bg-page p-4">
                <p className="text-[12px] text-text-muted">Average rating</p>
                <p className="mt-1 tabular-nums text-[24px] font-semibold text-text-primary">
                  {product.avgRating !== null ? product.avgRating.toFixed(1) : 'Unavailable'}
                </p>
                <p className="mt-1 text-[11px] text-text-muted">{product.reviewCount} verified reviews</p>
              </div>
              <div className="bg-bg-page p-4">
                <p className="text-[12px] text-text-muted">Social mentions</p>
                <p className="mt-1 tabular-nums text-[24px] font-semibold text-text-primary">
                  {product.mentionCount}
                </p>
                <p className="mt-1 text-[11px] text-text-muted">Separate denominator from units</p>
              </div>
              <div className="bg-bg-page p-4">
                <p className="text-[12px] text-text-muted">Negative mentions</p>
                <p className="mt-1 tabular-nums text-[24px] font-semibold text-danger-text">
                  {product.negativeMentions}
                </p>
                <p className="mt-1 text-[11px] text-text-muted">Click View Evidence for quotes</p>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Decision history"
              subtitle="Riwayat keputusan terhubung ke analysis run yang sama."
              actions={
                <Link to={buildScopedPath('/insights', searchParams)} className="nexora-link text-[12px] font-medium">
                  Open AI Insights &rarr; Decisions
                </Link>
              }
            />
            <CardBody className="text-[13px] text-text-secondary">
              <p>{product.statusNote}</p>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {activeTab === 'stores' ? (
        <Card>
          <CardHeader
            title="Store comparison"
            subtitle="Bandingkan performa produk ini di tiap toko dan buka ulasan per toko."
          />
          <div className="overflow-x-auto">
            <DataTable className="w-full min-w-[680px] border-collapse text-[13px]">
              <thead className="bg-bg-surface text-text-secondary">
                <tr className="h-9 border-b border-separator">
                  <th className="px-4 text-start font-medium">Store</th>
                  <th className="px-4 text-end font-medium">Units</th>
                  <th className="px-4 text-end font-medium">Rating</th>
                  <th className="px-4 text-start font-medium">Top complaint</th>
                  <th className="px-4 text-end font-medium">Reviews</th>
                </tr>
              </thead>
              <tbody>
                {STORE_SUMMARIES.map((store) => (
                  <tr key={store.storeId} className="h-[52px] border-b border-separator last:border-b-0">
                    <td className="px-4 font-medium text-text-primary">{store.name}</td>
                    <td className="px-4 text-end tabular-nums text-text-primary">{store.unitsSold}</td>
                    <td className="px-4 text-end tabular-nums text-text-primary">
                      {store.avgRating.toFixed(1)} ({store.reviewCount})
                    </td>
                    <td className="px-4 text-[12px] text-danger-text">{store.topComplaint}</td>
                    <td className="px-4 text-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(event) =>
                          openEvidence(
                            {
                              cardId: `store-reviews-${product.productId}-${store.storeId}`,
                              title: `${product.name} · ${store.name}`,
                              originPage: 'Product Detail · Stores',
                              runId,
                              denominatorLabel: `${store.reviewCount} reviews`,
                              records: OVERVIEW_EVIDENCE.filter(
                                (r) => r.source === store.platform,
                              ),
                            },
                            event.currentTarget,
                          )
                        }
                      >
                        View reviews
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        </Card>
      ) : null}

      {activeTab === 'listings' ? (
        <div className="space-y-4">
          {bundleResolved ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-positive-border bg-positive-subtle px-3.5 py-2.5 text-[12px] text-positive-text">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0" strokeWidth={1.5} />
                <span className="font-semibold">Mapping revision saved</span>
                <span className="inline-flex items-center gap-1 text-text-primary">
                  <RefreshCw className="size-3.5" strokeWidth={1.5} />
                  <span>L-C dipisahkan sebagai bundel 2 × 10 ml. Re-analysis job queued.</span>
                </span>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setBundleResolved(false)}>
                <Undo2 className="size-3.5" strokeWidth={1.5} />
                <span>Undo correction</span>
              </Button>
            </div>
          ) : listings.some((l) => l.mappingStatus === 'ambiguous') ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-warning-border bg-warning-subtle px-3.5 py-2.5 text-[12px] text-warning-text">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0" strokeWidth={1.5} />
                <span>
                  Ketidakcocokan ukuran terdeteksi (<span className="font-mono">L-C</span> bundel 2 × 10 ml vs satuan 10 ml). Peringkat harga per ml ditahan sampai dikoreksi (CAT-11, CI-08).
                </span>
              </div>
            </div>
          ) : null}

          <Card>
            <CardHeader
              title="Store listings & SKU mapping"
              subtitle="Bandingkan unit, ukuran, judul, atribut, dan status pemetaan SKU antar toko."
            />
            {listings.length === 0 ? (
              <CardBody className="text-[13px] text-text-muted">
                Belum ada listing terhubung untuk produk ini.
              </CardBody>
            ) : (
              <div className="overflow-x-auto">
                <DataTable className="w-full min-w-[820px] border-collapse text-[13px]">
                  <thead className="bg-bg-surface text-text-secondary">
                    <tr className="h-9 border-b border-separator">
                      <th className="px-4 text-start font-medium">Listing &amp; Title</th>
                      <th className="px-4 text-start font-medium">SKU / Variant</th>
                      <th className="px-4 text-end font-medium">Price</th>
                      <th className="px-4 text-end font-medium">Price / ml</th>
                      <th className="px-4 text-start font-medium">Status</th>
                      <th className="px-4 text-end font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listings.map((row) => {
                      const isAmbiguous = row.mappingStatus === 'ambiguous' && !bundleResolved;
                      const effectiveVolume =
                        row.listingCode === 'L-C' && bundleResolved ? 20 : row.volumeMl;
                      const pricePerMl =
                        effectiveVolume && !isAmbiguous
                          ? formatIdr(Math.round(row.priceIdr / effectiveVolume))
                          : null;

                      return (
                        <tr key={row.id} className="border-b border-separator last:border-b-0">
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] font-medium text-text-muted">
                                {row.listingCode}
                              </span>
                              <span className="font-medium text-text-primary">{row.listingTitle}</span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-text-muted">{row.storeName}</p>
                            {row.titleCheckNote ? (
                              <p className="mt-1 text-[11px] text-warning-text">{row.titleCheckNote}</p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span className="block font-mono text-[12px] text-text-primary">{row.sku}</span>
                            <span className="block text-[11px] text-text-muted">{row.variantLabel}</span>
                          </td>
                          <td className="px-4 py-3 text-end align-top tabular-nums text-text-primary">
                            {formatIdr(row.priceIdr)}
                          </td>
                          <td className="px-4 py-3 text-end align-top tabular-nums">
                            {pricePerMl ? (
                              <span className="text-text-primary">{pricePerMl}/ml</span>
                            ) : (
                              <span className="text-[11px] text-warning-text">Blocked</span>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top">
                            {isAmbiguous ? (
                              <Badge tone="warning">SKU ambiguous</Badge>
                            ) : row.listingCode === 'L-C' && bundleResolved ? (
                              <Badge tone="positive">Separate bundle</Badge>
                            ) : (
                              <Badge tone="positive">Matched</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3 text-end align-top">
                            {isAmbiguous ? (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => setBundleResolved(true)}
                              >
                                Confirm as bundle
                              </Button>
                            ) : (
                              <span className="text-[12px] text-text-muted">Verified</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </DataTable>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {activeTab === 'feedback' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              ariaLabel="Feedback source filter"
              value={feedbackSubTab}
              options={[
                { value: 'summary', label: 'Summary' },
                { value: 'reviews', label: 'Reviews' },
                { value: 'social', label: 'Social' },
              ]}
              onChange={setFeedbackSubTab}
            />
            <span className="text-[12px] text-text-muted">
              Komentar &ldquo;mau retur&rdquo; tidak dihitung sebagai retur aktual (COM-13).
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PRODUCT_FEEDBACK_BUCKETS.map((bucket) => (
              <Card key={bucket.id}>
                <CardHeader
                  title={bucket.label}
                  subtitle={`Dipisahkan menurut maksud pelanggan (COM-12) · tab ${feedbackSubTab}`}
                  actions={<Badge tone={bucket.tone}>{bucket.count} mentions</Badge>}
                />
                <CardBody className="space-y-2 text-[13px] text-text-secondary">
                  {bucket.examples.map((quote) => (
                    <p
                      key={quote}
                      className="rounded-[var(--radius-control)] border border-separator bg-bg-surface px-3 py-2 text-text-primary text-pretty"
                    >
                      &ldquo;{quote}&rdquo;
                    </p>
                  ))}
                </CardBody>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {activeTab === 'benchmark' ? (
        <Card>
          <CardHeader
            title="Aspect benchmark vs category peer"
            subtitle="Fixture Parfum Mini (100 ulasan sendiri vs 100 ulasan pembanding terpisah). Volume penjualan kompetitor di luar cakupan MVP."
          />
          <div className="overflow-x-auto">
            <DataTable className="w-full min-w-[740px] border-collapse text-[13px]">
              <thead className="bg-bg-surface text-text-secondary">
                <tr className="h-9 border-b border-separator">
                  <th className="px-4 text-start font-medium">Aspect</th>
                  <th className="px-4 text-end font-medium">Pos / Neu / Neg</th>
                  <th className="px-4 text-end font-medium">Own Sat.</th>
                  <th className="px-4 text-end font-medium">Peer Sat.</th>
                  <th className="px-4 text-end font-medium">Diff</th>
                  <th className="px-4 text-end font-medium">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {PRODUCT_BENCHMARK_ASPECTS.map((row) => (
                  <tr key={row.aspect} className="h-[52px] border-b border-separator last:border-b-0">
                    <td className="px-4">
                      <span className="block font-medium text-text-primary">{row.aspect}</span>
                      <span className="block text-[11px] text-text-muted">{row.sampleNote}</span>
                    </td>
                    <td className="px-4 text-end tabular-nums text-text-secondary">
                      {row.positive} / {row.neutral} / {row.negative}
                    </td>
                    <td className="px-4 text-end tabular-nums font-medium text-text-primary">
                      {row.ownSatisfactionPct}%
                    </td>
                    <td className="px-4 text-end tabular-nums text-text-secondary">
                      {row.competitorSatisfactionPct}%
                    </td>
                    <td className="px-4 text-end">
                      <Badge tone={row.diffPp <= -10 ? 'danger' : 'warning'}>
                        {row.diffPp} pp
                      </Badge>
                    </td>
                    <td className="px-4 text-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(event) =>
                          openEvidence(
                            {
                              cardId: `bench-${row.aspect}`,
                              title: `Benchmark · ${row.aspect}`,
                              originPage: 'Product Detail · Benchmark',
                              runId,
                              denominatorLabel: `${row.mentioned} own aspect reviews vs 100 peer reviews`,
                              records: OVERVIEW_EVIDENCE,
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
      ) : null}

      {activeTab === 'ai-insights' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader title="Observation" subtitle={`Sample tied to ${runId}`} />
            <CardBody className="text-[13px] leading-[1.5] text-text-primary text-pretty">
              Aspek <span className="font-medium">Ukuran</span> paling banyak dibahas (60 ulasan, kepuasan 80%),{' '}
              <span className="font-medium">Tutup</span> paling banyak dikeluhkan (12 negatif), dan{' '}
              <span className="font-medium">Harga</span> memiliki selisih terburuk terhadap pembanding (−25 pp).
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Hypothesis" subtitle="Needs human verification" />
            <CardBody className="text-[13px] leading-[1.5] text-text-secondary text-pretty">
              Pertanyaan berulang tentang ukuran 10 ml pada Toko B dapat turun jika ukuran dicantumkan langsung pada judul listing, tanpa perlu menambah SKU baru.
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Suggested Test" subtitle="Evaluation indicator: size questions share" />
            <CardBody className="space-y-3 text-[13px] leading-[1.5] text-text-secondary">
              <p className="text-pretty">
                Bandingkan rasio pertanyaan ukuran di Toko B selama periode sama panjang sebelum dan sesudah pembaruan judul (target evaluasi: 20% &rarr; 10%).
              </p>
              <Button variant="primary" size="sm" onClick={openAskAi}>
                Open Ask AI
              </Button>
            </CardBody>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
