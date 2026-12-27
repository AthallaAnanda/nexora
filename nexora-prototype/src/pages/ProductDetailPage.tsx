import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  GitBranch,
  Layers,
  MessageSquare,
  Package,
  Plus,
  RotateCcw,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  WalboxBadge,
  WalboxFilterPill,
  WalboxSectionHeader,
  WalboxSelect,
  WalboxStatusPill,
  WalboxTabBar,
} from '../components/WalboxPrimitives';
import {
  inferPlatformFromText,
  PlatformLogo,
  ProductThumb,
} from '../components/BrandAssets';
import type {
  CatalogItem,
  CommerceSkuMonitor,
  CompetitorRecord,
  ConversationItem,
  DecisionPrefill,
  DecisionRecord,
  LiveMentionItem,
  MappingStatus,
  NavFocus,
  Opportunity,
  PlatformId,
  RouteId,
} from '../data/types';

export interface ProductDetailPageProps {
  item: CatalogItem;
  allCatalog: CatalogItem[];
  perf: CommerceSkuMonitor | null;
  competitors: CompetitorRecord[];
  opportunities: Opportunity[];
  decisions: DecisionRecord[];
  liveMentions: LiveMentionItem[];
  conversations: ConversationItem[];
  onBack: () => void;
  onNavigate: (route: RouteId, focus?: NavFocus) => void;
  onLogDecision: (prefill: DecisionPrefill) => void;
  onUpdateMapping: (id: string, status: MappingStatus, note: string) => void;
  onUpdateCatalogItem: (id: string, patch: Partial<CatalogItem>) => void;
  onDeleteCatalogItem: (id: string) => void;
  onSendMentionToInbox?: (mention: LiveMentionItem) => void;
}

type DetailTab = 'overview' | 'skus' | 'voices' | 'settings';

function mappingDotColor(status: MappingStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'var(--status-success)';
    case 'Ambiguous':
      return 'var(--status-warning)';
    case 'Unmapped':
      return 'var(--status-danger)';
    case 'Bundle Excluded':
      return 'var(--project-violet)';
  }
}

function cleanSeparators(value: string): string {
  return value.replace(/\s*·\s*/g, ', ');
}

