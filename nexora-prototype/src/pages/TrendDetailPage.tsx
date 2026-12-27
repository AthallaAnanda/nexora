import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Film,
  Flame,
  Layers,
  MessageSquare,
  Package,
  Plus,
  Radar,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  WalboxBadge,
  WalboxFilterPill,
  WalboxKpiGrid,
  WalboxSectionHeader,
  WalboxStatusPill,
  WalboxTabBar,
} from '../components/WalboxPrimitives';
import {
  inferPlatformFromText,
  inferPlatformsFromText,
  PLATFORM_DISPLAY,
  PlatformLogo,
  ProductThumb,
} from '../components/BrandAssets';
import type {
  CatalogItem,
  ConversationItem,
  DecisionPrefill,
  LiveMentionItem,
  NavFocus,
  Opportunity,
  PlatformId,
  RouteId,
  TrendRecord,
  WatchlistUnit,
} from '../data/types';

export interface TrendDetailPageProps {
  trend: TrendRecord;
  catalog: CatalogItem[];
  opportunities: Opportunity[];
  liveMentions: LiveMentionItem[];
  conversations: ConversationItem[];
  onBack: () => void;
  onNavigate: (route: RouteId, focus?: NavFocus) => void;
  onOpenProduct: (catalogId: string) => void;
  onOpenOpportunity: (oppId: string) => void;
  onLogDecision: (prefill: DecisionPrefill) => void;
  onAddWatchlistUnit?: (unit: WatchlistUnit) => void;
  onSendMentionToInbox?: (mention: LiveMentionItem) => void;
}

type DetailTab = 'overview' | 'signals' | 'impact';

function trendStatusDot(status: TrendRecord['status']): string {
  switch (status) {
    case 'Verified Lift':
      return 'var(--status-success)';
    case 'Single-Thread Concentrated':
      return 'var(--status-warning)';
    case 'Volume Up · Share Down':
      return 'var(--status-danger)';
    case 'New Signal':
      return 'var(--project-blue)';
    default:
      return 'var(--status-neutral)';
  }
}

