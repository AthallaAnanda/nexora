import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  Kanban,
  Layers,
  LayoutGrid,
  List,
  MessageSquare,
  MessageSquareQuote,
  Plus,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  ConversationItem,
  DecisionPrefill,
  EvaluationOutcome,
  NavFocus,
  Opportunity,
  OpportunityStage,
  PlatformId,
} from '../data/types';
import {
  usePagination,
  useTableSortFilter,
  WalboxBadge,
  WalboxFilterButton,
  WalboxFilterPill,
  WalboxKpiGrid,
  WalboxPagination,
  WalboxSelect,
  WalboxStatusPill,
  WalboxTabBar,
  WalboxTh,
  WalboxViewToggle,
} from '../components/WalboxPrimitives';
import { PLATFORM_DISPLAY, PlatformPicker, ProductThumb } from '../components/BrandAssets';

interface OpportunitiesPageProps {
  opportunities: Opportunity[];
  conversations: ConversationItem[];
  focus?: NavFocus | null;
  onOpenOpportunity?: (id: string) => void;
  onUpdateStage: (
    id: string,
    stage: OpportunityStage,
    extra?: { rejectionReason?: string; evaluationOutcome?: EvaluationOutcome }
  ) => void;
  onOpenNewDecision: (prefill?: DecisionPrefill) => void;
}

type ViewTab = 'board' | 'table' | 'matrix';
type OppDrawerTab = 'overview' | 'pdp';
type MarketplaceChannel = 'shopee' | 'tiktok_shop' | 'tokopedia';

function buildPdpOptimization(opp: Opportunity, channel: MarketplaceChannel) {
  const chLabel = PLATFORM_DISPLAY[channel].label;
  const prod = opp.linkedProduct.replace(/\s*\([^)]*\)$/, '');

  if (opp.id === 'opp-1') {
    const titles: Record<MarketplaceChannel, string> = {
      shopee: 'VoltSync 65W GaN Travel Charger Dual-Voltage 100–240V EU/US Plug 3-Port USB-C Fast Charging',
      tokopedia: 'VoltSync USB-C Power Hub 65W GaN — Dual-Voltage 100–240V (EU & US Travel Plug)',
      tiktok_shop: 'VoltSync 65W Travel Hub GaN | Dual-Voltage 100–240V EU/US Plug Tanpa Konverter',
    };
    return {
      title: titles[channel],
      bullets: [
        'Dual-voltage 100–240V support for international flights and hotel outlets worldwide',
        'Interchangeable EU & US prongs lock firmly out of the box — no extra travel converter needed',
        'Sustained 65W GaN output charges laptop, phone, and earbuds simultaneously without overheating',
      ],
      faqQ: 'Does the 65W hub work on international outlets (Japan, EU, US) without a converter?',
      faqA: 'Yes. It supports 100–240V wide voltage and ships with snap-lock EU and US travel prongs.',
      channelLabel: chLabel,
    };
  }

  if (opp.id === 'opp-2') {
    const titles: Record<MarketplaceChannel, string> = {
      shopee: 'StrideCore Running Shoe Wide Fit 2E Charcoal — Sepatu Lari Kaki Lebar Breathable',
      tokopedia: 'StrideCore Running Shoe (Wide Fit 2E) — Charcoal Daily Trainer',
      tiktok_shop: 'StrideCore Wide Fit 2E Running Shoe | Ruang Jari Lega untuk 10K & Daily Run',
    };
    return {
      title: titles[channel],
      bullets: [
        'Explicit Wide Fit 2E forefoot last — 6mm wider toe box than Standard D models',
        'High-rebound midsole cushioning engineered for daily 5K–10K road sessions',
        'Size guide compares Wide 2E vs Standard D widths in the second gallery slide',
      ],
      faqQ: 'Is this Wide Fit 2E or Standard width?',
      faqA: 'This listing is specifically Wide Fit 2E. Order your usual EU length without sizing up.',
      channelLabel: chLabel,
    };
  }

  return {
    title:
      channel === 'shopee'
        ? `${prod} — ${opp.title.replace(/^[A-Z][a-z]+\s+/, '')} | Official Warranty`
        : `${prod} — ${opp.title}`,
    bullets: [
      `Directly addresses buyer demand: ${opp.need}`,
      `Validated across ${opp.proEvidenceCount} supporting customer signals (${opp.independentSources} independent sources)`,
      `Tailored for ${opp.segment} on ${chLabel} to reduce pre-purchase questions and returns`,
    ],
    faqQ: `What should buyers know about ${prod}?`,
    faqA: `${opp.recommendedAction} Verified specs are highlighted in the product gallery and table.`,
    channelLabel: chLabel,
  };
}

