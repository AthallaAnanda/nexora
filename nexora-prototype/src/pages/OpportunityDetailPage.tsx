import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  GitBranch,
  Layers,
  MessageSquareQuote,
  Package,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  WalboxBadge,
  WalboxFilterPill,
  WalboxKpiGrid,
  WalboxSectionHeader,
  WalboxSelect,
  WalboxStatusPill,
  WalboxTabBar,
} from '../components/WalboxPrimitives';
import {
  inferPlatformFromText,
  PLATFORM_DISPLAY,
  PlatformLogo,
  PlatformPicker,
  ProductThumb,
} from '../components/BrandAssets';
import type {
  CatalogItem,
  ConversationItem,
  DecisionPrefill,
  DecisionRecord,
  EvaluationOutcome,
  LiveMentionItem,
  NavFocus,
  Opportunity,
  OpportunityStage,
  PlatformId,
  RouteId,
} from '../data/types';

export interface OpportunityDetailPageProps {
  opportunity: Opportunity;
  catalog: CatalogItem[];
  conversations: ConversationItem[];
  liveMentions: LiveMentionItem[];
  decisions: DecisionRecord[];
  onBack: () => void;
  onNavigate: (route: RouteId, focus?: NavFocus) => void;
  onOpenProduct: (catalogId: string) => void;
  onUpdateStage: (
    id: string,
    stage: OpportunityStage,
    extra?: { rejectionReason?: string; evaluationOutcome?: EvaluationOutcome }
  ) => void;
  onLogDecision: (prefill: DecisionPrefill) => void;
}

type DetailTab = 'overview' | 'voices' | 'pdp' | 'decisions';
type MarketplaceChannel = 'shopee' | 'tiktok_shop' | 'tokopedia';

function stageDotColor(stage: OpportunityStage): string {
  switch (stage) {
    case 'Testing':
      return 'var(--status-success)';
    case 'Reviewed':
      return 'var(--project-blue)';
    case 'Monitored':
      return 'var(--status-warning)';
    case 'Rejected':
      return 'var(--status-danger)';
    case 'Evaluated':
      return 'var(--status-success)';
    default:
      return 'var(--status-neutral)';
  }
}