export const TrendDetailPage: React.FC<TrendDetailPageProps> = ({
  trend,
  catalog,
  opportunities,
  liveMentions,
  conversations,
  onBack,
  onNavigate,
  onOpenProduct,
  onOpenOpportunity,
  onLogDecision,
  onAddWatchlistUnit,
  onSendMentionToInbox,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [excludeTopThread, setExcludeTopThread] = useState(false);
  const [signalTypeFilter, setSignalTypeFilter] = useState<'all' | 'video' | 'text'>('all');
  const [watchAdded, setWatchAdded] = useState(false);

  const platforms = useMemo(() => inferPlatformsFromText(trend.source), [trend.source]);

  const keywords = useMemo(
    () =>
      trend.topic
        .toLowerCase()
        .split(/[\s/–—,-]+/)
        .filter((w) => w.length >= 4),
    [trend.topic]
  );

  const metrics = useMemo(() => {
    const effNumB =
      excludeTopThread && trend.topThreadCount !== null
        ? Math.max(0, trend.uniqueB - trend.topThreadCount)
        : trend.uniqueB;
    const effDenomB =
      excludeTopThread && trend.topThreadDenom !== null
        ? Math.max(1, trend.denomB - trend.topThreadDenom)
        : trend.denomB;

    const shareA = trend.denomA > 0 ? (trend.uniqueA / trend.denomA) * 100 : null;
    const shareB = effDenomB > 0 ? (effNumB / effDenomB) * 100 : null;
    const shareDiff = shareA !== null && shareB !== null ? shareB - shareA : null;
    const volPct =
      trend.uniqueA > 0 && effDenomB > 0
        ? Math.round(((effNumB - trend.uniqueA) / trend.uniqueA) * 100)
        : null;
    const topThreadShare =
      trend.topThreadCount !== null && trend.uniqueB > 0
        ? Math.round((trend.topThreadCount / trend.uniqueB) * 100)
        : null;

    return { effNumB, effDenomB, shareA, shareB, shareDiff, volPct, topThreadShare };
  }, [trend, excludeTopThread]);

  const platformBreakdown = useMemo(() => {
    const weights = platforms.map((_, i) => Math.max(1, platforms.length - i + (i === 0 ? 1 : 0)));
    const totalW = weights.reduce((a, b) => a + b, 0);
    return platforms.map((p, i) => {
      const sharePct = Math.round((weights[i] / totalW) * 100);
      const count = Math.max(1, Math.round((metrics.effNumB * weights[i]) / totalW));
      return { platform: p, label: PLATFORM_DISPLAY[p].label, sharePct, count };
    });
  }, [platforms, metrics.effNumB]);

  const affectedProducts = useMemo(() => {
    const direct = catalog.filter((c) => {
      const hay = `${c.parentProduct} ${c.variant} ${c.category} ${c.attributes}`.toLowerCase();
      return (
        c.category.toLowerCase() === trend.category.toLowerCase() ||
        keywords.some((k) => hay.includes(k))
      );
    });
    return direct.slice(0, 6);
  }, [catalog, trend.category, keywords]);

  const linkedOpportunities = useMemo(() => {
    const direct = opportunities.filter((o) => {
      const hay = `${o.title} ${o.need} ${o.category} ${o.linkedProduct}`.toLowerCase();
      return (
        o.category.toLowerCase() === trend.category.toLowerCase() ||
        keywords.some((k) => hay.includes(k))
      );
    });
    return direct.slice(0, 5);
  }, [opportunities, trend.category, keywords]);

  const matchedSignals = useMemo(() => {
    const mentions = liveMentions
      .filter((m) => {
        const hay = `${m.text} ${m.matchedUnit} ${m.campaignName ?? ''}`.toLowerCase();
        return platforms.includes(m.platform) || keywords.some((k) => hay.includes(k));
      })
      .map((m) => ({
        id: `m-${m.id}`,
        isVideo: Boolean(m.video),
        platform: m.platform,
        author: m.authorHandle,
        meta: `${m.contentType} · ${m.sourceKind}`,
        time: m.publishedAgo,
        text: m.text,
        tag: m.signalTag,
        hook: m.video?.keyMoments[0]?.text,
        views: m.metrics.views,
        likes: m.metrics.likes,
        comments: m.metrics.comments,
        rawMention: m as LiveMentionItem | undefined,
      }));

    const convs = conversations
      .filter((c) => {
        const hay = `${c.quote} ${c.rationale}`.toLowerCase();
        return keywords.some((k) => hay.includes(k));
      })
      .map((c) => ({
        id: `c-${c.id}`,
        isVideo: false,
        platform: inferPlatformFromText(c.source) ?? platforms[0] ?? ('tiktok' as PlatformId),
        author: c.evidenceId,
        meta: `Inbox · ${c.source}`,
        time: c.timestamp,
        text: c.quote,
        tag: c.intent,
        hook: undefined as string | undefined,
        views: undefined as number | undefined,
        likes: undefined as number | undefined,
        comments: undefined as number | undefined,
        rawMention: undefined as LiveMentionItem | undefined,
      }));

    return [...mentions, ...convs].slice(0, 12);
  }, [liveMentions, conversations, platforms, keywords]);

  const filteredSignals = useMemo(
    () =>
      matchedSignals.filter((s) => {
        if (signalTypeFilter === 'video') return s.isVideo;
        if (signalTypeFilter === 'text') return !s.isVideo;
        return true;
      }),
    [matchedSignals, signalTypeFilter]
  );

  const topVideoSignal = useMemo(
    () => matchedSignals.find((s) => s.isVideo) ?? null,
    [matchedSignals]
  );

  const handleTrackWatchlist = () => {
    if (!onAddWatchlistUnit || watchAdded) return;
    onAddWatchlistUnit({
      id: `wl-trend-${Date.now()}`,
      type: 'Keyword',
      label: trend.topic,
      queryOrRef: trend.topic,
      platforms,
      signals24h: metrics.effNumB,
      emailEnabled: true,
      state: 'Active',
      lastTriggered: 'Just now',
      recentTriggers: [
        {
          id: `tr-${Date.now()}`,
          time: 'Just now',
          matches: metrics.effNumB,
          summary: `Added from Market Trend "${trend.topic}" (${trend.status}).`,
        },
      ],
    });
    setWatchAdded(true);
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
          <span>Market Insights</span>
        </button>
        <span className="text-fg-3">/</span>
        <span className="text-fg font-medium truncate">{trend.topic}</span>
      </div>

      {/* 2. Walbox Hero Header Row (Decluttered, 1 calm status pill, 2-part subtitle) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className="grid place-items-center shrink-0 bg-surface border border-line"
            style={{ width: '44px', height: '44px', borderRadius: '12px' }}
          >
            {platforms[0] ? (
              <PlatformLogo platform={platforms[0]} size="md" />
            ) : (
              <Activity size={20} className="text-fg-2" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                className="text-display font-semibold m-0 text-fg truncate"
                style={{ lineHeight: '28px' }}
              >
                {trend.topic}
              </h1>
              <WalboxStatusPill
                label={
                  trend.status === 'Single-Thread Concentrated' ? 'Concentrated' : trend.status
                }
                dotColor={trendStatusDot(trend.status)}
              />
            </div>
            <p className="m-0 mt-1 text-small text-fg-2 truncate">
              {trend.category} · {trend.periodA} → {trend.periodB}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onAddWatchlistUnit && (
            <button
              type="button"
              className="btn"
              disabled={watchAdded}
              onClick={handleTrackWatchlist}
            >
              <Radar size={14} strokeWidth={1.8} />
              <span>{watchAdded ? 'In Watchlist' : 'Track in Watchlist'}</span>
            </button>
          )}
          <button type="button" className="btn" onClick={() => onNavigate('ai-analyst')}>
            <Sparkles size={14} strokeWidth={1.8} />
            <span>Ask AI</span>
          </button>
          <button
            type="button"
            className="primary"
            onClick={() =>
              onLogDecision({
                title: `Respond to rising trend: ${trend.topic}`,
                action: `Align PDP copy, campaign creative, or stock allocation for ${trend.category} around "${trend.topic}".`,
                indicator: `Topic share (${metrics.shareB !== null ? `${metrics.shareB.toFixed(1)}%` : 'N/A'}) across ${trend.source}`,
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
            ariaLabel="Trend detail sections"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { id: 'overview', label: 'Overview' },
              { id: 'signals', label: 'Signals & Videos', count: matchedSignals.length },
              {
                id: 'impact',
                label: 'Products & Opportunities',
                count: affectedProducts.length + linkedOpportunities.length,
              },
            ]}
          />
        </div>
        {trend.topThreadCount !== null && (
          <div className="pb-2">
            <button
              type="button"
              className="filter-pill cursor-pointer"
              aria-pressed={excludeTopThread}
              onClick={() => setExcludeTopThread((v) => !v)}
            >
              Exclude top viral thread ({trend.topThreadCount})
            </button>
          </div>
        )}
      </div>

      {/* ==================== TAB 1: OVERVIEW (1:1 Walbox Project Detail) ==================== */}
      {activeTab === 'overview' && (
        <div className="nx-detail-split">
          {/* Left Main Column */}
          <div className="flex flex-col gap-4 min-w-0">
            {/* Trend Analysis + 4 Quiet Walbox Stat Tiles */}
            <section className="panel flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-subtitle font-medium m-0 text-fg">Trend analysis</h2>
                <span className="text-caption text-fg-3">
                  {excludeTopThread ? 'Top viral thread excluded' : 'All verified threads'}
                </span>
              </div>

              <p
                className="m-0 text-small text-fg-2 leading-relaxed"
                style={{ maxWidth: '68ch' }}
              >
                {trend.note}
              </p>

              <div className="nx-stat-strip-4">
                <div className="bg-subtle p-3.5" style={{ borderRadius: '12px' }}>
                  <div className="text-caption text-fg-2">Baseline ({trend.periodA})</div>
                  <div className="text-body font-semibold text-fg mt-1 tnum">
                    {metrics.shareA !== null ? `${metrics.shareA.toFixed(1)}%` : 'N/A'}
                  </div>
                  <div className="text-micro text-fg-2 mt-0.5 tnum">
                    {trend.uniqueA} / {trend.denomA} threads
                  </div>
                </div>

                <div className="bg-subtle p-3.5" style={{ borderRadius: '12px' }}>
                  <div className="text-caption text-fg-2">Current ({trend.periodB})</div>
                  <div className="text-body font-semibold text-fg mt-1 tnum">
                    {metrics.shareB !== null ? `${metrics.shareB.toFixed(1)}%` : 'N/A'}
                  </div>
                  <div className="text-micro text-fg-2 mt-0.5 tnum">
                    {metrics.effNumB} / {metrics.effDenomB} threads
                  </div>
                </div>

                <div className="bg-subtle p-3.5" style={{ borderRadius: '12px' }}>
                  <div className="text-caption text-fg-2">Share lift</div>
                  <div
                    className={`text-body font-semibold mt-1 tnum ${
                      metrics.shareDiff !== null && metrics.shareDiff > 0
                        ? 'text-fg-success'
                        : metrics.shareDiff !== null && metrics.shareDiff < 0
                        ? 'text-fg-danger'
                        : 'text-fg'
                    }`}
                  >
                    {metrics.shareDiff !== null
                      ? `${metrics.shareDiff > 0 ? '+' : ''}${metrics.shareDiff.toFixed(1)}pp`
                      : 'N/A'}
                  </div>
                  <div className="text-micro text-fg-2 mt-0.5 tnum">
                    {metrics.volPct !== null
                      ? `${metrics.volPct > 0 ? '+' : ''}${metrics.volPct}% volume`
                      : 'Insufficient baseline'}
                  </div>
                </div>

                <div className="bg-subtle p-3.5" style={{ borderRadius: '12px' }}>
                  <div className="text-caption text-fg-2">Distinct threads</div>
                  <div className="text-body font-semibold text-fg mt-1 tnum">
                    {trend.threadCount ?? '—'}
                  </div>
                  <div className="text-micro text-fg-2 mt-0.5 tnum">
                    {metrics.topThreadShare !== null
                      ? `Top thread: ${metrics.topThreadShare}%`
                      : 'Broad spread'}
                  </div>
                </div>
              </div>
            </section>

            {/* Cross-Platform Signal Mix */}
            <section className="panel flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-subtitle font-medium m-0 text-fg">
                    Cross-platform signal mix
                  </h2>
                  <WalboxBadge tone="neutral">{platforms.length}</WalboxBadge>
                </div>
              </div>
              <div className="flex flex-col gap-3">
                {platformBreakdown.map((row) => (
                  <div key={row.platform} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-small">
                      <span className="inline-flex items-center gap-2 font-medium text-fg">
                        <PlatformLogo platform={row.platform} size="sm" />
                        <span>{row.label}</span>
                      </span>
                      <span className="text-caption text-fg-2 tnum">
                        {row.count} signals · {row.sharePct}%
                      </span>
                    </div>
                    <div
                      className="w-full bg-muted overflow-hidden"
                      style={{ height: '6px', borderRadius: '9999px' }}
                    >
                      <div
                        style={{
                          width: `${row.sharePct}%`,
                          height: '100%',
                          borderRadius: '9999px',
                          backgroundColor: 'var(--bg-inverse)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Linked Opportunities */}
            <section className="panel flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-subtitle font-medium m-0 text-fg">Linked opportunities</h2>
                  <WalboxBadge tone="neutral">{linkedOpportunities.length}</WalboxBadge>
                </div>
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer inline-flex items-center gap-1"
                  onClick={() => onNavigate('opportunities')}
                >
                  <span>View board</span>
                  <ArrowUpRight size={13} />
                </button>
              </div>
              {linkedOpportunities.length > 0 ? (
                <div className="flex flex-col">
                  {linkedOpportunities.map((opp, idx) => (
                    <div key={opp.id} className={idx > 0 ? 'nx-detail-divider' : undefined}>
                      <button
                        type="button"
                        onClick={() => onOpenOpportunity(opp.id)}
                        className="nx-detail-row cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-small font-medium text-fg truncate">
                            {opp.title}
                          </div>
                          <div className="text-caption text-fg-3 mt-0.5 truncate">
                            {opp.proEvidenceCount} evidence · {opp.demandSharePct}% demand share
                          </div>
                        </div>
                        <WalboxStatusPill
                          label={opp.stage}
                          dotColor={
                            opp.stage === 'Testing'
                              ? 'var(--status-success)'
                              : opp.stage === 'Reviewed'
                              ? 'var(--project-blue)'
                              : 'var(--status-warning)'
                          }
                        />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 py-1 text-small text-fg-3">
                  No opportunities created from this trend yet.
                </p>
              )}
            </section>
          </div>

          {/* Right Context Sidebar (340px) */}
          <div className="flex flex-col gap-4 min-w-0">
            {topVideoSignal && (
              <section className="panel flex flex-col gap-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-fg-2">
                    <Sparkles size={14} strokeWidth={1.8} />
                  </span>
                  <h2 className="text-body font-medium m-0 text-fg">Top creator hook</h2>
                </div>
                <div className="flex items-center gap-2 text-caption text-fg-2">
                  <PlatformLogo platform={topVideoSignal.platform} size="xs" />
                  <span className="font-medium text-fg">{topVideoSignal.author}</span>
                  <span>· {topVideoSignal.time}</span>
                </div>
                {topVideoSignal.hook && (
                  <p className="m-0 text-small font-medium text-fg leading-relaxed">
                    “{topVideoSignal.hook}”
                  </p>
                )}
                {topVideoSignal.views && (
                  <div className="text-micro text-fg-3 tnum inline-flex items-center gap-1.5">
                    <Flame size={12} />
                    <span>
                      {topVideoSignal.views.toLocaleString()} views ·{' '}
                      {(topVideoSignal.likes ?? 0).toLocaleString()} likes
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  className="self-start border-0 bg-transparent p-0 text-caption font-medium text-fg hover:underline cursor-pointer inline-flex items-center gap-1"
                  onClick={() => setActiveTab('signals')}
                >
                  <span>View all signals</span>
                  <ArrowUpRight size={12} />
                </button>
              </section>
            )}

            <section className="panel flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-subtitle font-medium m-0 text-fg">Affected SKUs</h2>
                  <WalboxBadge tone="neutral">{affectedProducts.length}</WalboxBadge>
                </div>
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer"
                  onClick={() => setActiveTab('impact')}
                >
                  View all
                </button>
              </div>
              {affectedProducts.length > 0 ? (
                <div className="flex flex-col">
                  {affectedProducts.slice(0, 4).map((prod, idx) => (
                    <div key={prod.id} className={idx > 0 ? 'nx-detail-divider' : undefined}>
                      <button
                        type="button"
                        onClick={() => onOpenProduct(prod.id)}
                        className="nx-detail-row cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ProductThumb
                            nameOrSku={`${prod.parentProduct} ${prod.sku}`}
                            alt={prod.parentProduct}
                            size={34}
                          />
                          <div className="min-w-0">
                            <div className="text-small font-medium text-fg truncate">
                              {prod.parentProduct}
                            </div>
                            <div className="text-caption text-fg-3 truncate">{prod.sku}</div>
                          </div>
                        </div>
                        <ArrowUpRight size={14} className="text-fg-3 shrink-0" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 py-1 text-small text-fg-3">No matching SKUs in this category.</p>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: SIGNALS & VIDEOS ==================== */}
      {activeTab === 'signals' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <WalboxFilterPill
              label="Format"
              value={signalTypeFilter}
              defaultValue="all"
              options={[
                { value: 'all', label: 'All formats' },
                { value: 'video', label: 'Video & creator hooks' },
                { value: 'text', label: 'Posts & buyer quotes' },
              ]}
              onChange={setSignalTypeFilter}
            />
          </div>

          <section className="panel flex flex-col gap-3">
            <WalboxSectionHeader
              icon={Film}
              title="Matching signals & creator videos"
              meta={String(filteredSignals.length)}
            />
            {filteredSignals.length > 0 ? (
              <div className="flex flex-col">
                {filteredSignals.map((sig, idx) => (
                  <div
                    key={sig.id}
                    className={`flex flex-col gap-2 py-3.5 ${idx > 0 ? 'nx-detail-divider' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlatformLogo platform={sig.platform} size="sm" />
                        <span className="text-small font-medium text-fg">{sig.author}</span>
                        <span className="text-caption text-fg-3">· {sig.meta}</span>
                        <span className="text-caption text-fg-3">· {sig.time}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <WalboxBadge tone="neutral">{sig.tag}</WalboxBadge>
                        {sig.rawMention && onSendMentionToInbox && (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => onSendMentionToInbox(sig.rawMention!)}
                          >
                            Send to Inbox
                          </button>
                        )}
                      </div>
                    </div>
                    {sig.hook && (
                      <div
                        className="bg-subtle px-3 py-2 text-caption text-fg font-medium"
                        style={{ borderRadius: '8px' }}
                      >
                        Opening hook: “{sig.hook}”
                      </div>
                    )}
                    <p
                      className="m-0 text-small text-fg leading-relaxed"
                      style={{ maxWidth: '72ch' }}
                    >
                      “{sig.text}”
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-10 text-center text-small text-fg-3">
                No signals match this format filter.
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 3: PRODUCTS & OPPORTUNITIES ==================== */}
      {activeTab === 'impact' && (
        <div className="nx-detail-2col">
          <section className="panel flex flex-col gap-3">
            <WalboxSectionHeader
              icon={Package}
              title="Affected catalog SKUs"
              meta={String(affectedProducts.length)}
            />
            <div className="flex flex-col">
              {affectedProducts.map((prod, idx) => (
                <div key={prod.id} className={idx > 0 ? 'nx-detail-divider' : undefined}>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(prod.id)}
                    className="nx-detail-row cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductThumb
                        nameOrSku={`${prod.parentProduct} ${prod.sku}`}
                        alt={prod.parentProduct}
                        size={38}
                      />
                      <div className="min-w-0">
                        <div className="text-small font-medium text-fg truncate">
                          {prod.parentProduct}
                        </div>
                        <div className="text-caption text-fg-2 truncate">
                          {prod.sku} · {prod.store}
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight size={15} className="text-fg-3 shrink-0" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="panel flex flex-col gap-3">
            <WalboxSectionHeader
              icon={Layers}
              title="Linked opportunities"
              meta={String(linkedOpportunities.length)}
            />
            <div className="flex flex-col">
              {linkedOpportunities.map((opp, idx) => (
                <div key={opp.id} className={idx > 0 ? 'nx-detail-divider' : undefined}>
                  <button
                    type="button"
                    onClick={() => onOpenOpportunity(opp.id)}
                    className="nx-detail-row cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-small font-medium text-fg truncate">{opp.title}</div>
                      <div className="text-caption text-fg-2 mt-0.5 truncate">
                        {opp.proEvidenceCount} evidence · {opp.demandSharePct}% demand share
                      </div>
                    </div>
                    <WalboxStatusPill
                      label={opp.stage}
                      dotColor={
                        opp.stage === 'Testing'
                          ? 'var(--status-success)'
                          : opp.stage === 'Reviewed'
                          ? 'var(--project-blue)'
                          : 'var(--status-warning)'
                      }
                    />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