function formatIdr(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function formatCompactIdr(amount: number): string {
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    return `Rp ${Number.isInteger(m) ? m : m.toFixed(2).replace(/\.?0+$/, '')}jt`;
  }
  if (amount >= 1_000) {
    return `Rp ${Math.round(amount / 1_000)}k`;
  }
  return formatIdr(amount);
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  item,
  allCatalog,
  perf,
  competitors,
  opportunities,
  decisions,
  liveMentions,
  conversations,
  onBack,
  onNavigate,
  onLogDecision,
  onUpdateMapping,
  onUpdateCatalogItem,
  onDeleteCatalogItem,
  onSendMentionToInbox,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [selectedSkuId, setSelectedSkuId] = useState<string>('all');
  const [governanceSkuId, setGovernanceSkuId] = useState<string>(item.id);
  const [voiceChannelFilter, setVoiceChannelFilter] = useState<'all' | 'reviews' | 'social'>('all');
  const [voiceSignalFilter, setVoiceSignalFilter] = useState<'all' | 'negative' | 'positive'>('all');

  const productKeyword = item.parentProduct.toLowerCase().split(' ')[0] ?? '';
  const skuPrefix = item.sku.toLowerCase().slice(0, 6);

  // Level 2: All Master SKUs (variants) under this Parent Product
  const variants = useMemo(() => {
    return allCatalog.filter(
      (c) =>
        c.id === item.id ||
        c.parentProduct.toLowerCase() === item.parentProduct.toLowerCase()
    );
  }, [allCatalog, item]);

  const totalStoreListings = useMemo(
    () => variants.reduce((sum, v) => sum + (v.storeListings?.length ?? 1), 0),
    [variants]
  );

  const activeVariant = useMemo(
    () =>
      selectedSkuId === 'all'
        ? null
        : variants.find((v) => v.id === selectedSkuId) ?? null,
    [variants, selectedSkuId]
  );

  const governanceTarget = useMemo(
    () => variants.find((v) => v.id === governanceSkuId) ?? item,
    [variants, governanceSkuId, item]
  );

  const [mappingStatus, setMappingStatus] = useState<MappingStatus>(item.mappingStatus);
  const [mappingNote, setMappingNote] = useState('');

  // Settings form state
  const [editName, setEditName] = useState(item.parentProduct);
  const [editVariant, setEditVariant] = useState(item.variant);
  const [editCategory, setEditCategory] = useState(item.category);
  const [editSku, setEditSku] = useState(item.sku);
  const [editActive, setEditActive] = useState(item.listingActive);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const linkedOpportunities = useMemo(() => {
    return opportunities
      .filter(
        (o) =>
          o.linkedProduct.toLowerCase().includes(productKeyword) ||
          o.title.toLowerCase().includes(productKeyword) ||
          o.category.toLowerCase() === item.category.toLowerCase()
      )
      .slice(0, 3);
  }, [opportunities, productKeyword, item.category]);

  const linkedDecisions = useMemo(() => {
    return decisions.filter(
      (d) =>
        d.title.toLowerCase().includes(productKeyword) ||
        d.action.toLowerCase().includes(productKeyword) ||
        (item.sku !== 'UNMAPPED' && d.title.toLowerCase().includes(skuPrefix))
    );
  }, [decisions, productKeyword, skuPrefix, item.sku]);

  const matchedCompetitors = useMemo(() => {
    const rows: {
      competitorName: string;
      productId: string;
      productName: string;
      platform: 'shopee' | 'tiktok_shop' | 'tokopedia';
      priceIdr: number;
      directMatch: boolean;
    }[] = [];

    for (const comp of competitors) {
      for (const p of comp.products) {
        const directMatch =
          Boolean(
            p.comparedToProduct &&
              p.comparedToProduct.toLowerCase().includes(productKeyword)
          ) || p.name.toLowerCase().includes(productKeyword);
        const sameCategory = comp.category.toLowerCase() === item.category.toLowerCase();
        if (directMatch || sameCategory) {
          rows.push({
            competitorName: comp.name,
            productId: p.id,
            productName: p.name,
            platform: p.platform,
            priceIdr: p.priceIdr,
            directMatch,
          });
        }
      }
    }
    return rows.sort((a, b) => Number(b.directMatch) - Number(a.directMatch)).slice(0, 3);
  }, [competitors, productKeyword, item.category]);

  const unifiedVoices = useMemo(() => {
    const reviews = (perf?.recentReviews ?? []).map((r) => ({
      id: `rev-${r.id}`,
      kind: 'reviews' as const,
      platform: inferPlatformFromText(r.storeName) ?? ('shopee' as PlatformId),
      channelLabel: r.storeName,
      author: r.author,
      time: r.time,
      text: r.text,
      rating: r.rating,
      sentiment: r.rating <= 3 ? ('negative' as const) : ('positive' as const),
      tag: `${r.rating}★ Verified buyer`,
      rawMention: undefined as LiveMentionItem | undefined,
    }));

    const mentions = liveMentions
      .filter(
        (m) =>
          (m.linkedSku && item.sku !== 'UNMAPPED' && m.linkedSku === item.sku) ||
          m.text.toLowerCase().includes(productKeyword) ||
          m.matchedUnit.toLowerCase().includes(productKeyword)
      )
      .map((m) => ({
        id: `men-${m.id}`,
        kind: 'social' as const,
        platform: m.platform,
        channelLabel: `${m.contentType} · ${m.sourceKind}`,
        author: m.authorHandle,
        time: m.publishedAgo,
        text: m.text,
        rating: m.metrics.rating,
        sentiment:
          m.signalTag === 'Product Issue' ? ('negative' as const) : ('positive' as const),
        tag: m.signalTag,
        rawMention: m,
      }));

    const convs = conversations
      .filter(
        (c) =>
          (item.sku !== 'UNMAPPED' && c.candidateSku === item.sku) ||
          c.quote.toLowerCase().includes(productKeyword)
      )
      .map((c) => ({
        id: `conv-${c.id}`,
        kind: 'social' as const,
        platform: inferPlatformFromText(c.source) ?? ('tiktok' as PlatformId),
        channelLabel: `Inbox · ${c.source}`,
        author: c.evidenceId,
        time: c.timestamp,
        text: c.quote,
        rating: undefined,
        sentiment:
          c.intent === 'Service / Order Issue' ? ('negative' as const) : ('positive' as const),
        tag: c.intent,
        rawMention: undefined as LiveMentionItem | undefined,
      }));

    return [...reviews, ...mentions, ...convs];
  }, [perf, liveMentions, conversations, item.sku, productKeyword]);

  const filteredVoices = useMemo(
    () =>
      unifiedVoices.filter((v) => {
        if (voiceChannelFilter !== 'all' && v.kind !== voiceChannelFilter) return false;
        if (voiceSignalFilter !== 'all' && v.sentiment !== voiceSignalFilter) return false;
        return true;
      }),
    [unifiedVoices, voiceChannelFilter, voiceSignalFilter]
  );

  const handleSaveMapping = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMapping(
      governanceTarget.id,
      mappingStatus,
      mappingNote.trim() ||
        `Updated ${governanceTarget.sku} mapping to ${mappingStatus} from Product Detail.`
    );
    setMappingNote('');
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCatalogItem(item.id, {
      parentProduct: editName.trim() || item.parentProduct,
      variant: editVariant.trim() || item.variant,
      category: editCategory.trim() || item.category,
      sku: editSku.trim() || item.sku,
      listingActive: editActive,
    });
  };

  const openDecisionForProduct = (customTitle?: string, customAction?: string) => {
    onLogDecision({
      title: customTitle ?? `Commercial action for ${item.parentProduct}`,
      action:
        customAction ??
        `Adjust listing, pricing, or packaging for ${item.parentProduct} (${activeVariant?.sku ?? item.sku}) based on verified customer drivers.`,
      indicator: perf
        ? `Average rating (${perf.avgRating.toFixed(1)}★) & 7d units (${perf.unitsSold})`
        : `Catalog mapping & conversion for ${item.sku}`,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Walbox Breadcrumb */}
      <div className="flex items-center gap-2 text-small">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-small text-fg-2 hover:text-fg cursor-pointer transition-colors"
        >
          <ArrowLeft size={14} strokeWidth={1.8} />
          <span>Products & Stores</span>
        </button>
        <span className="text-fg-3">/</span>
        <span className="text-fg font-medium truncate">{item.parentProduct}</span>
      </div>

      {/* 2. Clean Hero Header (44px thumb, 1 status pill, concise 2-part subtitle) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ProductThumb
            nameOrSku={`${item.parentProduct} ${item.sku}`}
            alt={item.parentProduct}
            size={44}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                className="text-display font-semibold m-0 text-fg truncate"
                style={{ lineHeight: '28px' }}
              >
                {item.parentProduct}
              </h1>
              <WalboxStatusPill
                label={item.mappingStatus}
                dotColor={mappingDotColor(item.mappingStatus)}
              />
            </div>
            <p className="m-0 mt-1 text-small text-fg-2 truncate">
              {activeVariant
                ? `${activeVariant.sku} · ${cleanSeparators(activeVariant.variant)}`
                : `${item.category} · ${variants.length} ${
                    variants.length === 1 ? 'SKU' : 'SKUs'
                  } · ${totalStoreListings} store ${
                    totalStoreListings === 1 ? 'listing' : 'listings'
                  }`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn" onClick={() => onNavigate('ai-analyst')}>
            <Sparkles size={14} strokeWidth={1.8} />
            <span>Ask AI</span>
          </button>
          <button type="button" className="primary" onClick={() => openDecisionForProduct()}>
            <Plus size={15} />
            <span>Log decision</span>
          </button>
        </div>
      </div>

      {/* 3. Streamlined 4-Tab Bar + SKU Variant Switcher */}
      <div
        className="w-full flex flex-wrap items-center justify-between gap-3"
        style={{ borderBottom: '1px solid var(--border-default)' }}
      >
        <div style={{ marginBottom: '-1px' }}>
          <WalboxTabBar<DetailTab>
            ariaLabel="Product detail sections"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { id: 'overview', label: 'Overview' },
              { id: 'skus', label: 'SKUs & Listings', count: variants.length },
              { id: 'voices', label: 'Voices & Reviews', count: unifiedVoices.length },
              { id: 'settings', label: 'Settings' },
            ]}
          />
        </div>
        {variants.length > 1 && (
          <div className="pb-2">
            <WalboxFilterPill
              label="Variant"
              value={selectedSkuId}
              defaultValue="all"
              options={[
                { value: 'all', label: `All SKUs (${variants.length})` },
                ...variants.map((v) => ({
                  value: v.id,
                  label: `${v.sku} · ${cleanSeparators(v.variant)}`,
                  dotColor: mappingDotColor(v.mappingStatus),
                })),
              ]}
              onChange={(next) => {
                setSelectedSkuId(next);
                if (next !== 'all') {
                  const found = variants.find((v) => v.id === next);
                  if (found) {
                    setGovernanceSkuId(found.id);
                    setMappingStatus(found.mappingStatus);
                  }
                }
              }}
            />
          </div>
        )}
      </div>

      {/* ==================== TAB 1: OVERVIEW (1:1 Walbox Project Detail) ==================== */}
      {activeTab === 'overview' && (() => {
        const visibleVariants = activeVariant ? [activeVariant] : variants;
        const scopedListingsCount = visibleVariants.reduce(
          (sum, v) => sum + (v.storeListings?.length ?? 1),
          0
        );
        const activeVariantStores = activeVariant
          ? new Set(
              activeVariant.storeListings && activeVariant.storeListings.length > 0
                ? activeVariant.storeListings.map((s) => s.storeName.toLowerCase())
                : [activeVariant.store.toLowerCase()]
            )
          : null;
        const scopedStoreBreakdown = perf
          ? activeVariantStores
            ? perf.storeBreakdown.filter((sb) =>
                activeVariantStores.has(sb.storeName.toLowerCase())
              )
            : perf.storeBreakdown
          : [];
        const scopedUnitsSold = perf
          ? activeVariant
            ? scopedStoreBreakdown.reduce((sum, sb) => sum + sb.unitsSold, 0) ||
              Math.round(perf.unitsSold / Math.max(1, variants.length))
            : perf.unitsSold
          : null;

        const topNegDriver = perf?.ratingDrivers?.find((d) => d.impactStars < 0) ?? null;
        const topPosDriver = perf?.ratingDrivers?.find((d) => d.impactStars > 0) ?? null;
        const pct5 = perf?.ratingBreakdown.find((r) => r.stars === 5)?.pct ?? 0;
        const pct4 = perf?.ratingBreakdown.find((r) => r.stars === 4)?.pct ?? 0;
        const pct3 = perf?.ratingBreakdown.find((r) => r.stars === 3)?.pct ?? 0;
        const pctLow =
          (perf?.ratingBreakdown.find((r) => r.stars === 2)?.pct ?? 0) +
          (perf?.ratingBreakdown.find((r) => r.stars === 1)?.pct ?? 0);

        const storeNames = Array.from(
          new Set(
            visibleVariants.flatMap((v) =>
              v.storeListings && v.storeListings.length > 0
                ? v.storeListings.map((s) =>
                    s.storeName.replace(/ Official Store| Flagship| Indonesia/g, '')
                  )
                : [v.store.replace(/ Official Store| Flagship| Indonesia/g, '')]
            )
          )
        );
        const channelListText =
          storeNames.length > 1
            ? `${storeNames.slice(0, -1).join(', ')} and ${storeNames[storeNames.length - 1]}`
            : storeNames[0] ?? 'connected storefronts';

        const summaryCopy = perf
          ? `${item.category} product distributed on ${channelListText}.${
              topPosDriver && topNegDriver
                ? ` Buyers praise ${topPosDriver.aspect.toLowerCase()}, while ${topNegDriver.aspect.toLowerCase()} is the primary source of negative reviews.`
                : topPosDriver
                ? ` Buyers consistently highlight ${topPosDriver.aspect.toLowerCase()} across verified reviews.`
                : ''
            }`
          : `${item.category} product tracked on ${channelListText}. Connect a sales feed to unlock 7-day volume, rating, and return-driver tracking.`;

        return (
          <div className="nx-detail-split">
            {/* LEFT COLUMN (1fr): 3 Calm Walbox Panels */}
            <div className="flex flex-col gap-4 min-w-0">
              {/* 1. About this product + 4 quiet subtle stat tiles (1:1 Walbox) */}
              <section className="panel flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-subtitle font-medium m-0 text-fg">About this product</h2>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => setActiveTab('settings')}
                  >
                    Edit
                  </button>
                </div>

                <p
                  className="m-0 text-small text-fg-2 leading-relaxed"
                  style={{ maxWidth: '64ch' }}
                >
                  {summaryCopy}
                </p>

                <div className="nx-stat-strip-4">
                  <div
                    className="bg-subtle p-3.5 flex flex-col gap-0.5"
                    style={{ borderRadius: '10px' }}
                  >
                    <div className="text-caption text-fg-2">Units sold (7d)</div>
                    <div className="text-body font-medium text-fg mt-0.5 tnum">
                      {scopedUnitsSold !== null ? scopedUnitsSold.toLocaleString() : '—'}
                    </div>
                    <div className="text-micro text-fg-success tnum">
                      {perf ? `+${perf.unitsDeltaPct}% vs last week` : 'No sales feed'}
                    </div>
                  </div>

                  <div
                    className="bg-subtle p-3.5 flex flex-col gap-0.5"
                    style={{ borderRadius: '10px' }}
                  >
                    <div className="text-caption text-fg-2">Average rating</div>
                    <div className="text-body font-medium text-fg mt-0.5 tnum inline-flex items-center gap-1">
                      {perf ? (
                        <>
                          <span>{perf.avgRating.toFixed(1)}</span>
                          <Star
                            size={12}
                            fill="var(--status-warning)"
                            style={{ color: 'var(--status-warning)' }}
                          />
                        </>
                      ) : (
                        '—'
                      )}
                    </div>
                    <div className="text-micro text-fg-2 tnum">
                      {perf
                        ? `${perf.totalReviews.toLocaleString()} verified reviews`
                        : 'No reviews yet'}
                    </div>
                  </div>

                  <div
                    className="bg-subtle p-3.5 flex flex-col gap-0.5"
                    style={{ borderRadius: '10px' }}
                  >
                    <div className="text-caption text-fg-2">Return rate</div>
                    <div className="text-body font-medium text-fg mt-0.5 tnum">
                      {perf ? `${perf.returnRatePct.toFixed(1)}%` : '—'}
                    </div>
                    <div
                      className={`text-micro tnum ${
                        perf && perf.flaggedIssues > 0 ? 'text-fg-danger' : 'text-fg-2'
                      }`}
                    >
                      {perf
                        ? perf.flaggedIssues > 0
                          ? `${perf.flaggedIssues} flagged issues`
                          : 'Within target'
                        : 'No return data'}
                    </div>
                  </div>

                  <div
                    className="bg-subtle p-3.5 flex flex-col gap-0.5"
                    style={{ borderRadius: '10px' }}
                  >
                    <div className="text-caption text-fg-2">Catalog</div>
                    <div className="text-body font-medium text-fg mt-0.5 tnum">
                      {visibleVariants.length} {visibleVariants.length === 1 ? 'SKU' : 'SKUs'}
                    </div>
                    <div className="text-micro text-fg-2 tnum">
                      {scopedListingsCount} store{' '}
                      {scopedListingsCount === 1 ? 'listing' : 'listings'}
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. Variants & SKUs (1:1 Walbox Table) */}
              <section className="panel overflow-hidden" style={{ padding: 0 }}>
                <div
                  className="flex items-center justify-between gap-2"
                  style={{ padding: '18px 18px 12px' }}
                >
                  <div className="flex items-center gap-2">
                    <h2 className="text-subtitle font-medium m-0 text-fg">Variants & SKUs</h2>
                    <WalboxBadge tone="neutral">{visibleVariants.length}</WalboxBadge>
                  </div>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => setActiveTab('skus')}
                  >
                    <span>Manage listings</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>

                <div className="nx-table-wrap">
                  <table className="nx-table nx-cat-table">
                    <thead>
                      <tr>
                        <th style={{ paddingInlineStart: '18px' }}>Master SKU</th>
                        <th>Channels</th>
                        <th style={{ textAlign: 'end' }}>Price</th>
                        <th style={{ textAlign: 'end', paddingInlineEnd: '18px' }}>Mapping</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleVariants.map((v) => {
                        const aliases = v.storeListings ?? [];
                        const platforms = Array.from(
                          new Set(
                            aliases.length > 0
                              ? aliases.map((a) => a.platform)
                              : [inferPlatformFromText(v.store) ?? 'shopee']
                          )
                        );
                        const prices = aliases.map((a) => a.priceIdr).filter((p) => p > 0);
                        const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
                        const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
                        const hasSpread = maxPrice > minPrice && minPrice > 0;
                        const spreadPct = hasSpread
                          ? Math.round(((maxPrice - minPrice) / minPrice) * 100)
                          : 0;

                        return (
                          <tr
                            key={v.id}
                            className="nx-cat-row"
                            onClick={() => {
                              setGovernanceSkuId(v.id);
                              setMappingStatus(v.mappingStatus);
                              setActiveTab('skus');
                            }}
                          >
                            <td style={{ paddingInlineStart: '18px' }}>
                              <div className="text-small font-medium text-fg tnum">
                                {v.sku === 'UNMAPPED' ? 'Unmapped SKU' : v.sku}
                              </div>
                              <div className="text-caption text-fg-3 mt-0.5 truncate">
                                {cleanSeparators(v.variant)}
                              </div>
                            </td>
                            <td className="whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <span className="inline-flex items-center gap-1">
                                  {platforms.slice(0, 3).map((p) => (
                                    <PlatformLogo key={p} platform={p} size="xs" />
                                  ))}
                                </span>
                                <span className="text-caption text-fg-2 tnum">
                                  {aliases.length || 1}{' '}
                                  {(aliases.length || 1) === 1 ? 'store' : 'stores'}
                                </span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap tnum" style={{ textAlign: 'end' }}>
                              <div className="text-small font-medium text-fg">
                                {minPrice > 0
                                  ? hasSpread
                                    ? `${formatIdr(minPrice)} – ${maxPrice.toLocaleString('id-ID')}`
                                    : formatIdr(minPrice)
                                  : '—'}
                              </div>
                              {hasSpread && (
                                <div className="text-micro text-fg-3 mt-0.5">
                                  +{spreadPct}% platform spread
                                </div>
                              )}
                            </td>
                            <td
                              className="whitespace-nowrap"
                              style={{ textAlign: 'end', paddingInlineEnd: '18px' }}
                            >
                              <WalboxStatusPill
                                label={v.mappingStatus}
                                dotColor={mappingDotColor(v.mappingStatus)}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 3. Opportunities & Decisions (1:1 Walbox Milestones card style) */}
              <section className="panel flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-subtitle font-medium m-0 text-fg">
                      Opportunities & decisions
                    </h2>
                    <WalboxBadge tone="neutral">
                      {linkedOpportunities.length + linkedDecisions.length}
                    </WalboxBadge>
                  </div>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => openDecisionForProduct()}
                  >
                    <Plus size={12} />
                    <span>Log decision</span>
                  </button>
                </div>

                {linkedOpportunities.length > 0 || linkedDecisions.length > 0 ? (
                  <div className="flex flex-col">
                    {linkedOpportunities.map((opp, idx) => (
                      <div key={opp.id} className={idx > 0 ? 'nx-detail-divider' : undefined}>
                        <button
                          type="button"
                          onClick={() => onNavigate('opportunities', { opportunityId: opp.id })}
                          className="nx-detail-row cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span
                              className="text-micro shrink-0"
                              style={{
                                color:
                                  opp.stage === 'Testing'
                                    ? 'var(--status-success)'
                                    : 'var(--project-blue)',
                              }}
                            >
                              ◆
                            </span>
                            <span className="text-small text-fg truncate">{opp.title}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0 tnum">
                            <span className="text-caption text-fg-3">
                              {opp.proEvidenceCount} evidence
                            </span>
                            <WalboxStatusPill
                              label={opp.stage}
                              dotColor={
                                opp.stage === 'Testing'
                                  ? 'var(--status-success)'
                                  : 'var(--project-blue)'
                              }
                            />
                          </div>
                        </button>
                      </div>
                    ))}
                    {linkedDecisions.map((dec, idx) => (
                      <div
                        key={dec.id}
                        className={
                          linkedOpportunities.length > 0 || idx > 0
                            ? 'nx-detail-divider'
                            : undefined
                        }
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate('decisions', { decisionId: dec.id })}
                          className="nx-detail-row cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span
                              className="text-micro shrink-0"
                              style={{
                                color:
                                  dec.outcome === 'Continue'
                                    ? 'var(--status-success)'
                                    : dec.outcome === 'Stop'
                                    ? 'var(--status-danger)'
                                    : 'var(--status-warning)',
                              }}
                            >
                              ◆
                            </span>
                            <span className="text-small text-fg truncate">{dec.title}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0 tnum">
                            <span className="text-caption text-fg-3">{dec.reviewDate}</span>
                            <WalboxStatusPill
                              label={dec.outcome ?? dec.status}
                              dotColor={
                                dec.outcome === 'Continue'
                                  ? 'var(--status-success)'
                                  : dec.outcome === 'Stop'
                                  ? 'var(--status-danger)'
                                  : 'var(--status-warning)'
                              }
                            />
                          </div>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 py-3 text-small text-fg-3">
                    No active opportunities or commercial decisions logged yet.
                  </p>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN (340px): 4 Compact Walbox Context Panels */}
            <div className="flex flex-col gap-4 min-w-0">
              {/* 1. Rating Breakdown (1:1 Walbox Progress segmented bar card) */}
              {perf && (
                <section className="panel flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-subtitle font-medium m-0 text-fg">Rating breakdown</h2>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => setActiveTab('voices')}
                    >
                      Reviews
                    </button>
                  </div>

                  <div className="flex items-baseline gap-2.5 tnum">
                    <span
                      className="font-semibold text-fg inline-flex items-center gap-1"
                      style={{ fontSize: '26px', lineHeight: '30px', letterSpacing: '-0.03em' }}
                    >
                      <span>{perf.avgRating.toFixed(1)}</span>
                      <Star
                        size={17}
                        fill="var(--status-warning)"
                        style={{ color: 'var(--status-warning)' }}
                      />
                    </span>
                    <span className="text-caption text-fg-2">
                      {perf.totalReviews.toLocaleString()} verified reviews
                    </span>
                  </div>

                  <div
                    className="flex w-full overflow-hidden"
                    style={{ height: '8px', borderRadius: '9999px', gap: '2px' }}
                  >
                    {pct5 > 0 && (
                      <div
                        style={{
                          width: `${pct5}%`,
                          backgroundColor: 'var(--status-success)',
                          borderRadius: '9999px',
                        }}
                      />
                    )}
                    {pct4 > 0 && (
                      <div
                        style={{
                          width: `${pct4}%`,
                          backgroundColor: 'var(--project-blue)',
                          borderRadius: '9999px',
                        }}
                      />
                    )}
                    {pct3 > 0 && (
                      <div
                        style={{
                          width: `${pct3}%`,
                          backgroundColor: 'var(--border-strong)',
                          borderRadius: '9999px',
                        }}
                      />
                    )}
                    {pctLow > 0 && (
                      <div
                        style={{
                          width: `${pctLow}%`,
                          backgroundColor: 'var(--status-danger)',
                          borderRadius: '9999px',
                        }}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-micro text-fg-2 tnum">
                    <span className="inline-flex items-center gap-1">
                      <span
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '2px',
                          backgroundColor: 'var(--status-success)',
                        }}
                      />
                      5★ {pct5}%
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '2px',
                          backgroundColor: 'var(--project-blue)',
                        }}
                      />
                      4★ {pct4}%
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '2px',
                          backgroundColor: 'var(--border-strong)',
                        }}
                      />
                      3★ {pct3}%
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '2px',
                          backgroundColor: 'var(--status-danger)',
                        }}
                      />
                      1–2★ {pctLow}%
                    </span>
                  </div>
                </section>
              )}

              {/* 2. Top Rating Driver AI Callout (1:1 Walbox Sparkle Callout Card) */}
              {topNegDriver && (
                <section className="panel flex flex-col gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-fg-2">
                      <Sparkles size={14} strokeWidth={1.8} />
                    </span>
                    <h2 className="text-body font-medium m-0 text-fg truncate">
                      {topNegDriver.aspect}
                    </h2>
                  </div>
                  <p className="m-0 text-small text-fg-2 leading-relaxed">
                    Dragging average rating by{' '}
                    <strong className="text-fg-danger font-medium tnum">
                      {topNegDriver.impactStars.toFixed(2)}★
                    </strong>{' '}
                    across {topNegDriver.mentions} verified mentions. Fixing this protects repeat
                    orders.
                  </p>
                  <button
                    type="button"
                    className="self-start btn sm mt-0.5"
                    onClick={() =>
                      openDecisionForProduct(
                        `Fix ${topNegDriver.aspect} on ${item.parentProduct}`,
                        `Address "${topNegDriver.aspect}" (${topNegDriver.mentions} mentions, ${topNegDriver.impactStars.toFixed(2)}★ impact) across storefront listings and QC.`
                      )
                    }
                  >
                    <span>Log fix decision</span>
                    <ArrowUpRight size={12} />
                  </button>
                </section>
              )}

              {/* 3. Store Channels */}
              <section className="panel flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-subtitle font-medium m-0 text-fg">Store channels</h2>
                    <WalboxBadge tone="neutral">
                      {scopedStoreBreakdown.length || 1}
                    </WalboxBadge>
                  </div>
                </div>

                {scopedStoreBreakdown.length > 0 ? (
                  <div className="flex flex-col">
                    {scopedStoreBreakdown.map((sb, idx) => (
                      <div
                        key={sb.storeName}
                        className={`flex items-center justify-between gap-3 py-2.5 ${
                          idx > 0 ? 'nx-detail-divider' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlatformLogo platform={sb.platform} size="sm" />
                          <div className="min-w-0">
                            <div className="text-small font-medium text-fg truncate">
                              {sb.storeName}
                            </div>
                            <div className="text-caption text-fg-3 tnum">
                              {sb.comments} comments
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 tnum">
                          <div className="text-small font-medium text-fg">
                            {sb.unitsSold.toLocaleString()} units
                          </div>
                          <div className="text-caption text-fg-2 inline-flex items-center gap-0.5 justify-end">
                            <Star size={11} style={{ color: 'var(--status-warning)' }} />
                            <span>{sb.avgRating.toFixed(1)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 py-1 text-small text-fg-2">
                    <PlatformLogo
                      platform={inferPlatformFromText(item.store) ?? 'shopee'}
                      size="sm"
                    />
                    <span className="truncate">{item.store}</span>
                  </div>
                )}
              </section>

              {/* 4. Competitor Pricing (1:1 Walbox Open Blockers compact card) */}
              {matchedCompetitors.length > 0 && (
                <section className="panel flex flex-col gap-2">
                  <div className="flex items-center gap-2 pb-1">
                    <h2 className="text-subtitle font-medium m-0 text-fg">Competitor pricing</h2>
                    <WalboxBadge tone="neutral">{matchedCompetitors.length}</WalboxBadge>
                  </div>
                  <div className="flex flex-col">
                    {matchedCompetitors.map((c, idx) => (
                      <div
                        key={c.productId}
                        className={`flex items-center justify-between gap-2.5 py-2.5 ${
                          idx > 0 ? 'nx-detail-divider' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlatformLogo platform={c.platform} size="xs" />
                          <div className="min-w-0">
                            <div className="text-small font-medium text-fg truncate">
                              {c.productName}
                            </div>
                            <div className="text-caption text-fg-3 truncate">
                              {c.competitorName}
                            </div>
                          </div>
                        </div>
                        <span className="text-small font-medium text-fg shrink-0 tnum">
                          {formatIdr(c.priceIdr)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        );
      })()}

      {/* ==================== TAB 2: SKUs & LISTINGS (3-Level Hierarchy) ==================== */}
      {activeTab === 'skus' && (
        <div className="nx-detail-split">
          <section className="panel flex flex-col gap-4">
            <WalboxSectionHeader
              icon={Package}
              title="Master SKUs & storefront listings"
              meta={`${variants.length} ${variants.length === 1 ? 'SKU' : 'SKUs'} · ${totalStoreListings} listings`}
            />

            <div className="flex flex-col gap-3">
              {variants.map((skuItem) => {
                const isSelected = governanceTarget.id === skuItem.id;
                const aliases =
                  skuItem.storeListings && skuItem.storeListings.length > 0
                    ? skuItem.storeListings
                    : [
                        {
                          id: `${skuItem.id}-default`,
                          storeName: skuItem.store,
                          platform:
                            (inferPlatformFromText(skuItem.store) as
                              | 'shopee'
                              | 'tiktok_shop'
                              | 'tokopedia') ?? 'shopee',
                          listingId: skuItem.listingId,
                          listingTitle: `${skuItem.parentProduct} — ${cleanSeparators(skuItem.variant)}`,
                          priceIdr: 0,
                          mappingStatus: skuItem.mappingStatus,
                        },
                      ];

                return (
                  <div
                    key={skuItem.id}
                    onClick={() => {
                      setGovernanceSkuId(skuItem.id);
                      setMappingStatus(skuItem.mappingStatus);
                    }}
                    className="flex flex-col gap-2.5 p-3.5 cursor-pointer transition-colors"
                    style={{
                      borderRadius: '14px',
                      border: `1px solid ${
                        isSelected ? 'var(--border-strong)' : 'var(--border-subtle)'
                      }`,
                      backgroundColor: isSelected ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-small font-semibold text-fg tnum">
                            {skuItem.sku === 'UNMAPPED' ? 'No Master SKU' : skuItem.sku}
                          </span>
                          <span className="text-caption text-fg-2 truncate">
                            · {cleanSeparators(skuItem.variant)}
                          </span>
                        </div>
                        <div className="text-micro text-fg-3 mt-0.5">
                          {cleanSeparators(skuItem.attributes)}
                        </div>
                      </div>
                      <WalboxStatusPill
                        label={skuItem.mappingStatus}
                        dotColor={mappingDotColor(skuItem.mappingStatus)}
                      />
                    </div>

                    {(() => {
                      const aliasPrices = aliases.map((a) => a.priceIdr).filter((p) => p > 0);
                      const minAliasPrice =
                        aliasPrices.length > 0 ? Math.min(...aliasPrices) : 0;
                      const maxAliasPrice =
                        aliasPrices.length > 0 ? Math.max(...aliasPrices) : 0;
                      const multiPrice = maxAliasPrice > minAliasPrice && minAliasPrice > 0;

                      return (
                        <div className="flex flex-col pt-1">
                          {aliases.map((al, idx) => {
                            const delta =
                              multiPrice && al.priceIdr > 0
                                ? al.priceIdr - minAliasPrice
                                : 0;
                            const deltaPct =
                              delta > 0 && minAliasPrice > 0
                                ? Math.round((delta / minAliasPrice) * 100)
                                : 0;

                            return (
                              <div
                                key={al.id}
                                className={`flex items-center justify-between gap-3 py-2 ${
                                  idx > 0 ? 'nx-detail-divider' : ''
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <PlatformLogo platform={al.platform} size="sm" />
                                  <div className="min-w-0">
                                    <div className="text-caption font-medium text-fg truncate">
                                      {al.listingTitle}
                                    </div>
                                    <div className="text-micro text-fg-3 truncate tnum">
                                      {al.storeName} · {al.listingId}
                                    </div>
                                  </div>
                                </div>
                                {al.priceIdr > 0 && (
                                  <div className="text-right shrink-0 tnum">
                                    <div className="text-caption font-medium text-fg">
                                      {formatIdr(al.priceIdr)}
                                    </div>
                                    {multiPrice && (
                                      <div
                                        className={`text-micro ${
                                          delta === 0 ? 'text-fg-success' : 'text-fg-3'
                                        }`}
                                      >
                                        {delta === 0
                                          ? 'Lowest channel'
                                          : `+${formatCompactIdr(delta)} (+${deltaPct}%)`}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel flex flex-col gap-4">
            <WalboxSectionHeader
              icon={ShieldCheck}
              title="Mapping governance"
              meta={governanceTarget.sku}
            />

            <p className="m-0 text-caption text-fg-2">
              Selected variant:{' '}
              <strong className="text-fg">{cleanSeparators(governanceTarget.variant)}</strong>
            </p>

            <form onSubmit={handleSaveMapping} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <label className="text-caption font-medium text-fg-2">Mapping status</label>
                <WalboxSelect<MappingStatus>
                  variant="field"
                  ariaLabel="Mapping status"
                  value={mappingStatus}
                  onChange={setMappingStatus}
                  options={[
                    { value: 'Confirmed', label: 'Confirmed', dotColor: 'var(--status-success)' },
                    { value: 'Ambiguous', label: 'Ambiguous', dotColor: 'var(--status-warning)' },
                    { value: 'Unmapped', label: 'Unmapped', dotColor: 'var(--status-danger)' },
                    {
                      value: 'Bundle Excluded',
                      label: 'Bundle Excluded',
                      dotColor: 'var(--project-violet)',
                    },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-caption font-medium text-fg-2">Audit note</label>
                <textarea
                  rows={3}
                  className="nx-textarea"
                  placeholder="Why was this SKU mapping confirmed or adjusted?"
                  value={mappingNote}
                  onChange={(e) => setMappingNote(e.target.value)}
                />
              </div>

              {governanceTarget.lastCorrection && (
                <div
                  className="bg-subtle p-3 text-caption text-fg-2"
                  style={{ borderRadius: '10px' }}
                >
                  <div className="font-medium text-fg">
                    Last audit · {governanceTarget.lastCorrection.by} (
                    {governanceTarget.lastCorrection.date})
                  </div>
                  <div className="mt-0.5">{governanceTarget.lastCorrection.note}</div>
                </div>
              )}

              <div className="flex justify-end">
                <button type="submit" className="primary">
                  Save mapping
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ==================== TAB 3: VOICES & REVIEWS ==================== */}
      {activeTab === 'voices' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <WalboxFilterPill
              label="Channel"
              value={voiceChannelFilter}
              defaultValue="all"
              options={[
                { value: 'all', label: 'All channels' },
                { value: 'reviews', label: 'Marketplace reviews' },
                { value: 'social', label: 'Social & video' },
              ]}
              onChange={setVoiceChannelFilter}
            />
            <WalboxFilterPill
              label="Sentiment"
              value={voiceSignalFilter}
              defaultValue="all"
              options={[
                { value: 'all', label: 'Any' },
                { value: 'negative', label: 'Issues & ≤3★', dotColor: 'var(--status-danger)' },
                { value: 'positive', label: 'Positive & 4–5★', dotColor: 'var(--status-success)' },
              ]}
              onChange={setVoiceSignalFilter}
            />
          </div>

          <section className="panel flex flex-col gap-3">
            <WalboxSectionHeader
              icon={MessageSquare}
              title="Customer voices & verified reviews"
              meta={String(filteredVoices.length)}
            />
            {filteredVoices.length > 0 ? (
              <div className="flex flex-col">
                {filteredVoices.map((v, idx) => (
                  <div
                    key={v.id}
                    className={`flex flex-col gap-2 py-3.5 ${idx > 0 ? 'nx-detail-divider' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlatformLogo platform={v.platform} size="sm" />
                        <span className="text-small font-medium text-fg">{v.author}</span>
                        <span className="text-caption text-fg-3">· {v.channelLabel}</span>
                        <span className="text-caption text-fg-3">· {v.time}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <WalboxStatusPill
                          label={v.tag}
                          dotColor={
                            v.sentiment === 'negative'
                              ? 'var(--status-danger)'
                              : 'var(--status-success)'
                          }
                        />
                        {v.rawMention && onSendMentionToInbox && (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => onSendMentionToInbox(v.rawMention!)}
                          >
                            Send to Inbox
                          </button>
                        )}
                      </div>
                    </div>
                    <p
                      className="m-0 text-small text-fg leading-relaxed"
                      style={{ maxWidth: '72ch' }}
                    >
                      “{v.text}”
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-10 text-center text-small text-fg-3">
                No customer voices match these filters for {item.parentProduct}.
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 4: SETTINGS ==================== */}
      {activeTab === 'settings' && (
        <div className="nx-detail-split">
          <section className="panel flex flex-col gap-4">
            <WalboxSectionHeader icon={Settings2} title="Product details" />

            <form onSubmit={handleSaveSettings} className="flex flex-col gap-3.5">
              <div className="nx-detail-2col">
                <div className="flex flex-col gap-1.5">
                  <label className="text-caption font-medium text-fg-2">Product name</label>
                  <input
                    type="text"
                    className="nx-input"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-caption font-medium text-fg-2">Primary SKU</label>
                  <input
                    type="text"
                    className="nx-input"
                    value={editSku}
                    onChange={(e) => setEditSku(e.target.value)}
                  />
                </div>
              </div>

              <div className="nx-detail-2col">
                <div className="flex flex-col gap-1.5">
                  <label className="text-caption font-medium text-fg-2">Variant</label>
                  <input
                    type="text"
                    className="nx-input"
                    value={editVariant}
                    onChange={(e) => setEditVariant(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-caption font-medium text-fg-2">Category</label>
                  <input
                    type="text"
                    className="nx-input"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                <span className="text-small text-fg">
                  Keep product active in daily commercial intelligence sync
                </span>
              </label>

              <div className="flex justify-end pt-2">
                <button type="submit" className="primary">
                  Save changes
                </button>
              </div>
            </form>
          </section>

          <section className="panel flex flex-col gap-3">
            <WalboxSectionHeader icon={AlertTriangle} title="Danger zone" />
            <p className="m-0 text-small text-fg-2 leading-relaxed">
              Removing this product unlinks it from active store tracking. Historical decisions and
              evidence remain archived.
            </p>
            {!confirmDelete ? (
              <div className="pt-1">
                <button
                  type="button"
                  className="btn text-fg-danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={14} />
                  <span>Delete product</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn text-fg-danger"
                  style={{ borderColor: 'var(--status-danger)' }}
                  onClick={() => {
                    onDeleteCatalogItem(item.id);
                    onBack();
                  }}
                >
                  Confirm delete
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