function buildPdpOptimization(opp: Opportunity, channel: MarketplaceChannel) {
  const chLabel = PLATFORM_DISPLAY[channel].label;
  const prod = opp.linkedProduct.replace(/\s*\([^)]*\)$/, '');

  if (opp.id === 'opp-1') {
    const titles: Record<MarketplaceChannel, string> = {
      shopee:
        'VoltSync 65W GaN Travel Charger Dual-Voltage 100–240V EU/US Plug 3-Port USB-C Fast Charging',
      tokopedia:
        'VoltSync USB-C Power Hub 65W GaN — Dual-Voltage 100–240V (EU & US Travel Plug)',
      tiktok_shop:
        'VoltSync 65W Travel Hub GaN | Dual-Voltage 100–240V EU/US Plug Tanpa Konverter',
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
      shopee:
        'StrideCore Running Shoe Wide Fit 2E Charcoal — Sepatu Lari Kaki Lebar Breathable',
      tokopedia: 'StrideCore Running Shoe (Wide Fit 2E) — Charcoal Daily Trainer',
      tiktok_shop:
        'StrideCore Wide Fit 2E Running Shoe | Ruang Jari Lega untuk 10K & Daily Run',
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

export const OpportunityDetailPage: React.FC<OpportunityDetailPageProps> = ({
  opportunity,
  catalog,
  conversations,
  liveMentions,
  decisions,
  onBack,
  onNavigate,
  onOpenProduct,
  onUpdateStage,
  onLogDecision,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [pdpChannel, setPdpChannel] = useState<MarketplaceChannel>('shopee');
  const [copiedField, setCopiedField] = useState<'title' | 'all' | null>(null);
  const [voiceFilter, setVoiceFilter] = useState<string>('all');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectDraft, setRejectDraft] = useState(opportunity.rejectionReason ?? '');

  const productKeyword = opportunity.linkedProduct.toLowerCase().split(' ')[0] ?? '';

  const matchedCatalogItem = useMemo(() => {
    if (opportunity.skuMatch === 'No Matching SKU') return null;
    return (
      catalog.find(
        (c) =>
          opportunity.linkedProduct.toLowerCase().includes(c.parentProduct.toLowerCase()) ||
          c.parentProduct.toLowerCase().includes(productKeyword) ||
          (c.sku !== 'UNMAPPED' &&
            opportunity.linkedProduct.toLowerCase().includes(c.sku.toLowerCase()))
      ) ?? null
    );
  }, [catalog, opportunity, productKeyword]);

  const supportingVoices = useMemo(() => {
    const matchedConvs = conversations
      .filter(
        (c) =>
          c.intent !== 'Incentivized / Excluded' &&
          (c.quote.toLowerCase().includes(productKeyword) ||
            (matchedCatalogItem && c.candidateSku === matchedCatalogItem.sku) ||
            opportunity.title.toLowerCase().includes(c.candidateSku.toLowerCase()))
      )
      .map((c) => ({
        id: `conv-${c.id}`,
        platform: inferPlatformFromText(c.source) ?? ('tiktok' as PlatformId),
        sourceLabel: c.source,
        author: c.evidenceId,
        time: c.timestamp,
        quote: c.quote,
        intent: c.intent,
        conversationId: c.id as string | undefined,
      }));

    const matchedMentions = liveMentions
      .filter(
        (m) =>
          m.text.toLowerCase().includes(productKeyword) ||
          (matchedCatalogItem && m.linkedSku === matchedCatalogItem.sku)
      )
      .map((m) => ({
        id: `men-${m.id}`,
        platform: m.platform,
        sourceLabel: `${m.contentType} · ${m.sourceKind}`,
        author: m.authorHandle,
        time: m.publishedAgo,
        quote: m.text,
        intent: m.signalTag,
        conversationId: undefined as string | undefined,
      }));

    const combined = [...matchedConvs, ...matchedMentions];
    if (combined.length > 0) return combined;
    return conversations
      .filter((c) => c.intent === 'Active Demand')
      .slice(0, 3)
      .map((c) => ({
        id: `conv-${c.id}`,
        platform: inferPlatformFromText(c.source) ?? ('tiktok' as PlatformId),
        sourceLabel: c.source,
        author: c.evidenceId,
        time: c.timestamp,
        quote: c.quote,
        intent: c.intent,
        conversationId: c.id as string | undefined,
      }));
  }, [conversations, liveMentions, productKeyword, matchedCatalogItem, opportunity.title]);

  const filteredVoices = useMemo(
    () =>
      supportingVoices.filter((v) =>
        voiceFilter === 'all' ? true : v.intent === voiceFilter
      ),
    [supportingVoices, voiceFilter]
  );

  const linkedDecisions = useMemo(() => {
    return decisions.filter(
      (d) =>
        d.title.toLowerCase().includes(productKeyword) ||
        d.action.toLowerCase().includes(productKeyword) ||
        opportunity.title.toLowerCase().includes(d.title.toLowerCase().slice(0, 14))
    );
  }, [decisions, productKeyword, opportunity.title]);

  const pdpDraft = useMemo(
    () => buildPdpOptimization(opportunity, pdpChannel),
    [opportunity, pdpChannel]
  );

  const handleCopy = (field: 'title' | 'all', text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(field);
    window.setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
  };

  const handleStageSelect = (nextStage: OpportunityStage) => {
    if (nextStage === 'Rejected') {
      setShowRejectBox(true);
      return;
    }
    setShowRejectBox(false);
    onUpdateStage(opportunity.id, nextStage);
  };

  const satDelta =
    opportunity.aspectSatisfactionPct !== null && opportunity.benchmarkSatisfactionPct !== null
      ? opportunity.aspectSatisfactionPct - opportunity.benchmarkSatisfactionPct
      : null;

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
          <span>Opportunities</span>
        </button>
        <span className="text-fg-3">/</span>
        <span className="text-fg font-medium truncate">{opportunity.title}</span>
      </div>

      {/* 2. Walbox Hero Header Row (Decluttered, 1 calm status pill, 2-part subtitle) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ProductThumb
            nameOrSku={opportunity.linkedProduct || opportunity.title}
            alt={opportunity.title}
            size={44}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                className="text-display font-semibold m-0 text-fg truncate"
                style={{ lineHeight: '28px' }}
              >
                {opportunity.title}
              </h1>
              <WalboxStatusPill
                label={opportunity.stage}
                dotColor={stageDotColor(opportunity.stage)}
              />
            </div>
            <p className="m-0 mt-1 text-small text-fg-2 truncate">
              {opportunity.category} · {opportunity.segment}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn" onClick={() => onNavigate('ai-analyst')}>
            <Sparkles size={14} strokeWidth={1.8} />
            <span>Ask AI</span>
          </button>
          <button
            type="button"
            className="primary"
            onClick={() =>
              onLogDecision({
                title: opportunity.title,
                action: opportunity.recommendedAction,
                indicator: `Demand share (${opportunity.demandSharePct}%) & conversion for ${opportunity.linkedProduct}`,
              })
            }
          >
            <Plus size={15} />
            <span>Log decision</span>
          </button>
        </div>
      </div>

      {/* 3. Full-Width Walbox Sub-Navigation Tabs */}
      <div
        className="w-full flex flex-wrap items-center justify-between gap-3"
        style={{ borderBottom: '1px solid var(--border-default)' }}
      >
        <div style={{ marginBottom: '-1px' }}>
          <WalboxTabBar<DetailTab>
            ariaLabel="Opportunity detail sections"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { id: 'overview', label: 'Overview' },
              { id: 'voices', label: 'Voices & Evidence', count: supportingVoices.length },
              { id: 'pdp', label: 'Listing Optimizer' },
              { id: 'decisions', label: 'Decisions & Impact', count: linkedDecisions.length },
            ]}
          />
        </div>
      </div>

      {/* ==================== TAB 1: OVERVIEW (1:1 Walbox Project Detail) ==================== */}
      {activeTab === 'overview' && (
        <div className="nx-detail-split">
          {/* Left Main Column */}
          <div className="flex flex-col gap-4 min-w-0">
            {/* About this opportunity + 4 quiet Walbox stat tiles */}
            <section className="panel flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-subtitle font-medium m-0 text-fg">About this opportunity</h2>
                <span className="text-caption text-fg-3">{opportunity.analysisVersion}</span>
              </div>

              <p
                className="m-0 text-small text-fg-2 leading-relaxed"
                style={{ maxWidth: '68ch' }}
              >
                {opportunity.need} {opportunity.rationale}
              </p>

              <div className="nx-stat-strip-4">
                <div className="bg-subtle p-3.5" style={{ borderRadius: '12px' }}>
                  <div className="text-caption text-fg-2">Demand share</div>
                  <div className="text-body font-semibold text-fg mt-1 tnum">
                    {opportunity.demandSharePct}%
                  </div>
                  <div className="text-micro text-fg-2 mt-0.5">Category signals</div>
                </div>

                <div className="bg-subtle p-3.5" style={{ borderRadius: '12px' }}>
                  <div className="text-caption text-fg-2">Evidence</div>
                  <div className="text-body font-semibold text-fg mt-1 tnum">
                    {opportunity.proEvidenceCount}
                  </div>
                  <div className="text-micro text-fg-2 mt-0.5 tnum">
                    {opportunity.independentSources} independent sources
                  </div>
                </div>

                <div className="bg-subtle p-3.5" style={{ borderRadius: '12px' }}>
                  <div className="text-caption text-fg-2">Satisfaction</div>
                  <div className="text-body font-semibold text-fg mt-1 tnum">
                    {opportunity.aspectSatisfactionPct !== null
                      ? `${opportunity.aspectSatisfactionPct}%`
                      : 'N/A'}
                  </div>
                  <div
                    className={`text-micro mt-0.5 tnum ${
                      satDelta !== null && satDelta < 0
                        ? 'text-fg-danger'
                        : satDelta !== null && satDelta > 0
                        ? 'text-fg-success'
                        : 'text-fg-2'
                    }`}
                  >
                    {satDelta !== null
                      ? `${satDelta > 0 ? '+' : ''}${satDelta}pp vs benchmark`
                      : 'Insufficient data'}
                  </div>
                </div>

                <div className="bg-subtle p-3.5" style={{ borderRadius: '12px' }}>
                  <div className="text-caption text-fg-2">Effort & track</div>
                  <div className="text-body font-semibold text-fg mt-1">
                    {opportunity.effort}
                  </div>
                  <div className="text-micro text-fg-2 mt-0.5">
                    {opportunity.listType === 'ready' ? 'Ready to test' : 'Monitor'}
                  </div>
                </div>
              </div>
            </section>

            {/* Supporting Buyer Voices */}
            <section className="panel flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-subtitle font-medium m-0 text-fg">Supporting voices</h2>
                  <WalboxBadge tone="neutral">{supportingVoices.length}</WalboxBadge>
                </div>
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer inline-flex items-center gap-1"
                  onClick={() => setActiveTab('voices')}
                >
                  <span>View all</span>
                  <ArrowUpRight size={13} />
                </button>
              </div>
              <div className="flex flex-col">
                {supportingVoices.slice(0, 3).map((v, idx) => (
                  <div
                    key={v.id}
                    className={`flex flex-col gap-1.5 py-2.5 ${idx > 0 ? 'nx-detail-divider' : ''}`}
                  >
                    <div className="flex items-center gap-2 text-caption text-fg-2">
                      <PlatformLogo platform={v.platform} size="xs" />
                      <span className="font-medium text-fg">{v.author}</span>
                      <span>· {v.sourceLabel}</span>
                      <span className="ml-auto text-fg-3">{v.time}</span>
                    </div>
                    <p className="m-0 text-small text-fg-2 leading-relaxed">“{v.quote}”</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right Context Sidebar (340px) */}
          <div className="flex flex-col gap-4 min-w-0">
            {/* Recommended Action Sparkle Callout (1:1 Walbox) */}
            <section className="panel flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-fg-2">
                  <Sparkles size={14} strokeWidth={1.8} />
                </span>
                <h2 className="text-body font-medium m-0 text-fg">Recommended action</h2>
              </div>
              <p className="m-0 text-small text-fg-2 leading-relaxed">
                {opportunity.recommendedAction}
              </p>
              <button
                type="button"
                className="self-start border-0 bg-transparent p-0 text-caption font-medium text-fg hover:underline cursor-pointer inline-flex items-center gap-1"
                onClick={() => setActiveTab('pdp')}
              >
                <span>Open Listing Optimizer</span>
                <ArrowUpRight size={12} />
              </button>
            </section>

            {/* Workflow Stage */}
            <section className="panel flex flex-col gap-3">
              <h2 className="text-subtitle font-medium m-0 text-fg">Workflow stage</h2>
              <WalboxSelect<OpportunityStage>
                variant="field"
                ariaLabel="Opportunity workflow stage"
                value={opportunity.stage}
                onChange={handleStageSelect}
                options={[
                  { value: 'New', label: 'New', dotColor: 'var(--status-neutral)' },
                  { value: 'Reviewed', label: 'Reviewed', dotColor: 'var(--project-blue)' },
                  { value: 'Testing', label: 'Testing', dotColor: 'var(--status-success)' },
                  { value: 'Monitored', label: 'Monitor', dotColor: 'var(--status-warning)' },
                  { value: 'Rejected', label: 'Rejected', dotColor: 'var(--status-danger)' },
                ]}
              />

              {showRejectBox && (
                <div className="flex flex-col gap-2 pt-1">
                  <textarea
                    rows={2}
                    className="nx-textarea"
                    placeholder="Reason for rejecting this opportunity..."
                    value={rejectDraft}
                    onChange={(e) => setRejectDraft(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => setShowRejectBox(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="primary sm"
                      onClick={() => {
                        onUpdateStage(opportunity.id, 'Rejected', {
                          rejectionReason: rejectDraft.trim() || 'Deprioritized by team.',
                        });
                        setShowRejectBox(false);
                      }}
                    >
                      Confirm reject
                    </button>
                  </div>
                </div>
              )}

              {opportunity.owner && (
                <div className="text-caption text-fg-2 flex items-center justify-between pt-1">
                  <span>Owner</span>
                  <span className="font-medium text-fg">{opportunity.owner}</span>
                </div>
              )}
              {opportunity.reviewDate && (
                <div className="text-caption text-fg-2 flex items-center justify-between">
                  <span>Review date</span>
                  <span className="font-medium text-fg tnum">{opportunity.reviewDate}</span>
                </div>
              )}
            </section>

            {/* Linked Catalog SKU */}
            <section className="panel flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-subtitle font-medium m-0 text-fg">Linked SKU</h2>
                <WalboxStatusPill
                  label={opportunity.skuMatch}
                  dotColor={
                    opportunity.skuMatch === 'Confirmed SKU'
                      ? 'var(--status-success)'
                      : opportunity.skuMatch === 'Ambiguous SKU'
                      ? 'var(--status-warning)'
                      : 'var(--status-danger)'
                  }
                />
              </div>

              {matchedCatalogItem ? (
                <button
                  type="button"
                  onClick={() => onOpenProduct(matchedCatalogItem.id)}
                  className="nx-detail-row cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductThumb
                      nameOrSku={`${matchedCatalogItem.parentProduct} ${matchedCatalogItem.sku}`}
                      alt={matchedCatalogItem.parentProduct}
                      size={36}
                    />
                    <div className="min-w-0">
                      <div className="text-small font-medium text-fg truncate">
                        {matchedCatalogItem.parentProduct}
                      </div>
                      <div className="text-caption text-fg-3 truncate">
                        {matchedCatalogItem.sku}
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight size={14} className="text-fg-3 shrink-0" />
                </button>
              ) : (
                <div className="bg-subtle p-3 flex flex-col gap-2" style={{ borderRadius: '10px' }}>
                  <div className="text-small font-medium text-fg">{opportunity.linkedProduct}</div>
                  <p className="m-0 text-caption text-fg-2">
                    No active master SKU matched yet — candidate for new variant or listing mapping.
                  </p>
                  <button
                    type="button"
                    className="btn sm self-start"
                    onClick={() => onNavigate('catalog')}
                  >
                    Open Products & Stores
                  </button>
                </div>
              )}
            </section>

            {/* Linked Decisions */}
            <section className="panel flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-subtitle font-medium m-0 text-fg">Linked decisions</h2>
                  <WalboxBadge tone="neutral">{linkedDecisions.length}</WalboxBadge>
                </div>
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer inline-flex items-center gap-1"
                  onClick={() => setActiveTab('decisions')}
                >
                  <span>View all</span>
                  <ArrowUpRight size={13} />
                </button>
              </div>

              {linkedDecisions.length > 0 ? (
                <div className="flex flex-col">
                  {linkedDecisions.slice(0, 3).map((dec, idx) => (
                    <div key={dec.id} className={idx > 0 ? 'nx-detail-divider' : undefined}>
                      <button
                        type="button"
                        onClick={() => onNavigate('decisions', { decisionId: dec.id })}
                        className="nx-detail-row cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-small font-medium text-fg truncate">{dec.title}</div>
                          <div className="text-caption text-fg-3 mt-0.5 truncate">
                            {dec.owner} · Review {dec.reviewDate}
                          </div>
                        </div>
                        <WalboxStatusPill
                          label={dec.outcome ?? dec.status}
                          dotColor={
                            dec.outcome === 'Continue'
                              ? 'var(--status-success)'
                              : dec.outcome === 'Stop'
                              ? 'var(--status-danger)'
                              : 'var(--project-blue)'
                          }
                        />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 py-1 text-small text-fg-3">
                  No commercial decisions logged yet.
                </p>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: VOICES & EVIDENCE ==================== */}
      {activeTab === 'voices' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <WalboxFilterPill
              label="Signal"
              value={voiceFilter}
              defaultValue="all"
              options={[
                { value: 'all', label: 'All signals' },
                {
                  value: 'Active Demand',
                  label: 'Active Demand',
                  dotColor: 'var(--status-success)',
                },
                {
                  value: 'Service / Order Issue',
                  label: 'Service / Order Issue',
                  dotColor: 'var(--status-danger)',
                },
                {
                  value: 'Product Issue',
                  label: 'Product Issue',
                  dotColor: 'var(--status-danger)',
                },
                {
                  value: 'Usage Context',
                  label: 'Usage Context',
                  dotColor: 'var(--project-blue)',
                },
              ]}
              onChange={setVoiceFilter}
            />
          </div>

          <section className="panel flex flex-col gap-3">
            <WalboxSectionHeader
              icon={MessageSquareQuote}
              title="Supporting voices & evidence"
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
                        <span className="text-caption text-fg-3">· {v.sourceLabel}</span>
                        <span className="text-caption text-fg-3">· {v.time}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <WalboxStatusPill
                          label={v.intent}
                          dotColor={
                            v.intent.includes('Issue')
                              ? 'var(--status-danger)'
                              : 'var(--status-success)'
                          }
                        />
                        {v.conversationId && (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() =>
                              onNavigate('conversations', { conversationId: v.conversationId })
                            }
                          >
                            Open in Inbox
                          </button>
                        )}
                      </div>
                    </div>
                    <p
                      className="m-0 text-small text-fg leading-relaxed"
                      style={{ maxWidth: '72ch' }}
                    >
                      “{v.quote}”
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-10 text-center text-small text-fg-3">
                No evidence quotes match the selected filter.
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 3: LISTING OPTIMIZER (FULL-WIDTH PDP) ==================== */}
      {activeTab === 'pdp' && (
        <div className="nx-detail-split">
          <section className="panel flex flex-col gap-4">
            <WalboxSectionHeader icon={FileText} title="Marketplace listing copy" />

            <div className="flex flex-col gap-2">
              <div className="text-caption font-medium text-fg-2">Target marketplace</div>
              <PlatformPicker
                platforms={['shopee', 'tiktok_shop', 'tokopedia']}
                selected={[pdpChannel]}
                columns={3}
                onSelect={(next) => setPdpChannel(next as MarketplaceChannel)}
              />
            </div>

            <div
              className="bg-subtle p-4 flex flex-col gap-2"
              style={{ borderRadius: '12px' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-caption font-medium text-fg-2">
                  <Sparkles size={13} />
                  <span>Suggested listing title ({pdpDraft.channelLabel})</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-micro text-fg-3 tnum">{pdpDraft.title.length} chars</span>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => handleCopy('title', pdpDraft.title)}
                  >
                    {copiedField === 'title' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedField === 'title' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
              <div className="text-body font-semibold text-fg leading-snug">{pdpDraft.title}</div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="text-caption font-medium text-fg-2">Key bullet points to add</div>
              <ul className="m-0 pl-5 flex flex-col gap-2 text-small text-fg leading-relaxed">
                {pdpDraft.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>

            <div
              className="bg-subtle p-4 flex flex-col gap-1.5"
              style={{ borderRadius: '12px' }}
            >
              <div className="text-caption font-medium text-fg-2">Pre-purchase FAQ snippet</div>
              <div className="text-small font-semibold text-fg">{pdpDraft.faqQ}</div>
              <p className="m-0 text-small text-fg-2 leading-relaxed">{pdpDraft.faqA}</p>
            </div>
          </section>

          <section className="panel flex flex-col gap-4">
            <WalboxSectionHeader icon={CheckCircle2} title="Listing readiness" />

            <p className="m-0 text-caption text-fg-2">
              Generated from {opportunity.proEvidenceCount} verified buyer signals on{' '}
              {opportunity.scope}.
            </p>

            <div className="flex flex-col gap-2.5 text-small">
              <div className="flex items-center gap-2 text-fg">
                <CheckCircle2 size={15} className="text-fg-success shrink-0" />
                <span>Title within {pdpDraft.channelLabel} search limit (≤120 chars)</span>
              </div>
              <div className="flex items-center gap-2 text-fg">
                <CheckCircle2 size={15} className="text-fg-success shrink-0" />
                <span>Addresses top pre-purchase objection directly in bullets</span>
              </div>
              <div className="flex items-center gap-2 text-fg">
                <CheckCircle2 size={15} className="text-fg-success shrink-0" />
                <span>FAQ snippet ready for storefront Q&A & chat auto-reply</span>
              </div>
            </div>

            <div className="nx-detail-divider pt-3 flex flex-col gap-2">
              <button
                type="button"
                className="primary w-full justify-center"
                onClick={() =>
                  onLogDecision({
                    title: `Update ${pdpDraft.channelLabel} PDP copy for ${opportunity.linkedProduct}`,
                    action: `Apply optimized title ("${pdpDraft.title}") + 3 bullets + FAQ snippet on ${pdpDraft.channelLabel}.`,
                    indicator: `Listing conversion & pre-purchase inquiries (${opportunity.demandSharePct}% demand share)`,
                  })
                }
              >
                <Plus size={15} />
                <span>Log listing decision</span>
              </button>
              <button
                type="button"
                className="btn w-full justify-center"
                onClick={() => {
                  const fullBrief = [
                    `Marketplace: ${pdpDraft.channelLabel}`,
                    `Title: ${pdpDraft.title}`,
                    '',
                    'Bullets:',
                    ...pdpDraft.bullets.map((b) => `- ${b}`),
                    '',
                    `FAQ Q: ${pdpDraft.faqQ}`,
                    `FAQ A: ${pdpDraft.faqA}`,
                  ].join('\n');
                  handleCopy('all', fullBrief);
                }}
              >
                {copiedField === 'all' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedField === 'all' ? 'Brief copied' : 'Copy full brief'}</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: DECISIONS & IMPACT ==================== */}
      {activeTab === 'decisions' && (
        <section className="panel flex flex-col gap-4">
          <WalboxSectionHeader
            icon={GitBranch}
            title="Decisions linked to this opportunity"
            meta={String(linkedDecisions.length)}
            right={
              <button
                type="button"
                className="primary sm"
                onClick={() =>
                  onLogDecision({
                    title: opportunity.title,
                    action: opportunity.recommendedAction,
                    indicator: `Demand share (${opportunity.demandSharePct}%) for ${opportunity.linkedProduct}`,
                  })
                }
              >
                <Plus size={14} />
                <span>Log decision</span>
              </button>
            }
          />

          {linkedDecisions.length > 0 ? (
            <div className="flex flex-col">
              {linkedDecisions.map((dec, idx) => (
                <div key={dec.id} className={idx > 0 ? 'nx-detail-divider' : undefined}>
                  <button
                    type="button"
                    onClick={() => onNavigate('decisions', { decisionId: dec.id })}
                    className="nx-detail-row cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-small font-medium text-fg truncate">{dec.title}</div>
                      <p className="m-0 mt-0.5 text-caption text-fg-2 truncate">{dec.action}</p>
                      <div className="text-micro text-fg-3 mt-1 tnum">
                        Owner: {dec.owner} · {dec.baselineLabel} ({dec.baselineNum}/
                        {dec.baselineDenom}) → Current ({dec.currentNum}/{dec.currentDenom}) ·
                        Review {dec.reviewDate}
                      </div>
                    </div>
                    <WalboxStatusPill
                      label={dec.outcome ?? dec.status}
                      dotColor={
                        dec.outcome === 'Continue'
                          ? 'var(--status-success)'
                          : dec.outcome === 'Stop'
                          ? 'var(--status-danger)'
                          : 'var(--project-blue)'
                      }
                    />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center text-small text-fg-3">
              No commercial decisions logged for this opportunity yet.
            </div>
          )}
        </section>
      )}
    </div>
  );
};