export const OpportunitiesPage: React.FC<OpportunitiesPageProps> = ({
  opportunities,
  conversations,
  focus,
  onOpenOpportunity,
  onUpdateStage,
  onOpenNewDecision,
}) => {
  const [activeTab, setActiveTab] = useState<ViewTab>('board');
  const [dragOppId, setDragOppId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<OpportunityStage | null>(null);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<OppDrawerTab>('overview');
  const [pdpChannel, setPdpChannel] = useState<MarketplaceChannel>('shopee');
  const [copiedField, setCopiedField] = useState<'title' | 'all' | null>(null);
  const [rejectDraft, setRejectDraft] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  useEffect(() => {
    setDrawerTab('overview');
    setCopiedField(null);
  }, [drawerId]);

  useEffect(() => {
    if (!focus?.opportunityId) return;
    const match = opportunities.find((o) => o.id === focus.opportunityId);
    if (match) {
      setDrawerId(match.id);
    }
  }, [focus, opportunities]);

  useEffect(() => {
    if (!drawerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerId]);

  const [filtersOpen, setFiltersOpen] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [effortFilter, setEffortFilter] = useState<string>('all');
  const [skuMatchFilter, setSkuMatchFilter] = useState<string>('all');

  const categoryOptions = useMemo(() => {
    const cats = Array.from(new Set(opportunities.map((o) => o.category))).sort();
    return [
      { value: 'all', label: 'All' },
      ...cats.map((c) => ({ value: c, label: c })),
    ];
  }, [opportunities]);

  const activeFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (effortFilter !== 'all' ? 1 : 0) +
    (skuMatchFilter !== 'all' ? 1 : 0);

  const filteredOpportunities = useMemo(
    () =>
      opportunities.filter((o) => {
        if (categoryFilter !== 'all' && o.category !== categoryFilter) return false;
        if (effortFilter !== 'all' && o.effort !== effortFilter) return false;
        if (skuMatchFilter !== 'all' && o.skuMatch !== skuMatchFilter) return false;
        return true;
      }),
    [opportunities, categoryFilter, effortFilter, skuMatchFilter]
  );

  const readyList = useMemo(
    () => filteredOpportunities.filter((o) => o.listType === 'ready'),
    [filteredOpportunities]
  );
  const monitorList = useMemo(
    () => filteredOpportunities.filter((o) => o.listType === 'monitor'),
    [filteredOpportunities]
  );

  const activeSourceList = filteredOpportunities;

  const summary = useMemo(() => {
    const totalEvidence = opportunities.reduce((sum, o) => sum + o.proEvidenceCount, 0);
    const avgDemand =
      opportunities.length > 0
        ? opportunities.reduce((sum, o) => sum + o.demandSharePct, 0) / opportunities.length
        : 0;
    return {
      readyCount: readyList.length,
      monitorCount: monitorList.length,
      totalEvidence,
      avgDemand,
    };
  }, [opportunities, readyList.length, monitorList.length]);

  const table = useTableSortFilter(
    activeSourceList,
    useMemo(
      () => ({
        title: {
          sortBy: (o: Opportunity) => o.title,
          filterBy: (o: Opportunity) => `${o.title} ${o.category} ${o.need}`,
          filterMode: 'text' as const,
        },
        track: {
          sortBy: (o: Opportunity) => (o.listType === 'ready' ? 'Ready to test' : 'Monitor'),
          filterBy: (o: Opportunity) => (o.listType === 'ready' ? 'Ready to test' : 'Monitor'),
          filterMode: 'select' as const,
        },
        evidence: { sortBy: (o: Opportunity) => o.proEvidenceCount },
        sku: {
          sortBy: (o: Opportunity) => o.skuMatch,
          filterBy: (o: Opportunity) => o.skuMatch,
          filterMode: 'select' as const,
        },
        demand: { sortBy: (o: Opportunity) => o.demandSharePct },
        effort: {
          sortBy: (o: Opportunity) => o.effort,
          filterBy: (o: Opportunity) => o.effort,
          filterMode: 'select' as const,
        },
        stage: {
          sortBy: (o: Opportunity) => o.stage,
          filterBy: (o: Opportunity) => o.stage,
          filterMode: 'select' as const,
        },
        satisfaction: { sortBy: (o: Opportunity) => o.aspectSatisfactionPct ?? -1 },
        benchmark: { sortBy: (o: Opportunity) => o.benchmarkSatisfactionPct ?? -1 },
        delta: {
          sortBy: (o: Opportunity) =>
            o.aspectSatisfactionPct !== null && o.benchmarkSatisfactionPct !== null
              ? o.aspectSatisfactionPct - o.benchmarkSatisfactionPct
              : -999,
        },
      }),
      []
    )
  );

  const page = usePagination(table.rows, 7);

  const selected = useMemo(
    () => (drawerId ? opportunities.find((o) => o.id === drawerId) ?? null : null),
    [opportunities, drawerId]
  );

  const supportingQuotes = useMemo(() => {
    if (!selected) return [];
    const matched = conversations.filter(
      (c) =>
        c.intent !== 'Incentivized / Excluded' &&
        (selected.linkedProduct.toLowerCase().includes(c.candidateSku.toLowerCase().slice(0, 6)) ||
          (selected.title.toLowerCase().includes('wide') &&
            c.quote.toLowerCase().includes('wide')) ||
          (selected.title.toLowerCase().includes('cable') &&
            c.quote.toLowerCase().includes('cable')) ||
          (selected.title.toLowerCase().includes('aerobrew') &&
            c.quote.toLowerCase().includes('aerobrew')))
    );
    return (
      matched.length > 0
        ? matched
        : conversations.filter((c) => c.intent === 'Active Demand')
    ).slice(0, 2);
  }, [selected, conversations]);

  const stageDotColor = (stage: OpportunityStage) => {
    switch (stage) {
      case 'Testing':
        return 'var(--status-success)';
      case 'Reviewed':
        return 'var(--project-blue)';
      case 'Monitored':
        return 'var(--status-warning)';
      case 'Rejected':
        return 'var(--status-danger)';
      default:
        return 'var(--status-neutral)';
    }
  };

  const handleStageSelect = (nextStage: OpportunityStage) => {
    if (!selected) return;
    if (nextStage === 'Rejected') {
      setShowRejectBox(true);
      return;
    }
    setShowRejectBox(false);
    onUpdateStage(selected.id, nextStage);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-display font-semibold m-0 text-fg">Opportunities</h1>
          <p className="m-0 mt-1 text-small text-fg-2">
            Prioritize customer needs backed by evidence and decide what to test next.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <WalboxViewToggle<ViewTab>
            ariaLabel="Opportunity views"
            value={activeTab}
            onChange={(t) => {
              setActiveTab(t);
              setShowRejectBox(false);
            }}
            items={[
              { id: 'board', label: 'Board', icon: Kanban },
              { id: 'table', label: 'List', icon: List },
              { id: 'matrix', label: 'Matrix', icon: LayoutGrid },
            ]}
          />
          <WalboxFilterButton
            activeCount={activeFilterCount}
            open={filtersOpen}
            onClick={() => setFiltersOpen((v) => !v)}
          />
          <button type="button" className="primary" onClick={() => onOpenNewDecision()}>
            <Plus size={15} />
            <span>Log decision</span>
          </button>
        </div>
      </div>

      {/* Walbox Inline Filter Pills */}
      {filtersOpen && (
        <div className="flex flex-wrap items-center gap-2" style={{ marginTop: '-6px' }}>
          <WalboxFilterPill
            label="Category"
            value={categoryFilter}
            defaultValue="all"
            options={categoryOptions}
            onChange={setCategoryFilter}
          />
          <WalboxFilterPill
            label="Effort"
            value={effortFilter}
            defaultValue="all"
            options={[
              { value: 'all', label: 'Any' },
              { value: 'Low', label: 'Low', dotColor: 'var(--status-neutral)' },
              { value: 'Medium', label: 'Medium', dotColor: 'var(--status-warning)' },
              { value: 'High', label: 'High', dotColor: 'var(--status-danger)' },
            ]}
            onChange={setEffortFilter}
          />
          <WalboxFilterPill
            label="SKU match"
            value={skuMatchFilter}
            defaultValue="all"
            options={[
              { value: 'all', label: 'Any' },
              { value: 'Matched', label: 'Matched', dotColor: 'var(--status-success)' },
              { value: 'Partial', label: 'Partial', dotColor: 'var(--status-warning)' },
              { value: 'No Match', label: 'No match', dotColor: 'var(--status-danger)' },
            ]}
            onChange={setSkuMatchFilter}
          />
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setEffortFilter('all');
                setSkuMatchFilter('all');
              }}
              className="border-0 bg-transparent px-2 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      )}

      {/* Show 4-Card KPI Row only in Table & Matrix views (clean full-height Board like Walbox) */}
      {activeTab !== 'board' && (
        <WalboxKpiGrid
          items={[
            {
              label: 'Ready to test',
              value: summary.readyCount,
              sublabel: 'validated tracks',
              icon: CheckCircle2,
              valueClassName: 'text-fg-success',
            },
            {
              label: 'In monitor',
              value: summary.monitorCount,
              sublabel: 'awaiting lift',
              icon: Eye,
            },
            {
              label: 'Verified evidence',
              value: summary.totalEvidence,
              sublabel: 'customer records',
              icon: Layers,
            },
            {
              label: 'Avg demand share',
              value: `${summary.avgDemand.toFixed(1)}%`,
              sublabel: 'across opportunities',
              icon: TrendingUp,
            },
          ]}
        />
      )}

      {/* Opportunities Board (1:1 Walbox Kanban) or Full-Height Table */}
      {activeTab === 'board' ? (
        filteredOpportunities.length === 0 && activeFilterCount > 0 ? (
          <section className="panel py-12 flex flex-col items-center justify-center gap-2 text-center">
            <div className="text-body font-medium text-fg">
              No opportunities match these filters
            </div>
            <p className="m-0 text-small text-fg-2">
              Try clearing one of the active Category, Effort, or SKU match filters.
            </p>
            <button
              type="button"
              className="btn sm mt-2"
              onClick={() => {
                setCategoryFilter('all');
                setEffortFilter('all');
                setSkuMatchFilter('all');
              }}
            >
              Reset filters
            </button>
          </section>
        ) : (
        <div className="nx-board nx-board-4">
          {(
            [
              { stage: 'New', label: 'New', dot: 'var(--status-neutral)' },
              { stage: 'Reviewed', label: 'Reviewed', dot: 'var(--project-blue)' },
              { stage: 'Testing', label: 'Testing', dot: 'var(--status-success)' },
              { stage: 'Monitored', label: 'Monitor', dot: 'var(--status-warning)' },
            ] as { stage: OpportunityStage; label: string; dot: string }[]
          ).map((col) => {
            const colItems = filteredOpportunities.filter((o) => o.stage === col.stage);
            const catColor = (cat: string) =>
              cat.includes('Electronics')
                ? 'var(--project-blue)'
                : cat.includes('Appliances')
                ? 'var(--status-warning)'
                : cat.includes('Footwear')
                ? 'var(--status-success)'
                : cat.includes('Lighting')
                ? 'var(--project-violet)'
                : 'var(--status-neutral)';
            const effortColor = (effort: Opportunity['effort']) =>
              effort === 'High'
                ? 'var(--status-danger)'
                : effort === 'Medium'
                ? 'var(--status-warning)'
                : 'var(--status-neutral)';

            return (
              <div
                key={col.stage}
                className="nx-board-col"
                data-drag-over={dragOverStage === col.stage ? 'true' : undefined}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverStage !== col.stage) setDragOverStage(col.stage);
                }}
                onDragLeave={() => {
                  if (dragOverStage === col.stage) setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || dragOppId;
                  if (id) onUpdateStage(id, col.stage);
                  setDragOppId(null);
                  setDragOverStage(null);
                }}
              >
                <div className="flex items-center justify-between gap-2 px-1 py-0.5">
                  <span className="inline-flex items-center gap-2 text-small font-medium text-fg">
                    <span
                      className="shrink-0"
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '2px',
                        backgroundColor: col.dot,
                      }}
                    />
                    <span>{col.label}</span>
                    <span className="text-micro tnum rounded-full bg-surface px-2 py-0.5 text-fg-2 font-medium">
                      {colItems.length}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Log decision from ${col.label}`}
                    onClick={() => onOpenNewDecision()}
                    className="border-0 bg-transparent p-1 text-fg-3 hover:text-fg cursor-pointer rounded-md"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                {colItems.length === 0 ? (
                  <div className="py-6 text-caption text-fg-3 text-center">
                    Drop opportunity here
                  </div>
                ) : (
                  colItems.map((opp) => {
                    const callout =
                      opp.skuMatch === 'No Matching SKU'
                        ? 'No matching catalog SKU'
                        : opp.skuMatch === 'Ambiguous SKU'
                        ? 'Needs SKU mapping'
                        : opp.independentSources === 1
                        ? 'Single-source signal'
                        : null;

                    return (
                      <div
                        key={opp.id}
                        draggable
                        data-dragging={dragOppId === opp.id ? 'true' : undefined}
                        onDragStart={(e) => {
                          setDragOppId(opp.id);
                          e.dataTransfer.setData('text/plain', opp.id);
                        }}
                        onDragEnd={() => {
                          setDragOppId(null);
                          setDragOverStage(null);
                        }}
                        onClick={() =>
                          onOpenOpportunity ? onOpenOpportunity(opp.id) : setDrawerId(opp.id)
                        }
                        className="nx-board-card"
                      >
                        {/* Row 1: Category dot + label | Effort dot + level (1:1 Walbox) */}
                        <div className="flex items-center justify-between gap-2 text-caption">
                          <span className="inline-flex items-center gap-1.5 text-fg-2 min-w-0">
                            <span
                              className="shrink-0"
                              style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '2px',
                                backgroundColor: catColor(opp.category),
                              }}
                            />
                            <span className="truncate">{opp.category}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-fg-2 shrink-0">
                            <span
                              className="rounded-full shrink-0"
                              style={{
                                width: '6px',
                                height: '6px',
                                backgroundColor: effortColor(opp.effort),
                              }}
                            />
                            <span>{opp.effort}</span>
                          </span>
                        </div>

                        {/* Row 2: Crisp Opportunity Title */}
                        <div
                          className="text-small font-medium text-fg"
                          style={{ lineHeight: '20px' }}
                        >
                          {opp.title}
                        </div>

                        {/* Row 3 (optional): Walbox-style warm callout pill */}
                        {callout && (
                          <span className="nx-board-callout">
                            <Sparkles size={11} />
                            <span>{callout}</span>
                          </span>
                        )}

                        {/* Row 4: Avatar/Thumb + Evidence/Sources counts | Date/Share (1:1 Walbox) */}
                        <div className="flex items-center justify-between gap-2 pt-0.5 text-caption text-fg-3 tnum">
                          <div className="inline-flex items-center gap-2.5">
                            <ProductThumb
                              nameOrSku={`${opp.linkedProduct} ${opp.title}`}
                              alt={opp.title}
                              size={22}
                            />
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 size={12} />
                              <span>{opp.proEvidenceCount}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare size={12} />
                              <span>{opp.independentSources}</span>
                            </span>
                          </div>
                          {opp.reviewDate ? (
                            <span className="inline-flex items-center gap-1 text-fg-2">
                              <Calendar size={12} />
                              <span>{opp.reviewDate}</span>
                            </span>
                          ) : (
                            <span className="font-medium text-fg-2">
                              {opp.demandSharePct.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                <button
                  type="button"
                  onClick={() => onOpenNewDecision()}
                  className="inline-flex items-center gap-1.5 border-0 bg-transparent px-1.5 py-1 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer self-start"
                >
                  <Plus size={13} />
                  <span>Log decision</span>
                </button>
              </div>
            );
          })}
        </div>
        )
      ) : (
        <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
        <div className="nx-table-wrap">
          {activeTab === 'matrix' ? (
            <table className="nx-table nx-cat-table">
              <thead>
                <tr>
                  <WalboxTh
                    label="Opportunity"
                    sortable
                    sortDir={table.sortKey === 'title' ? table.sortDir : null}
                    onSort={() => table.toggleSort('title')}
                    filterMode="text"
                    filterValue={table.filters.title ?? ''}
                    onFilterChange={(v) => table.setFilter('title', v)}
                  />
                  <WalboxTh
                    label="Track"
                    sortable
                    sortDir={table.sortKey === 'track' ? table.sortDir : null}
                    onSort={() => table.toggleSort('track')}
                    filterMode="select"
                    filterValue={table.filters.track ?? ''}
                    filterOptions={table.getOptions('track')}
                    onFilterChange={(v) => table.setFilter('track', v)}
                  />
                  <WalboxTh
                    label="Demand share"
                    sortable
                    sortDir={table.sortKey === 'demand' ? table.sortDir : null}
                    onSort={() => table.toggleSort('demand')}
                  />
                  <WalboxTh
                    label="Aspect satisfaction"
                    sortable
                    sortDir={table.sortKey === 'satisfaction' ? table.sortDir : null}
                    onSort={() => table.toggleSort('satisfaction')}
                  />
                  <WalboxTh
                    label="Benchmark"
                    sortable
                    sortDir={table.sortKey === 'benchmark' ? table.sortDir : null}
                    onSort={() => table.toggleSort('benchmark')}
                  />
                  <WalboxTh
                    label="Delta"
                    sortable
                    sortDir={table.sortKey === 'delta' ? table.sortDir : null}
                    onSort={() => table.toggleSort('delta')}
                  />
                  <th aria-label="Open opportunity" style={{ width: '40px' }} />
                </tr>
              </thead>
              <tbody>
                {page.pageItems.map((opp) => {
                  const delta =
                    opp.aspectSatisfactionPct !== null && opp.benchmarkSatisfactionPct !== null
                      ? opp.aspectSatisfactionPct - opp.benchmarkSatisfactionPct
                      : null;
                  const isOpen = drawerId === opp.id;
                  return (
                    <tr
                      key={opp.id}
                      className="nx-cat-row"
                      data-selected={isOpen ? 'true' : undefined}
                      onClick={() => {
                        if (onOpenOpportunity) {
                          onOpenOpportunity(opp.id);
                          return;
                        }
                        setDrawerId(opp.id);
                        setShowRejectBox(false);
                      }}
                    >
                      <td>
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductThumb nameOrSku={`${opp.linkedProduct} ${opp.title}`} alt={opp.title} size={36} />
                          <div className="min-w-0">
                            <div className="text-small font-medium text-fg truncate">{opp.title}</div>
                            <div className="text-caption text-fg-3 mt-0.5">{opp.category}</div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        <WalboxStatusPill
                          label={opp.listType === 'ready' ? 'Ready to test' : 'Monitor'}
                          dotColor={
                            opp.listType === 'ready'
                              ? 'var(--status-success)'
                              : 'var(--status-warning)'
                          }
                        />
                      </td>
                      <td className="whitespace-nowrap tnum text-small font-medium text-fg">
                        {opp.demandSharePct.toFixed(1)}%
                      </td>
                      <td className="whitespace-nowrap tnum text-small text-fg">
                        {opp.aspectSatisfactionPct !== null ? (
                          `${opp.aspectSatisfactionPct}%`
                        ) : (
                          <span className="text-caption text-fg-3">Insufficient data</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap tnum text-caption text-fg-2">
                        {opp.benchmarkSatisfactionPct !== null
                          ? `${opp.benchmarkSatisfactionPct}%`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap tnum">
                        {delta !== null ? (
                          <WalboxBadge
                            tone={delta >= 0 ? 'success' : delta <= -10 ? 'danger' : 'neutral'}
                          >
                            {delta >= 0 ? `+${delta} pp` : `${delta} pp`}
                          </WalboxBadge>
                        ) : (
                          <span className="text-caption text-fg-3">Withheld</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <ChevronRight size={15} className="nx-cat-chevron" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="nx-table nx-cat-table">
              <thead>
                <tr>
                  <WalboxTh
                    label="Opportunity"
                    sortable
                    sortDir={table.sortKey === 'title' ? table.sortDir : null}
                    onSort={() => table.toggleSort('title')}
                    filterMode="text"
                    filterValue={table.filters.title ?? ''}
                    onFilterChange={(v) => table.setFilter('title', v)}
                  />
                  <WalboxTh
                    label="Evidence"
                    sortable
                    sortDir={table.sortKey === 'evidence' ? table.sortDir : null}
                    onSort={() => table.toggleSort('evidence')}
                  />
                  <WalboxTh
                    label="SKU match"
                    sortable
                    sortDir={table.sortKey === 'sku' ? table.sortDir : null}
                    onSort={() => table.toggleSort('sku')}
                    filterMode="select"
                    filterValue={table.filters.sku ?? ''}
                    filterOptions={table.getOptions('sku')}
                    onFilterChange={(v) => table.setFilter('sku', v)}
                  />
                  <WalboxTh
                    label="Demand share"
                    sortable
                    sortDir={table.sortKey === 'demand' ? table.sortDir : null}
                    onSort={() => table.toggleSort('demand')}
                  />
                  <WalboxTh
                    label="Effort"
                    sortable
                    sortDir={table.sortKey === 'effort' ? table.sortDir : null}
                    onSort={() => table.toggleSort('effort')}
                    filterMode="select"
                    filterValue={table.filters.effort ?? ''}
                    filterOptions={table.getOptions('effort')}
                    onFilterChange={(v) => table.setFilter('effort', v)}
                  />
                  <WalboxTh
                    label="Stage"
                    sortable
                    sortDir={table.sortKey === 'stage' ? table.sortDir : null}
                    onSort={() => table.toggleSort('stage')}
                    filterMode="select"
                    filterValue={table.filters.stage ?? ''}
                    filterOptions={table.getOptions('stage')}
                    onFilterChange={(v) => table.setFilter('stage', v)}
                  />
                  <th aria-label="Open opportunity" style={{ width: '40px' }} />
                </tr>
              </thead>
              <tbody>
                {page.pageItems.map((opp) => {
                  const isOpen = drawerId === opp.id;
                  return (
                    <tr
                      key={opp.id}
                      className="nx-cat-row"
                      data-selected={isOpen ? 'true' : undefined}
                      onClick={() => {
                        if (onOpenOpportunity) {
                          onOpenOpportunity(opp.id);
                          return;
                        }
                        setDrawerId(opp.id);
                        setShowRejectBox(false);
                      }}
                    >
                      <td style={{ maxWidth: '380px' }}>
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductThumb
                            nameOrSku={`${opp.linkedProduct} ${opp.title}`}
                            alt={opp.title}
                            size={36}
                          />
                          <div className="min-w-0">
                            <div className="text-small font-medium text-fg truncate">
                              {opp.title}
                            </div>
                            <div className="text-caption text-fg-3 mt-0.5 truncate">
                              {opp.need}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap tnum">
                        <div className="text-small font-medium text-fg">
                          {opp.proEvidenceCount} records
                        </div>
                        <div className="text-caption text-fg-3 mt-0.5">
                          {opp.independentSources} sources
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-caption">
                        {opp.skuMatch === 'No Matching SKU' ? (
                          <span className="text-fg-danger font-medium">No matching SKU</span>
                        ) : (
                          <span className="text-fg-2">{opp.skuMatch}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap tnum text-small font-medium text-fg">
                        {opp.demandSharePct.toFixed(1)}%
                      </td>
                      <td className="whitespace-nowrap text-small text-fg-2">{opp.effort}</td>
                      <td className="whitespace-nowrap">
                        <WalboxStatusPill label={opp.stage} dotColor={stageDotColor(opp.stage)} />
                      </td>
                      <td className="whitespace-nowrap">
                        <ChevronRight size={15} className="nx-cat-chevron" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <WalboxPagination
          page={page.page}
          totalPages={page.totalPages}
          totalItems={page.totalItems}
          pageSize={page.pageSize}
          onPageChange={page.setPage}
          onPageSizeChange={page.setPageSize}
          itemLabel="opportunities"
        />
      </section>
      )}

      {/* Slide-Over Opportunity Detail Drawer */}
      {selected && (
        <div
          className="nx-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${selected.title} details`}
          onClick={() => setDrawerId(null)}
        >
          <aside className="nx-drawer" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 px-6 py-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <div className="flex items-center gap-2">
                <span className="text-caption font-medium text-fg-3 tnum">
                  Priority #{selected.priorityRank}
                </span>
                <WalboxSelect
                  ariaLabel="Opportunity stage"
                  value={selected.stage}
                  dotColor={stageDotColor(selected.stage)}
                  onChange={handleStageSelect}
                  options={[
                    { value: 'New', label: 'New', dotColor: 'var(--status-neutral)' },
                    { value: 'Reviewed', label: 'Reviewed', dotColor: 'var(--project-blue)' },
                    { value: 'Testing', label: 'Testing', dotColor: 'var(--status-success)' },
                    { value: 'Monitored', label: 'Monitored', dotColor: 'var(--status-warning)' },
                    { value: 'Rejected', label: 'Rejected', dotColor: 'var(--status-danger)' },
                  ]}
                />
              </div>
              <button
                type="button"
                className="btn nx-icon-btn"
                aria-label="Close opportunity"
                onClick={() => setDrawerId(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <ProductThumb
                  nameOrSku={`${selected.linkedProduct} ${selected.title}`}
                  alt={selected.title}
                  size={48}
                />
                <div className="min-w-0">
                  <h2 className="text-heading font-semibold text-fg m-0">{selected.title}</h2>
                  <p className="text-small text-fg-2 m-0 mt-1">{selected.rationale}</p>
                </div>
              </div>

              <div className="self-start inline-flex">
                <WalboxTabBar<OppDrawerTab>
                  pills
                  ariaLabel="Opportunity detail sections"
                  value={drawerTab}
                  onChange={setDrawerTab}
                  items={[
                    { id: 'overview', label: 'Evidence & scope' },
                    { id: 'pdp', label: 'Listing optimizer' },
                  ]}
                />
              </div>

              {drawerTab === 'overview' && (
                <>
                  {showRejectBox && (
                    <div
                      className="flex flex-col gap-2 p-3 rounded-xl bg-subtle"
                      style={{ border: '1px solid var(--border-default)' }}
                    >
                      <label className="text-caption font-medium text-fg" htmlFor="nx-reject-reason">
                        Rejection reason
                      </label>
                      <input
                        id="nx-reject-reason"
                        type="text"
                        className="field"
                        value={rejectDraft}
                        onChange={(e) => setRejectDraft(e.target.value)}
                        placeholder="Why is this opportunity being rejected?"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn nx-btn-sm"
                          onClick={() => setShowRejectBox(false)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="primary nx-btn-sm"
                          onClick={() => {
                            onUpdateStage(selected.id, 'Rejected', {
                              rejectionReason: rejectDraft.trim() || 'Deprioritized by team',
                            });
                            setRejectDraft('');
                            setShowRejectBox(false);
                          }}
                        >
                          Confirm reject
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col">
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Product</span>
                      <span className="text-fg">
                        {selected.skuMatch === 'No Matching SKU' ? (
                          <span className="text-fg-danger font-medium">No matching SKU</span>
                        ) : (
                          selected.linkedProduct
                        )}
                      </span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Segment</span>
                      <span className="text-fg-2">{selected.segment}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Evidence</span>
                      <span className="tnum text-fg">
                        {selected.proEvidenceCount} supporting, {selected.conEvidenceCount} counter ({selected.independentSources} sources)
                      </span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Scope</span>
                      <span className="text-fg-2">{selected.scope}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Action</span>
                      <span className="text-fg">{selected.recommendedAction}</span>
                    </div>
                  </div>

                  {supportingQuotes.length > 0 && (
                    <div
                      className="flex flex-col gap-2 pt-4"
                      style={{ borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <div className="flex items-center gap-2 text-caption font-medium text-fg-2">
                        <MessageSquareQuote size={14} className="text-fg-3" />
                        <span>Supporting customer quotes</span>
                      </div>
                      {supportingQuotes.map((q) => (
                        <div key={q.id} className="nx-quote-item">
                          <p className="m-0 text-small text-fg">“{q.quote}”</p>
                          <span className="text-caption text-fg-3 tnum">
                            {q.source}, {q.timestamp}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {drawerTab === 'pdp' &&
                (() => {
                  const pdp = buildPdpOptimization(selected, pdpChannel);
                  const fullText = [
                    `Title (${pdp.channelLabel}): ${pdp.title}`,
                    '',
                    'Key bullets:',
                    ...pdp.bullets.map((b) => `• ${b}`),
                    '',
                    `FAQ Q: ${pdp.faqQ}`,
                    `FAQ A: ${pdp.faqA}`,
                  ].join('\n');

                  const copyText = (text: string, which: 'title' | 'all') => {
                    navigator.clipboard?.writeText(text).catch(() => {});
                    setCopiedField(which);
                    window.setTimeout(() => setCopiedField(null), 1600);
                  };

                  return (
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-1.5">
                        <span className="text-caption font-medium text-fg-2">Target marketplace</span>
                        <PlatformPicker
                          platforms={['shopee', 'tiktok_shop', 'tokopedia']}
                          selected={[pdpChannel]}
                          columns={3}
                          onSelect={(p) => {
                            setPdpChannel(p as MarketplaceChannel);
                            setCopiedField(null);
                          }}
                        />
                      </div>

                      {/* Recommended Title Card */}
                      <div
                        className="bg-subtle flex flex-col gap-2"
                        style={{
                          padding: '14px 16px',
                          borderRadius: '12px',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-caption font-medium text-fg-2">
                            Suggested listing title
                          </span>
                          <span className="inline-flex items-center gap-2">
                            <span className="text-micro text-fg-3 tnum">{pdp.title.length} chars</span>
                            <button
                              type="button"
                              className="btn nx-btn-sm"
                              style={{ height: '24px', padding: '0 9px', fontSize: '11.5px' }}
                              onClick={() => copyText(pdp.title, 'title')}
                            >
                              {copiedField === 'title' ? <Check size={12} /> : <Copy size={12} />}
                              <span>{copiedField === 'title' ? 'Copied' : 'Copy'}</span>
                            </button>
                          </span>
                        </div>
                        <p className="m-0 text-small font-medium text-fg" style={{ lineHeight: '21px' }}>
                          {pdp.title}
                        </p>
                      </div>

                      {/* Key Bullets */}
                      <div className="flex flex-col gap-2">
                        <span className="text-caption font-medium text-fg-2">
                          Key bullet points to add
                        </span>
                        <ul className="m-0 p-0 list-none flex flex-col gap-2">
                          {pdp.bullets.map((b) => (
                            <li
                              key={b}
                              className="flex items-start gap-2.5 text-small text-fg-2"
                              style={{ lineHeight: '20px' }}
                            >
                              <span
                                className="shrink-0 rounded-full"
                                style={{
                                  width: '5px',
                                  height: '5px',
                                  marginTop: '8px',
                                  backgroundColor: 'var(--text-tertiary)',
                                }}
                              />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Pre-Purchase FAQ Snippet */}
                      <div
                        className="bg-subtle flex flex-col"
                        style={{
                          padding: '14px 16px',
                          borderRadius: '12px',
                          border: '1px solid var(--border-subtle)',
                          gap: '6px',
                        }}
                      >
                        <span className="text-micro font-medium text-fg-3">
                          Pre-purchase FAQ snippet
                        </span>
                        <div className="text-small font-medium text-fg" style={{ lineHeight: '20px' }}>
                          {pdp.faqQ}
                        </div>
                        <div className="text-caption text-fg-2" style={{ lineHeight: '19px' }}>
                          {pdp.faqA}
                        </div>
                      </div>
                    </div>
                  );
                })()}
            </div>

            <div
              className="flex items-center justify-end gap-2 px-6 py-4"
              style={{ borderTop: '1px solid var(--border-default)' }}
            >
              {drawerTab === 'pdp' &&
                (() => {
                  const pdp = buildPdpOptimization(selected, pdpChannel);
                  const fullText = [
                    `Title (${pdp.channelLabel}): ${pdp.title}`,
                    '',
                    'Key bullets:',
                    ...pdp.bullets.map((b) => `• ${b}`),
                    '',
                    `FAQ Q: ${pdp.faqQ}`,
                    `FAQ A: ${pdp.faqA}`,
                  ].join('\n');
                  return (
                    <button
                      type="button"
                      className="btn nx-btn-sm mr-auto"
                      onClick={() => {
                        navigator.clipboard?.writeText(fullText).catch(() => {});
                        setCopiedField('all');
                        window.setTimeout(() => setCopiedField(null), 1600);
                      }}
                    >
                      {copiedField === 'all' ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedField === 'all' ? 'Copied brief' : 'Copy full brief'}</span>
                    </button>
                  );
                })()}
              <button
                type="button"
                className="primary nx-btn-sm"
                onClick={() => {
                  const opp = selected;
                  setDrawerId(null);
                  if (drawerTab === 'pdp') {
                    const pdp = buildPdpOptimization(opp, pdpChannel);
                    onOpenNewDecision({
                      title: `Update ${pdp.channelLabel} listing copy for ${opp.linkedProduct.replace(/\s*\([^)]*\)$/, '')}`,
                      action: `Apply optimized title "${pdp.title}" and 3 buyer-evidence bullets on ${pdp.channelLabel}.`,
                      opportunityId: opp.id,
                      indicator: 'Conversion & pre-purchase inquiry share (%)',
                    });
                  } else {
                    onOpenNewDecision({
                      title: opp.title,
                      action: opp.recommendedAction,
                      opportunityId: opp.id,
                      indicator: 'Signal mention share (%)',
                    });
                  }
                }}
              >
                {drawerTab === 'pdp' ? 'Log listing decision' : 'Log decision'}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
