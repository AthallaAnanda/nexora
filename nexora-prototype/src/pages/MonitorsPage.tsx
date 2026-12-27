import React, { useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  Bell,
  BellOff,
  ChevronRight,
  ExternalLink,
  Eye,
  Hash,
  Heart,
  LayoutGrid,
  List,
  Megaphone,
  Package,
  Pause,
  Play,
  Plus,
  Radar,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  usePagination,
  useTableSortFilter,
  WalboxBadge,
  WalboxKpiGrid,
  WalboxPagination,
  WalboxSelect,
  WalboxStatusPill,
  WalboxTabBar,
  WalboxTh,
} from '../components/WalboxPrimitives';
import {
  getVideoThumbnail,
  PlatformLogo,
  PlatformPicker,
  ProductThumb,
} from '../components/BrandAssets';
import type {
  CommerceSkuMonitor,
  DecisionPrefill,
  LiveMentionItem,
  NavFocus,
  PlatformId,
  RouteId,
  WatchlistUnit,
  WatchlistUnitType,
} from '../data/types';

interface MonitorsPageProps {
  liveMentions: LiveMentionItem[];
  commerceSkus: CommerceSkuMonitor[];
  watchlist: WatchlistUnit[];
  focus?: NavFocus | null;
  onAddWatchlistUnit: (unit: WatchlistUnit) => void;
  onToggleWatchlistState: (ids: string[], nextState?: 'Active' | 'Paused') => void;
  onToggleWatchlistEmail: (ids: string[], nextEmail?: boolean) => void;
  onDeleteWatchlistUnits: (ids: string[]) => void;
  onSendToInbox: (mention: LiveMentionItem) => void;
  onLogDecision: (prefill: DecisionPrefill) => void;
  onNavigate: (route: RouteId, focus?: NavFocus) => void;
}

type PageSection = 'stream' | 'commerce' | 'watchlist';
type StreamFormatFilter = 'all' | 'video' | 'post' | 'review';
type StreamSort = 'latest' | 'engagement' | 'views';
type CommerceSort = 'units' | 'rating-low' | 'comments';
type WatchlistTypeFilter = 'all' | WatchlistUnitType;

const PLATFORM_LABELS: Record<PlatformId, string> = {
  shopee: 'Shopee',
  tiktok_shop: 'TikTok Shop',
  tokopedia: 'Tokopedia',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  youtube: 'YouTube',
  x: 'X',
};

const PLATFORM_SHORT: Record<PlatformId, string> = {
  shopee: 'SP',
  tiktok_shop: 'TS',
  tokopedia: 'TP',
  tiktok: 'TT',
  instagram: 'IG',
  youtube: 'YT',
  x: 'X',
};

const ALL_PLATFORMS: PlatformId[] = [
  'tiktok',
  'instagram',
  'x',
  'youtube',
  'shopee',
  'tiktok_shop',
  'tokopedia',
];

const WATCHLIST_TYPES: WatchlistUnitType[] = [
  'Brand account',
  'Campaign / Ad',
  'Keyword',
  'Hashtag',
  'Competitor',
  'Store / SKU',
];

function formatCompact(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toLocaleString();
}

function signalDotColor(tag: LiveMentionItem['signalTag']): string {
  switch (tag) {
    case 'Active Demand':
    case 'Verified Review':
      return 'var(--status-success)';
    case 'Concentrated':
    case 'Product Issue':
      return 'var(--status-warning)';
    case 'Competitor Mention':
      return 'var(--project-violet)';
  }
}

function skuStatusDot(status: CommerceSkuMonitor['status']): string {
  if (status === 'Demand spike') return 'var(--status-success)';
  if (status === 'Rating dip') return 'var(--status-danger)';
  return 'var(--status-success)';
}

function analyzeMentionImpact(item: LiveMentionItem) {
  const er = item.metrics.engagementRatePct ?? 3.2;
  const views = item.metrics.views ?? 12000;
  const viralScore = Math.min(97, Math.max(38, Math.round(42 + er * 5.8 + Math.min(18, views / 15000))));
  const viralLabel = viralScore >= 80 ? 'High' : viralScore >= 62 ? 'Rising' : 'Steady';

  const isRisk = item.signalTag === 'Product Issue' || item.signalTag === 'Concentrated';
  const isDemand = item.signalTag === 'Active Demand';
  const intentPct = isDemand ? Math.min(42, Math.round(18 + er * 2.4)) : isRisk ? 11 : 16;
  const intentLabel = intentPct >= 24 ? 'High' : intentPct >= 15 ? 'Medium' : 'Low';

  const sentimentPct = isRisk ? 34 : isDemand ? 91 : 74;
  const sentimentLabel = sentimentPct >= 80 ? 'Positive' : sentimentPct >= 55 ? 'Mixed' : 'Risk';

  const openingHook =
    item.id === 'lm-1'
      ? 'Still packing 3 separate chargers for flights? One 65W hub replaces them all.'
      : item.id === 'lm-3'
      ? '65W thermal showdown: we ran Anker Nano II vs VoltSync for 45 minutes straight.'
      : item.id === 'lm-4'
      ? 'Zero desk clutter — stepless 2700K warm lighting that clamps to any 6cm desk.'
      : item.video
      ? `Opens with live ${PLATFORM_LABELS[item.platform]} product demo in the first 3 seconds.`
      : item.text.slice(0, 92);

  const angle =
    item.sourceKind === 'Paid Ad'
      ? 'Problem-solution demo with direct travel plug swap'
      : item.signalTag === 'Competitor Mention'
      ? 'Head-to-head thermal & spec comparison against rival SKU'
      : isRisk
      ? 'Post-purchase friction thread driving support & return risk'
      : 'Organic desk/travel use-case sparking buyer spec questions';

  const creatorVerdict =
    item.sourceKind === 'Paid Ad'
      ? 'Paid Spark Ad · strong demand efficiency'
      : item.sourceKind === 'Brand Account'
      ? 'Owned brand channel · high organic save rate'
      : isDemand
      ? 'High-intent creator · drives purchase questions'
      : isRisk
      ? 'Watchlist risk · monitor reply velocity'
      : 'Category voice · drives product consideration';

  return {
    viralScore,
    viralLabel,
    intentPct,
    intentLabel,
    sentimentPct,
    sentimentLabel,
    openingHook,
    angle,
    creatorVerdict,
  };
}

export const MonitorsPage: React.FC<MonitorsPageProps> = ({
  liveMentions,
  commerceSkus,
  watchlist,
  focus,
  onAddWatchlistUnit,
  onToggleWatchlistState,
  onToggleWatchlistEmail,
  onDeleteWatchlistUnits,
  onSendToInbox,
  onLogDecision,
  onNavigate,
}) => {
  const [section, setSection] = useState<PageSection>('stream');

  // Stream filters & view mode (Sprout Social List | Grid)
  const [streamViewMode, setStreamViewMode] = useState<'list' | 'grid'>('list');
  const [platformFilter, setPlatformFilter] = useState<PlatformId | 'all'>('all');
  const [formatFilter, setFormatFilter] = useState<StreamFormatFilter>('all');
  const [streamSort, setStreamSort] = useState<StreamSort>('latest');
  const [selectedMentionId, setSelectedMentionId] = useState<string | null>(null);

  // Commerce SKU filters
  const [commerceStoreFilter, setCommerceStoreFilter] = useState<string>('all');
  const [commerceSort, setCommerceSort] = useState<CommerceSort>('units');
  const [selectedSkuId, setSelectedSkuId] = useState<string | null>(null);

  // Watchlist filters & bulk selection
  const [wlTypeFilter, setWlTypeFilter] = useState<WatchlistTypeFilter>('all');
  const [wlSearch, setWlSearch] = useState('');
  const [selectedWlIds, setSelectedWlIds] = useState<string[]>([]);
  const [drawerWlId, setDrawerWlId] = useState<string | null>(null);

  // Add to Watchlist modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newType, setNewType] = useState<WatchlistUnitType>('Campaign / Ad');
  const [newLabel, setNewLabel] = useState('');
  const [newQuery, setNewQuery] = useState('');
  const [newPlatforms, setNewPlatforms] = useState<PlatformId[]>(['tiktok', 'tiktok_shop']);
  const [newEmail, setNewEmail] = useState(true);

  useEffect(() => {
    if (!focus) return;
    if (focus.tab === 'commerce' || focus.tab === 'watchlist' || focus.tab === 'stream') {
      setSection(focus.tab);
    }
    if (focus.sku) {
      const match = commerceSkus.find((s) => s.sku === focus.sku);
      if (match) {
        setSection('commerce');
        setSelectedSkuId(match.id);
      }
    }
  }, [focus, commerceSkus]);

  useEffect(() => {
    if (!drawerWlId && !selectedMentionId && !selectedSkuId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerWlId(null);
        setSelectedMentionId(null);
        setSelectedSkuId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerWlId, selectedMentionId, selectedSkuId]);

  /* ---- Filtered Live Stream ---- */
  const filteredMentions = useMemo(() => {
    const base = liveMentions.filter((m) => {
      if (platformFilter !== 'all' && m.platform !== platformFilter) return false;
      if (formatFilter === 'video' && !m.video) return false;
      if (formatFilter === 'post' && (Boolean(m.video) || m.contentType === 'Review')) return false;
      if (formatFilter === 'review' && m.contentType !== 'Review') return false;
      return true;
    });
    if (streamSort === 'engagement') {
      return [...base].sort(
        (a, b) => (b.metrics.engagementRatePct ?? 0) - (a.metrics.engagementRatePct ?? 0)
      );
    }
    if (streamSort === 'views') {
      return [...base].sort((a, b) => (b.metrics.views ?? 0) - (a.metrics.views ?? 0));
    }
    return base;
  }, [liveMentions, platformFilter, formatFilter, streamSort]);

  const activeMention = useMemo(
    () => (selectedMentionId ? liveMentions.find((m) => m.id === selectedMentionId) ?? null : null),
    [liveMentions, selectedMentionId]
  );

  const streamSummary = useMemo(() => {
    const totalViews = filteredMentions.reduce((sum, m) => sum + (m.metrics.views ?? 0), 0);
    const totalEngagements = filteredMentions.reduce(
      (sum, m) =>
        sum + (m.metrics.likes ?? 0) + (m.metrics.comments ?? 0) + (m.metrics.shares ?? 0),
      0
    );
    const erItems = filteredMentions.filter((m) => m.metrics.engagementRatePct !== undefined);
    const avgEr =
      erItems.length > 0
        ? erItems.reduce((sum, m) => sum + (m.metrics.engagementRatePct ?? 0), 0) / erItems.length
        : 0;
    const demandCount = filteredMentions.filter((m) => m.signalTag === 'Active Demand').length;
    return { totalViews, totalEngagements, avgEr, demandCount };
  }, [filteredMentions]);

  /* ---- Filtered Commerce SKUs ---- */
  const filteredSkus = useMemo(() => {
    const base = commerceSkus.filter((s) =>
      commerceStoreFilter === 'all'
        ? true
        : s.storeBreakdown.some((st) => st.storeName === commerceStoreFilter)
    );
    if (commerceSort === 'rating-low') {
      return [...base].sort((a, b) => a.avgRating - b.avgRating);
    }
    if (commerceSort === 'comments') {
      return [...base].sort((a, b) => b.newComments24h - a.newComments24h);
    }
    return [...base].sort((a, b) => b.unitsSold - a.unitsSold);
  }, [commerceSkus, commerceStoreFilter, commerceSort]);

  const activeSku = useMemo(
    () => (selectedSkuId ? commerceSkus.find((s) => s.id === selectedSkuId) ?? null : null),
    [commerceSkus, selectedSkuId]
  );

  const commerceSummary = useMemo(() => {
    const totalUnits = filteredSkus.reduce((sum, s) => sum + s.unitsSold, 0);
    const avgRating =
      filteredSkus.length > 0
        ? filteredSkus.reduce((sum, s) => sum + s.avgRating, 0) / filteredSkus.length
        : 0;
    const totalComments = filteredSkus.reduce((sum, s) => sum + s.newComments24h, 0);
    const totalFlagged = filteredSkus.reduce((sum, s) => sum + s.flaggedIssues, 0);
    const avgReturn =
      filteredSkus.length > 0
        ? filteredSkus.reduce((sum, s) => sum + s.returnRatePct, 0) / filteredSkus.length
        : 0;
    return { totalUnits, avgRating, totalComments, totalFlagged, avgReturn };
  }, [filteredSkus]);

  /* ---- Filtered Watchlist ---- */
  const filteredWatchlist = useMemo(() => {
    const q = wlSearch.trim().toLowerCase();
    return watchlist.filter((u) => {
      if (wlTypeFilter !== 'all' && u.type !== wlTypeFilter) return false;
      if (
        q &&
        !u.label.toLowerCase().includes(q) &&
        !u.queryOrRef.toLowerCase().includes(q) &&
        !u.type.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [watchlist, wlTypeFilter, wlSearch]);

  const activeWatchlistUnit = useMemo(
    () => (drawerWlId ? watchlist.find((u) => u.id === drawerWlId) ?? null : null),
    [watchlist, drawerWlId]
  );

  const watchlistSummary = useMemo(() => {
    const activeCount = filteredWatchlist.filter((u) => u.state === 'Active').length;
    const pausedCount = filteredWatchlist.length - activeCount;
    const totalSignals24h = filteredWatchlist.reduce((sum, u) => sum + u.signals24h, 0);
    const emailOnCount = filteredWatchlist.filter((u) => u.emailEnabled).length;
    const platformSet = new Set<PlatformId>();
    filteredWatchlist.forEach((u) => u.platforms.forEach((p) => platformSet.add(p)));
    return {
      total: filteredWatchlist.length,
      activeCount,
      pausedCount,
      totalSignals24h,
      emailOnCount,
      platformCount: platformSet.size,
    };
  }, [filteredWatchlist]);

  const renderWatchlistIcon = (type: WatchlistUnitType) => {
    switch (type) {
      case 'Brand account':
        return <AtSign size={15} strokeWidth={1.7} />;
      case 'Campaign / Ad':
        return <Megaphone size={15} strokeWidth={1.7} />;
      case 'Hashtag':
        return <Hash size={15} strokeWidth={1.7} />;
      case 'Competitor':
        return <Radar size={15} strokeWidth={1.7} />;
      case 'Store / SKU':
        return <Package size={15} strokeWidth={1.7} />;
      default:
        return <Search size={15} strokeWidth={1.7} />;
    }
  };

  const streamTable = useTableSortFilter(
    filteredMentions,
    useMemo(
      () => ({
        author: {
          sortBy: (m: LiveMentionItem) => m.authorHandle,
          filterBy: (m: LiveMentionItem) => `${m.authorHandle} ${m.text}`,
          filterMode: 'text' as const,
        },
        format: {
          sortBy: (m: LiveMentionItem) => `${PLATFORM_LABELS[m.platform]} ${m.contentType}`,
          filterBy: (m: LiveMentionItem) => `${PLATFORM_LABELS[m.platform]} ${m.contentType}`,
          filterMode: 'select' as const,
        },
        reach: {
          sortBy: (m: LiveMentionItem) => m.metrics.views ?? (m.metrics.rating ?? 0) * 1000,
        },
        sku: {
          sortBy: (m: LiveMentionItem) => m.linkedSku ?? 'Unlinked',
          filterBy: (m: LiveMentionItem) => m.linkedSku ?? 'Unlinked',
          filterMode: 'select' as const,
        },
        signal: {
          sortBy: (m: LiveMentionItem) => m.signalTag,
          filterBy: (m: LiveMentionItem) => m.signalTag,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const commerceTable = useTableSortFilter(
    filteredSkus,
    useMemo(
      () => ({
        product: {
          sortBy: (s: CommerceSkuMonitor) => s.productName,
          filterBy: (s: CommerceSkuMonitor) => `${s.productName} ${s.variant}`,
          filterMode: 'text' as const,
        },
        sku: {
          sortBy: (s: CommerceSkuMonitor) => s.sku,
          filterBy: (s: CommerceSkuMonitor) => s.sku,
          filterMode: 'text' as const,
        },
        units: { sortBy: (s: CommerceSkuMonitor) => s.unitsSold },
        rating: { sortBy: (s: CommerceSkuMonitor) => s.avgRating },
        comments: { sortBy: (s: CommerceSkuMonitor) => s.newComments24h },
        returns: { sortBy: (s: CommerceSkuMonitor) => s.returnRatePct },
        status: {
          sortBy: (s: CommerceSkuMonitor) => s.status,
          filterBy: (s: CommerceSkuMonitor) => s.status,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const watchlistTable = useTableSortFilter(
    filteredWatchlist,
    useMemo(
      () => ({
        unit: {
          sortBy: (u: WatchlistUnit) => u.label,
          filterBy: (u: WatchlistUnit) => `${u.label} ${u.queryOrRef}`,
          filterMode: 'text' as const,
        },
        type: {
          sortBy: (u: WatchlistUnit) => u.type,
          filterBy: (u: WatchlistUnit) => u.type,
          filterMode: 'select' as const,
        },
        platforms: {
          sortBy: (u: WatchlistUnit) => u.platforms.map((p) => PLATFORM_LABELS[p]).join(', '),
          filterBy: (u: WatchlistUnit) => u.platforms.map((p) => PLATFORM_LABELS[p]).join(', '),
          filterMode: 'text' as const,
        },
        signals: { sortBy: (u: WatchlistUnit) => u.signals24h },
        alerts: {
          sortBy: (u: WatchlistUnit) => (u.emailEnabled ? 'Email & in-app' : 'In-app only'),
          filterBy: (u: WatchlistUnit) => (u.emailEnabled ? 'Email & in-app' : 'In-app only'),
          filterMode: 'select' as const,
        },
        status: {
          sortBy: (u: WatchlistUnit) => u.state,
          filterBy: (u: WatchlistUnit) => u.state,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const streamListPage = usePagination(streamTable.rows, 7);
  const streamGridPage = usePagination(filteredMentions, 4);
  const commercePage = usePagination(commerceTable.rows, 7);
  const watchlistPage = usePagination(watchlistTable.rows, 7);

  const toggleWlSelect = (id: string) => {
    setSelectedWlIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAllVisibleWl = () => {
    const allIds = watchlistPage.pageItems.map((u) => u.id);
    const allSelected = allIds.length > 0 && allIds.every((id) => selectedWlIds.includes(id));
    setSelectedWlIds(allSelected ? [] : allIds);
  };

  const toggleNewPlatform = (p: PlatformId) => {
    setNewPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  };

  const handleCreateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newQuery.trim()) return;
    onAddWatchlistUnit({
      id: `wl-${Date.now()}`,
      type: newType,
      label: newLabel.trim(),
      queryOrRef: newQuery.trim(),
      platforms: newPlatforms,
      signals24h: 0,
      emailEnabled: newEmail,
      state: 'Active',
      lastTriggered: 'Listening live',
      recentTriggers: [
        {
          id: `wt-${Date.now()}`,
          time: 'Just now',
          matches: 0,
          summary: `${newType} listener activated in real time.`,
        },
      ],
    });
    setNewLabel('');
    setNewQuery('');
    setCreateOpen(false);
    setSection('watchlist');
  };

  const queryPlaceholder: Record<WatchlistUnitType, string> = {
    'Brand account': 'e.g. @meridian.official',
    'Campaign / Ad': 'e.g. campaign: q1_product_launch',
    Keyword: 'e.g. 65W GaN OR EU travel plug',
    Hashtag: 'e.g. #compact65wcharger',
    Competitor: 'e.g. UGREEN Nexode 65W',
    'Store / SKU': 'e.g. SKU VS-HUB-65W-TRV rating < 4.5',
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-display font-semibold m-0 text-fg">
            Social Listening
          </h1>
          <p className="m-0 mt-1 text-small text-fg-2">
            Follow social posts, brand campaigns, and tracked keywords as mentions come in.
          </p>
        </div>
        <button type="button" className="primary" onClick={() => setCreateOpen(true)}>
          <Plus size={15} />
          <span>Add to Watchlist</span>
        </button>
      </div>

      {/* 2 Focused Tabs: Live Stream | Watchlist */}
      <div
        className="flex flex-wrap items-center justify-between gap-3"
        style={{ borderBottom: '1px solid var(--border-default)' }}
      >
        <div style={{ marginBottom: '-1px' }}>
          <WalboxTabBar<PageSection>
            ariaLabel="Social listening views"
            value={section === 'commerce' ? 'stream' : section}
            onChange={setSection}
            items={[
              { id: 'stream', label: 'Live stream', count: liveMentions.length },
              { id: 'watchlist', label: 'Watchlist', count: watchlist.length },
            ]}
          />
        </div>

        {section === 'stream' && (
          <div className="pb-2 flex flex-wrap items-center gap-2">
            <WalboxSelect<StreamFormatFilter>
              ariaLabel="Filter by content format"
              value={formatFilter}
              onChange={setFormatFilter}
              options={[
                { value: 'all', label: 'All formats' },
                { value: 'video', label: 'Videos & Reels' },
                { value: 'post', label: 'Tweets & comments' },
                { value: 'review', label: 'Store reviews' },
              ]}
            />
            <WalboxSelect<PlatformId | 'all'>
              ariaLabel="Filter stream by platform"
              value={platformFilter}
              onChange={setPlatformFilter}
              options={[
                { value: 'all', label: 'All platforms' },
                ...ALL_PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABELS[p] })),
              ]}
            />
            <WalboxSelect<StreamSort>
              ariaLabel="Sort live stream"
              value={streamSort}
              onChange={setStreamSort}
              options={[
                { value: 'latest', label: 'Latest first' },
                { value: 'engagement', label: 'Highest engagement' },
                { value: 'views', label: 'Most views' },
              ]}
            />
            <div className="nx-segmented" role="group" aria-label="Stream view mode">
              <button
                type="button"
                aria-pressed={streamViewMode === 'list'}
                aria-label="List view"
                title="List view"
                onClick={() => setStreamViewMode('list')}
                className="inline-flex items-center justify-center"
              >
                <List size={14} />
              </button>
              <button
                type="button"
                aria-pressed={streamViewMode === 'grid'}
                aria-label="Grid view"
                title="Grid view"
                onClick={() => setStreamViewMode('grid')}
                className="inline-flex items-center justify-center"
              >
                <LayoutGrid size={14} />
              </button>
            </div>
          </div>
        )}

        {section === 'commerce' && (
          <div className="pb-2 flex flex-wrap items-center gap-2">
            <WalboxSelect
              ariaLabel="Filter by store"
              value={commerceStoreFilter}
              onChange={setCommerceStoreFilter}
              options={[
                { value: 'all', label: 'All stores' },
                { value: 'Shopee Official Store', label: 'Shopee' },
                { value: 'TikTok Shop Indonesia', label: 'TikTok Shop' },
                { value: 'Tokopedia Flagship', label: 'Tokopedia' },
              ]}
            />
            <WalboxSelect<CommerceSort>
              ariaLabel="Sort commerce SKUs"
              value={commerceSort}
              onChange={setCommerceSort}
              options={[
                { value: 'units', label: 'Top selling' },
                { value: 'rating-low', label: 'Lowest rating' },
                { value: 'comments', label: 'Most comments' },
              ]}
            />
          </div>
        )}

        {section === 'watchlist' && (
          <div className="pb-2 flex flex-wrap items-center gap-2">
            <label className="nx-inline-search" style={{ height: '34px', minWidth: '200px' }}>
              <Search size={13} className="shrink-0 text-fg-3" />
              <input
                type="search"
                value={wlSearch}
                onChange={(e) => setWlSearch(e.target.value)}
                placeholder="Filter watchlist units"
                aria-label="Filter watchlist units"
              />
            </label>
            <WalboxSelect<WatchlistTypeFilter>
              ariaLabel="Filter watchlist by type"
              value={wlTypeFilter}
              onChange={setWlTypeFilter}
              options={[
                { value: 'all', label: 'All unit types' },
                ...WATCHLIST_TYPES.map((t) => ({ value: t, label: t })),
              ]}
            />
          </div>
        )}
      </div>

      {/* ==================== TAB 1: LIVE STREAM (SPROUT SOCIAL SUMMARY + LIST / GRID) ==================== */}
      {section === 'stream' && (
        <div className="flex flex-col gap-4 flex-1">
          {/* 1:1 Walbox 4-Card KPI Row */}
          <WalboxKpiGrid
            items={[
              {
                label: 'Total views',
                value: formatCompact(streamSummary.totalViews),
                sublabel: 'across stream',
                icon: Eye,
              },
              {
                label: 'Engagements',
                value: formatCompact(streamSummary.totalEngagements),
                sublabel: 'likes, comments, shares',
                icon: Heart,
              },
              {
                label: 'Average ER',
                value: `${streamSummary.avgEr.toFixed(1)}%`,
                icon: Radar,
                valueClassName: 'text-fg-success',
                badge: { label: 'Live', tone: 'success' },
              },
              {
                label: 'Active demand',
                value: streamSummary.demandCount,
                sublabel: `of ${filteredMentions.length} signals`,
                icon: Megaphone,
              },
            ]}
          />

          {filteredMentions.length === 0 ? (
            <section className="card py-12 px-5 flex flex-col items-center justify-center gap-2 text-center">
              <span className="nx-section-icon">
                <Radar size={16} />
              </span>
              <div className="text-body font-medium text-fg">No matching live signals</div>
              <p className="m-0 text-small text-fg-2">
                Clear the platform or format filter to inspect all incoming stream activity.
              </p>
            </section>
          ) : streamViewMode === 'list' ? (
            /* LIST MODE: Clean 5-Column Walbox Table (perfect vertical scanlines!) */
            <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
              <div className="nx-table-wrap">
                <table className="nx-table nx-cat-table">
                  <thead>
                    <tr>
                      <WalboxTh
                        label="Post & author"
                        sortable
                        sortDir={streamTable.sortKey === 'author' ? streamTable.sortDir : null}
                        onSort={() => streamTable.toggleSort('author')}
                        filterMode="text"
                        filterValue={streamTable.filters.author ?? ''}
                        onFilterChange={(v) => streamTable.setFilter('author', v)}
                      />
                      <WalboxTh
                        label="Format"
                        sortable
                        sortDir={streamTable.sortKey === 'format' ? streamTable.sortDir : null}
                        onSort={() => streamTable.toggleSort('format')}
                        filterMode="select"
                        filterValue={streamTable.filters.format ?? ''}
                        filterOptions={streamTable.getOptions('format')}
                        onFilterChange={(v) => streamTable.setFilter('format', v)}
                      />
                      <WalboxTh
                        label="Reach & engagement"
                        sortable
                        sortDir={streamTable.sortKey === 'reach' ? streamTable.sortDir : null}
                        onSort={() => streamTable.toggleSort('reach')}
                      />
                      <WalboxTh
                        label="SKU"
                        sortable
                        sortDir={streamTable.sortKey === 'sku' ? streamTable.sortDir : null}
                        onSort={() => streamTable.toggleSort('sku')}
                        filterMode="select"
                        filterValue={streamTable.filters.sku ?? ''}
                        filterOptions={streamTable.getOptions('sku')}
                        onFilterChange={(v) => streamTable.setFilter('sku', v)}
                      />
                      <WalboxTh
                        label="Signal"
                        sortable
                        sortDir={streamTable.sortKey === 'signal' ? streamTable.sortDir : null}
                        onSort={() => streamTable.toggleSort('signal')}
                        filterMode="select"
                        filterValue={streamTable.filters.signal ?? ''}
                        filterOptions={streamTable.getOptions('signal')}
                        onFilterChange={(v) => streamTable.setFilter('signal', v)}
                      />
                      <th aria-label="Open post details" style={{ width: '40px' }} />
                    </tr>
                  </thead>
                  <tbody>
                    {streamListPage.pageItems.map((item) => {
                      const isSocial = item.metrics.views !== undefined || item.metrics.likes !== undefined;
                      const isOpen = selectedMentionId === item.id;
                      return (
                        <tr
                          key={item.id}
                          className="nx-cat-row"
                          data-selected={isOpen ? 'true' : undefined}
                          onClick={() => setSelectedMentionId(item.id)}
                        >
                          <td style={{ maxWidth: '380px' }}>
                            <div className="flex items-center gap-3 min-w-0">
                              {item.video ? (
                                <div
                                  className="relative shrink-0 overflow-hidden bg-subtle"
                                  style={{
                                    width: '36px',
                                    height: '36px',
                                    borderRadius: '10px',
                                    outline: '1px solid oklch(0 0 0 / 0.1)',
                                    outlineOffset: '-1px',
                                  }}
                                >
                                  <img
                                    src={getVideoThumbnail(`${item.text} ${item.linkedSku ?? ''}`)}
                                    alt={`${item.authorHandle} video preview`}
                                    className="w-full h-full object-cover"
                                  />
                                  <span
                                    className="absolute inset-0 grid place-items-center"
                                    style={{ background: 'rgba(0,0,0,0.22)' }}
                                  >
                                    <span
                                      className="grid place-items-center rounded-full"
                                      style={{
                                        width: '18px',
                                        height: '18px',
                                        background: 'rgba(255,255,255,0.92)',
                                        color: '#111111',
                                      }}
                                    >
                                      <Play size={9} fill="currentColor" style={{ marginLeft: '1.5px' }} />
                                    </span>
                                  </span>
                                </div>
                              ) : item.linkedSku ? (
                                <ProductThumb
                                  nameOrSku={`${item.linkedSku} ${item.text}`}
                                  alt={item.linkedSku}
                                  size={36}
                                />
                              ) : (
                                <PlatformLogo platform={item.platform} size="md" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-small font-medium text-fg truncate">
                                    {item.authorHandle}
                                  </span>
                                  {item.sourceKind === 'Paid Ad' && (
                                    <WalboxBadge tone="outline">Ad</WalboxBadge>
                                  )}
                                  {item.sourceKind === 'Brand Account' && (
                                    <WalboxBadge tone="outline">Brand</WalboxBadge>
                                  )}
                                  <span className="text-caption text-fg-3 tnum shrink-0">
                                    {item.publishedAgo}
                                  </span>
                                </div>
                                <div className="text-caption text-fg-2 mt-0.5 truncate">
                                  {item.text}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-grid place-items-center shrink-0"
                                style={{ width: '18px', height: '18px' }}
                              >
                                <PlatformLogo platform={item.platform} size="xs" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-small font-medium text-fg">
                                  {PLATFORM_LABELS[item.platform]}
                                </div>
                                <div className="text-caption text-fg-3 tnum">
                                  {item.video
                                    ? `${item.contentType} · ${item.video.duration}`
                                    : item.contentType}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap tnum">
                            {isSocial ? (
                              <>
                                <div className="text-small font-medium text-fg">
                                  {formatCompact(item.metrics.views ?? 0)} views
                                </div>
                                <div className="text-caption text-fg-success mt-0.5">
                                  {item.metrics.engagementRatePct?.toFixed(1)}% ER
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="inline-flex items-center gap-1 text-small font-medium text-fg">
                                  <Star size={12} style={{ color: 'var(--status-warning)' }} />
                                  {item.metrics.rating?.toFixed(1)} / 5.0
                                </div>
                                <div className="text-caption text-fg-3 mt-0.5">
                                  {item.metrics.helpfulVotes ?? 0} helpful
                                </div>
                              </>
                            )}
                          </td>
                          <td className="whitespace-nowrap tnum text-caption text-fg-2">
                            {item.linkedSku ?? 'Unlinked'}
                          </td>
                          <td className="whitespace-nowrap">
                            <WalboxStatusPill
                              label={item.signalTag}
                              dotColor={signalDotColor(item.signalTag)}
                            />
                          </td>
                          <td className="whitespace-nowrap">
                            <ChevronRight size={15} className="nx-cat-chevron" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <WalboxPagination
                page={streamListPage.page}
                totalPages={streamListPage.totalPages}
                totalItems={streamListPage.totalItems}
                pageSize={streamListPage.pageSize}
                onPageChange={streamListPage.setPage}
                onPageSizeChange={streamListPage.setPageSize}
                itemLabel="live signals"
              />
            </section>
          ) : (
            /* GRID MODE: Visual 2-Column Content Cards (for Video/Marketing Review) */
            <div className="flex flex-col gap-3 flex-1">
              <div className="nx-row-even">
                {streamGridPage.pageItems.map((item) => {
                const isSocial = item.metrics.views !== undefined || item.metrics.likes !== undefined;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedMentionId(item.id)}
                    className="card nx-stream-card p-5 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PlatformLogo platform={item.platform} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-small font-medium text-fg truncate">
                              {item.authorHandle}
                            </span>
                            {item.sourceKind === 'Paid Ad' && (
                              <WalboxBadge tone="outline">Ad</WalboxBadge>
                            )}
                          </div>
                          <div className="text-caption text-fg-3 tnum">
                            {PLATFORM_LABELS[item.platform]} {item.contentType}, {item.publishedAgo}
                          </div>
                        </div>
                      </div>
                      <WalboxStatusPill
                        label={item.signalTag}
                        dotColor={signalDotColor(item.signalTag)}
                      />
                    </div>

                    {item.video && (
                      <div
                        className="nx-video-preview-card"
                        style={{ height: '124px', padding: 0, border: 0 }}
                      >
                        <img
                          src={getVideoThumbnail(`${item.text} ${item.linkedSku ?? ''}`)}
                          alt={`${item.authorHandle} video thumbnail`}
                          className="w-full h-full object-cover"
                          style={{
                            outline: '1px solid oklch(0 0 0 / 0.1)',
                            outlineOffset: '-1px',
                          }}
                        />
                        <div
                          className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-4"
                          style={{
                            background: 'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.62) 100%)',
                          }}
                        >
                          <span className="nx-video-play-circle">
                            <Play size={12} fill="currentColor" style={{ marginLeft: '1.5px' }} />
                          </span>
                          <span className="text-caption text-white px-2 truncate max-w-full">
                            {item.video.transcriptExcerpt}
                          </span>
                        </div>
                        <span className="nx-video-duration">{item.video.duration}</span>
                      </div>
                    )}

                    <p className="m-0 text-small text-fg nx-clamp-2">{item.text}</p>

                    <div
                      className="mt-auto pt-3 flex items-center justify-between gap-2 text-caption tnum"
                      style={{ borderTop: '1px solid var(--border-subtle)' }}
                    >
                      {isSocial ? (
                        <div className="flex items-center gap-3 text-fg-2">
                          <span className="inline-flex items-center gap-1">
                            <Eye size={13} className="text-fg-3" />
                            {formatCompact(item.metrics.views ?? 0)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Heart size={13} className="text-fg-3" />
                            {formatCompact(item.metrics.likes ?? 0)}
                          </span>
                          <span className="text-fg-success font-medium">
                            {item.metrics.engagementRatePct?.toFixed(1)}% ER
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-fg-2">
                          <Star size={13} style={{ color: 'var(--status-warning)' }} />
                          <span className="font-medium text-fg">{item.metrics.rating?.toFixed(1)}</span>
                          <span>({item.metrics.helpfulVotes ?? 0} helpful)</span>
                        </div>
                      )}
                      <span className="text-fg-3">{item.linkedSku ?? 'Unlinked'}</span>
                    </div>
                  </button>
                );
              })}
              </div>
              <section className="card overflow-hidden" style={{ padding: 0 }}>
                <WalboxPagination
                  page={streamGridPage.page}
                  totalPages={streamGridPage.totalPages}
                  totalItems={streamGridPage.totalItems}
                  pageSize={streamGridPage.pageSize}
                  onPageChange={streamGridPage.setPage}
                  onPageSizeChange={streamGridPage.setPageSize}
                  pageSizeOptions={[4, 6, 8, 12]}
                  itemLabel="live signals"
                  bordered={false}
                />
              </section>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: COMMERCE & SKUS (SUMMARY STRIP + STORE SALES, RATING, COMMENTS) ==================== */}
      {section === 'commerce' && (
        <div className="flex flex-col gap-4 flex-1">
          {/* 4-Column Commerce Summary Strip matching Live Stream */}
          <section className="card overflow-hidden" style={{ padding: 0 }}>
            <div className="nx-kpi-strip-4 tnum">
              <div>
                <div className="text-caption text-fg-3">Units sold (7d)</div>
                <div className="text-heading font-semibold text-fg mt-1">
                  {commerceSummary.totalUnits.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-caption text-fg-3">Average rating</div>
                <div className="text-heading font-semibold text-fg mt-1 inline-flex items-center gap-1">
                  <Star size={16} style={{ color: 'var(--status-warning)' }} />
                  <span>{commerceSummary.avgRating.toFixed(1)}</span>
                  <span className="text-caption font-normal text-fg-3">/ 5.0</span>
                </div>
              </div>
              <div>
                <div className="text-caption text-fg-3">Buyer comments (24h)</div>
                <div className="text-heading font-semibold text-fg mt-1">
                  {commerceSummary.totalComments}
                  {commerceSummary.totalFlagged > 0 && (
                    <span className="text-caption font-medium text-fg-danger">
                      {' '}({commerceSummary.totalFlagged} flagged)
                    </span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-caption text-fg-3">Average return rate</div>
                <div className="text-heading font-semibold text-fg mt-1">
                  {commerceSummary.avgReturn.toFixed(1)}%
                </div>
              </div>
            </div>
          </section>

          <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
            <div className="nx-table-wrap">
              <table className="nx-table nx-cat-table">
                <thead>
                  <tr>
                    <WalboxTh
                      label="Product"
                      sortable
                      sortDir={commerceTable.sortKey === 'product' ? commerceTable.sortDir : null}
                      onSort={() => commerceTable.toggleSort('product')}
                      filterMode="text"
                      filterValue={commerceTable.filters.product ?? ''}
                      onFilterChange={(v) => commerceTable.setFilter('product', v)}
                    />
                    <WalboxTh
                      label="SKU"
                      sortable
                      sortDir={commerceTable.sortKey === 'sku' ? commerceTable.sortDir : null}
                      onSort={() => commerceTable.toggleSort('sku')}
                      filterMode="text"
                      filterValue={commerceTable.filters.sku ?? ''}
                      onFilterChange={(v) => commerceTable.setFilter('sku', v)}
                    />
                    <WalboxTh
                      label="Units sold (7d)"
                      sortable
                      sortDir={commerceTable.sortKey === 'units' ? commerceTable.sortDir : null}
                      onSort={() => commerceTable.toggleSort('units')}
                    />
                    <WalboxTh
                      label="Rating"
                      sortable
                      sortDir={commerceTable.sortKey === 'rating' ? commerceTable.sortDir : null}
                      onSort={() => commerceTable.toggleSort('rating')}
                    />
                    <WalboxTh
                      label="Comments (24h)"
                      sortable
                      sortDir={commerceTable.sortKey === 'comments' ? commerceTable.sortDir : null}
                      onSort={() => commerceTable.toggleSort('comments')}
                    />
                    <WalboxTh
                      label="Return rate"
                      sortable
                      sortDir={commerceTable.sortKey === 'returns' ? commerceTable.sortDir : null}
                      onSort={() => commerceTable.toggleSort('returns')}
                    />
                    <WalboxTh
                      label="Status"
                      sortable
                      sortDir={commerceTable.sortKey === 'status' ? commerceTable.sortDir : null}
                      onSort={() => commerceTable.toggleSort('status')}
                      filterMode="select"
                      filterValue={commerceTable.filters.status ?? ''}
                      filterOptions={commerceTable.getOptions('status')}
                      onFilterChange={(v) => commerceTable.setFilter('status', v)}
                    />
                    <th aria-label="Open SKU monitor" style={{ width: '40px' }} />
                  </tr>
                </thead>
                <tbody>
                  {commercePage.pageItems.map((sku) => {
                    const isOpen = selectedSkuId === sku.id;
                    return (
                      <tr
                        key={sku.id}
                        className="nx-cat-row"
                        data-selected={isOpen ? 'true' : undefined}
                        onClick={() => setSelectedSkuId(sku.id)}
                      >
                        <td>
                          <div className="flex items-center gap-3 min-w-0">
                            <ProductThumb nameOrSku={`${sku.productName} ${sku.sku}`} alt={sku.productName} size={36} />
                            <div className="min-w-0">
                              <div className="text-small font-medium text-fg truncate">
                                {sku.productName}
                              </div>
                              <div className="text-caption text-fg-3 mt-0.5 truncate">
                                {sku.variant}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap tnum text-caption text-fg-2">
                          {sku.sku}
                        </td>
                        <td className="whitespace-nowrap tnum">
                          <div className="text-small font-medium text-fg">
                            {sku.unitsSold.toLocaleString()}
                          </div>
                          <div className="text-caption text-fg-success mt-0.5">
                            +{sku.unitsDeltaPct}%
                          </div>
                        </td>
                        <td className="whitespace-nowrap tnum">
                          <div className="inline-flex items-center gap-1 text-small font-medium text-fg">
                            <Star size={12} style={{ color: 'var(--status-warning)' }} />
                            <span>{sku.avgRating.toFixed(1)}</span>
                            <span
                              className={`text-caption ${
                                sku.ratingDelta < 0 ? 'text-fg-danger' : 'text-fg-success'
                              }`}
                            >
                              {sku.ratingDelta > 0 ? `+${sku.ratingDelta.toFixed(1)}` : sku.ratingDelta.toFixed(1)}
                            </span>
                          </div>
                          <div className="text-caption text-fg-3 mt-0.5">
                            {sku.totalReviews} reviews
                          </div>
                        </td>
                        <td className="whitespace-nowrap tnum">
                          <div className="text-small text-fg">{sku.newComments24h} new</div>
                          {sku.flaggedIssues > 0 ? (
                            <div className="text-caption text-fg-danger mt-0.5">
                              {sku.flaggedIssues} flagged
                            </div>
                          ) : (
                            <div className="text-caption text-fg-3 mt-0.5">Clean</div>
                          )}
                        </td>
                        <td className="whitespace-nowrap tnum text-small text-fg-2">
                          {sku.returnRatePct.toFixed(1)}%
                        </td>
                        <td className="whitespace-nowrap">
                          <WalboxStatusPill label={sku.status} dotColor={skuStatusDot(sku.status)} />
                        </td>
                        <td className="whitespace-nowrap">
                          <ChevronRight size={15} className="nx-cat-chevron" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
              <WalboxPagination
                page={commercePage.page}
                totalPages={commercePage.totalPages}
                totalItems={commercePage.totalItems}
                pageSize={commercePage.pageSize}
                onPageChange={commercePage.setPage}
                onPageSizeChange={commercePage.setPageSize}
                itemLabel="SKUs"
              />
            </section>
        </div>
      )}

      {/* ==================== TAB 3: UNIFIED WATCHLIST WITH BULK ACTIONS ==================== */}
      {section === 'watchlist' && (
        <div className="flex flex-col gap-4 flex-1">
          {/* 1:1 Walbox 4-Card Watchlist KPI Row */}
          <WalboxKpiGrid
            items={[
              {
                label: 'Active units',
                value: watchlistSummary.activeCount,
                sublabel: `of ${watchlistSummary.total} tracked`,
                icon: Radar,
              },
              {
                label: '24h signals',
                value: watchlistSummary.totalSignals24h.toLocaleString(),
                sublabel: 'real-time matches',
                icon: Eye,
              },
              {
                label: 'Email alerts on',
                value: watchlistSummary.emailOnCount,
                sublabel: 'instant delivery',
                icon: Bell,
              },
              {
                label: 'Platforms covered',
                value: watchlistSummary.platformCount,
                sublabel: 'active channels',
                icon: Hash,
              },
            ]}
          />

          {/* Bulk Action Bar when rows are checked */}
          {selectedWlIds.length > 0 && (
            <div className="card px-5 py-3 flex flex-wrap items-center justify-between gap-3 bg-subtle">
              <div className="flex items-center gap-3">
                <span className="text-small font-medium text-fg tnum">
                  {selectedWlIds.length} selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedWlIds([])}
                  className="border-0 bg-transparent text-caption text-fg-3 hover:text-fg cursor-pointer"
                  style={{ padding: 0 }}
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn nx-btn-sm"
                  onClick={() => {
                    onToggleWatchlistState(selectedWlIds, 'Paused');
                    setSelectedWlIds([]);
                  }}
                >
                  <Pause size={13} />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  className="btn nx-btn-sm"
                  onClick={() => {
                    onToggleWatchlistState(selectedWlIds, 'Active');
                    setSelectedWlIds([]);
                  }}
                >
                  <Play size={13} />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  className="btn nx-btn-sm"
                  onClick={() => {
                    onToggleWatchlistEmail(selectedWlIds, false);
                    setSelectedWlIds([]);
                  }}
                >
                  <BellOff size={13} />
                  <span>Mute email</span>
                </button>
                <button
                  type="button"
                  className="btn nx-btn-sm text-fg-danger"
                  onClick={() => {
                    onDeleteWatchlistUnits(selectedWlIds);
                    setSelectedWlIds([]);
                  }}
                >
                  <Trash2 size={13} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          )}

          <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
            <div className="nx-table-wrap">
              <table className="nx-table nx-cat-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px' }}>
                      <input
                        type="checkbox"
                        aria-label="Select all watchlist units"
                        checked={
                          watchlistPage.pageItems.length > 0 &&
                          watchlistPage.pageItems.every((u) => selectedWlIds.includes(u.id))
                        }
                        onChange={toggleAllVisibleWl}
                      />
                    </th>
                    <WalboxTh
                      label="Tracked unit"
                      sortable
                      sortDir={watchlistTable.sortKey === 'unit' ? watchlistTable.sortDir : null}
                      onSort={() => watchlistTable.toggleSort('unit')}
                      filterMode="text"
                      filterValue={watchlistTable.filters.unit ?? ''}
                      onFilterChange={(v) => watchlistTable.setFilter('unit', v)}
                    />
                    <WalboxTh
                      label="Type"
                      sortable
                      sortDir={watchlistTable.sortKey === 'type' ? watchlistTable.sortDir : null}
                      onSort={() => watchlistTable.toggleSort('type')}
                      filterMode="select"
                      filterValue={watchlistTable.filters.type ?? ''}
                      filterOptions={watchlistTable.getOptions('type')}
                      onFilterChange={(v) => watchlistTable.setFilter('type', v)}
                    />
                    <WalboxTh
                      label="Platforms"
                      sortable
                      sortDir={watchlistTable.sortKey === 'platforms' ? watchlistTable.sortDir : null}
                      onSort={() => watchlistTable.toggleSort('platforms')}
                      filterMode="text"
                      filterValue={watchlistTable.filters.platforms ?? ''}
                      onFilterChange={(v) => watchlistTable.setFilter('platforms', v)}
                    />
                    <WalboxTh
                      label="24h signals"
                      sortable
                      sortDir={watchlistTable.sortKey === 'signals' ? watchlistTable.sortDir : null}
                      onSort={() => watchlistTable.toggleSort('signals')}
                    />
                    <WalboxTh
                      label="Alerts"
                      sortable
                      sortDir={watchlistTable.sortKey === 'alerts' ? watchlistTable.sortDir : null}
                      onSort={() => watchlistTable.toggleSort('alerts')}
                      filterMode="select"
                      filterValue={watchlistTable.filters.alerts ?? ''}
                      filterOptions={watchlistTable.getOptions('alerts')}
                      onFilterChange={(v) => watchlistTable.setFilter('alerts', v)}
                    />
                    <WalboxTh
                      label="Status"
                      sortable
                      sortDir={watchlistTable.sortKey === 'status' ? watchlistTable.sortDir : null}
                      onSort={() => watchlistTable.toggleSort('status')}
                      filterMode="select"
                      filterValue={watchlistTable.filters.status ?? ''}
                      filterOptions={watchlistTable.getOptions('status')}
                      onFilterChange={(v) => watchlistTable.setFilter('status', v)}
                    />
                    <th aria-label="Open watchlist unit" style={{ width: '40px' }} />
                  </tr>
                </thead>
                <tbody>
                  {filteredWatchlist.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-8 text-center text-small text-fg-3">
                        No watchlist units match the current filter.
                      </td>
                    </tr>
                  ) : (
                    watchlistPage.pageItems.map((unit) => {
                      const checked = selectedWlIds.includes(unit.id);
                      const isOpen = drawerWlId === unit.id;
                      return (
                        <tr
                          key={unit.id}
                          className="nx-cat-row"
                          data-selected={isOpen ? 'true' : undefined}
                          onClick={() => setDrawerWlId(unit.id)}
                        >
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${unit.label}`}
                              checked={checked}
                              onChange={() => toggleWlSelect(unit.id)}
                            />
                          </td>
                          <td>
                            <div className="min-w-0">
                              <div className="text-small font-medium text-fg truncate">
                                {unit.label}
                              </div>
                              <div className="text-caption text-fg-3 mt-0.5 truncate">
                                {unit.queryOrRef}
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap text-small text-fg-2">
                            {unit.type}
                          </td>
                          <td className="whitespace-nowrap">
                            <div className="inline-flex items-center" style={{ gap: '6px' }}>
                              {unit.platforms.map((p) => (
                                <PlatformLogo key={p} platform={p} size="xs" />
                              ))}
                            </div>
                          </td>
                          <td className="whitespace-nowrap tnum text-small font-medium text-fg">
                            {unit.signals24h.toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap text-caption text-fg-2">
                            {unit.emailEnabled ? 'Email & in-app' : 'In-app only'}
                          </td>
                          <td className="whitespace-nowrap">
                            <WalboxStatusPill
                              label={unit.state}
                              dotColor={
                                unit.state === 'Active'
                                  ? 'var(--status-success)'
                                  : 'var(--text-tertiary)'
                              }
                            />
                          </td>
                          <td className="whitespace-nowrap">
                            <ChevronRight size={15} className="nx-cat-chevron" />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <WalboxPagination
              page={watchlistPage.page}
              totalPages={watchlistPage.totalPages}
              totalItems={watchlistPage.totalItems}
              pageSize={watchlistPage.pageSize}
              onPageChange={watchlistPage.setPage}
              onPageSizeChange={watchlistPage.setPageSize}
              itemLabel="tracked units"
            />
          </section>
        </div>
      )}

      {/* ==================== DRAWER 1: VIDEO / POST / REVIEW INSPECTOR ==================== */}
      {activeMention && (
        <div
          className="nx-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeMention.authorHandle} post details`}
          onClick={() => setSelectedMentionId(null)}
        >
          <aside className="nx-drawer" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 px-6 py-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <WalboxStatusPill
                label={activeMention.signalTag}
                dotColor={signalDotColor(activeMention.signalTag)}
              />
              <button
                type="button"
                className="btn nx-icon-btn"
                aria-label="Close post details"
                onClick={() => setSelectedMentionId(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
              {/* Video Preview Player Card when media is video */}
              {activeMention.video && (
                <div className="nx-video-preview-card" style={{ padding: 0, border: 0 }}>
                  <img
                    src={getVideoThumbnail(`${activeMention.text} ${activeMention.linkedSku ?? ''}`)}
                    alt={`${activeMention.authorHandle} video`}
                    className="w-full h-full object-cover"
                    style={{
                      outline: '1px solid oklch(0 0 0 / 0.1)',
                      outlineOffset: '-1px',
                    }}
                  />
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2"
                    style={{
                      background: 'linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.65) 100%)',
                    }}
                  >
                    <a
                      href={activeMention.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn nx-btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      <Play size={13} fill="currentColor" />
                      <span>Open {PLATFORM_LABELS[activeMention.platform]} {activeMention.contentType}</span>
                    </a>
                    <span className="text-caption text-white tnum" style={{ opacity: 0.9 }}>
                      Duration {activeMention.video.duration}
                      {activeMention.campaignName ? `, ${activeMention.campaignName}` : ''}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <PlatformLogo platform={activeMention.platform} size="md" />
                <div className="min-w-0">
                  <h2 className="text-heading font-semibold text-fg m-0 truncate">
                    {activeMention.authorHandle}
                  </h2>
                  <p className="text-small text-fg-2 m-0 mt-0.5">
                    {PLATFORM_LABELS[activeMention.platform]} {activeMention.contentType}
                    {activeMention.followersLabel ? ` · ${activeMention.followersLabel}` : ''}
                  </p>
                </div>
              </div>

              <div className="nx-quote-item">
                <p className="m-0 text-small text-fg">{activeMention.text}</p>
                <span className="text-caption text-fg-3 tnum">
                  Published {activeMention.publishedAgo}
                </span>
              </div>

              {/* Video Hook & Creator Impact Analysis (Revuze Video Intel + TikTok Shop) */}
              {(() => {
                const impact = analyzeMentionImpact(activeMention);
                return (
                  <div className="flex flex-col gap-3">
                    <div
                      className="grid grid-cols-3 gap-3 bg-subtle tnum"
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-micro text-fg-3">Viral potential</div>
                        <div className="text-body font-semibold text-fg mt-0.5">
                          {impact.viralScore}/100
                        </div>
                        <div className="text-micro text-fg-2 mt-0.5">{impact.viralLabel}</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-micro text-fg-3">Buyer intent</div>
                        <div className="text-body font-semibold text-fg mt-0.5">
                          {impact.intentPct}%
                        </div>
                        <div
                          className={`text-micro mt-0.5 ${
                            impact.intentLabel === 'High' ? 'text-fg-success' : 'text-fg-2'
                          }`}
                        >
                          {impact.intentLabel} intent
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-micro text-fg-3">SKU sentiment</div>
                        <div
                          className={`text-body font-semibold mt-0.5 ${
                            impact.sentimentLabel === 'Positive'
                              ? 'text-fg-success'
                              : impact.sentimentLabel === 'Risk'
                              ? 'text-fg-danger'
                              : 'text-fg'
                          }`}
                        >
                          {impact.sentimentPct}%
                        </div>
                        <div className="text-micro text-fg-2 mt-0.5">{impact.sentimentLabel}</div>
                      </div>
                    </div>

                    <div
                      className="bg-subtle flex flex-col"
                      style={{
                        padding: '14px 16px',
                        borderRadius: '12px',
                        border: '1px solid var(--border-subtle)',
                        gap: '10px',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-caption font-medium text-fg-2">
                          {activeMention.video ? 'Video hook & creator impact' : 'Creator & conversion angle'}
                        </span>
                        <span className="text-micro text-fg-3">{activeMention.sourceKind}</span>
                      </div>
                      {activeMention.video && (
                        <div>
                          <div className="text-micro text-fg-3">Opening hook (0:00–0:03)</div>
                          <div className="text-small font-medium text-fg mt-0.5" style={{ lineHeight: '20px' }}>
                            “{impact.openingHook}”
                          </div>
                        </div>
                      )}
                      <div
                        className="flex flex-col gap-2 pt-2.5 text-caption"
                        style={{ borderTop: '1px solid var(--border-subtle)' }}
                      >
                        <div className="grid gap-2" style={{ gridTemplateColumns: '108px minmax(0, 1fr)' }}>
                          <span className="text-fg-3">Conversion angle</span>
                          <span className="text-fg-2">{impact.angle}</span>
                        </div>
                        <div className="grid gap-2" style={{ gridTemplateColumns: '108px minmax(0, 1fr)' }}>
                          <span className="text-fg-3">Creator impact</span>
                          <span className="text-fg font-medium">{impact.creatorVerdict}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Timestamped Transcript Key Moments (Video only) */}
              {activeMention.video && (
                <div
                  className="flex flex-col gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <span className="text-caption font-medium text-fg">Key transcript moments</span>
                  {activeMention.video.keyMoments.map((km) => (
                    <div key={km.time} className="flex items-baseline gap-3 text-caption">
                      <span className="tnum font-medium text-fg shrink-0">{km.time}</span>
                      <span className="text-fg-2">{km.text}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Top Comments Preview (Video only) */}
              {activeMention.video && activeMention.video.topComments.length > 0 && (
                <div
                  className="flex flex-col gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <span className="text-caption font-medium text-fg">Top buying comments</span>
                  {activeMention.video.topComments.map((cmt, idx) => (
                    <div
                      key={idx}
                      className="py-2 flex flex-col gap-0.5 text-caption"
                      style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-fg">{cmt.author}</span>
                        <span className="text-fg-3 tnum">{cmt.likes} likes</span>
                      </div>
                      <span className="text-fg-2">{cmt.text}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Engagement Metrics */}
              <div
                className="flex flex-col gap-2 pt-4 tnum"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <span className="text-caption font-medium text-fg">Engagement breakdown</span>
                <div className="grid grid-cols-2 gap-3 mt-1">
                  {activeMention.metrics.views !== undefined && (
                    <div>
                      <div className="text-caption text-fg-3">Views</div>
                      <div className="text-heading font-semibold text-fg">
                        {formatCompact(activeMention.metrics.views)}
                      </div>
                    </div>
                  )}
                  {activeMention.metrics.engagementRatePct !== undefined && (
                    <div>
                      <div className="text-caption text-fg-3">Engagement rate</div>
                      <div className="text-heading font-semibold text-fg-success">
                        {activeMention.metrics.engagementRatePct.toFixed(1)}%
                      </div>
                    </div>
                  )}
                  {activeMention.metrics.likes !== undefined && (
                    <div>
                      <div className="text-caption text-fg-3">Likes</div>
                      <div className="text-body font-medium text-fg">
                        {activeMention.metrics.likes.toLocaleString()}
                      </div>
                    </div>
                  )}
                  {activeMention.metrics.comments !== undefined && (
                    <div>
                      <div className="text-caption text-fg-3">Comments</div>
                      <div className="text-body font-medium text-fg">
                        {activeMention.metrics.comments.toLocaleString()}
                      </div>
                    </div>
                  )}
                  {activeMention.metrics.shares !== undefined && (
                    <div>
                      <div className="text-caption text-fg-3">Shares</div>
                      <div className="text-body font-medium text-fg">
                        {activeMention.metrics.shares.toLocaleString()}
                      </div>
                    </div>
                  )}
                  {activeMention.metrics.rating !== undefined && (
                    <div>
                      <div className="text-caption text-fg-3">Rating</div>
                      <div className="text-heading font-semibold text-fg">
                        {activeMention.metrics.rating.toFixed(1)} / 5.0
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Attribution */}
              <div
                className="flex flex-col pt-4"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">Source</span>
                  <span className="text-fg">
                    {activeMention.sourceKind}
                    {activeMention.campaignName ? ` (${activeMention.campaignName})` : ''}
                  </span>
                </div>
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">Watchlist</span>
                  <span className="text-fg-2">{activeMention.matchedUnit}</span>
                </div>
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">SKU</span>
                  {activeMention.linkedSku ? (
                    <button
                      type="button"
                      onClick={() => {
                        const sku = activeMention.linkedSku!;
                        setSelectedMentionId(null);
                        onNavigate('catalog', { sku });
                      }}
                      className="border-0 bg-transparent p-0 text-left tnum font-medium text-fg cursor-pointer"
                      style={{ textDecoration: 'underline', textUnderlineOffset: '3px' }}
                    >
                      {activeMention.linkedSku}
                    </button>
                  ) : (
                    <span className="text-fg-3">Unlinked</span>
                  )}
                </div>
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">URL</span>
                  <a
                    href={activeMention.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-caption text-fg-2 hover:text-fg"
                  >
                    <span className="truncate">{activeMention.sourceUrl}</span>
                    <ExternalLink size={12} className="shrink-0" />
                  </a>
                </div>
              </div>
            </div>

            <div
              className="flex flex-wrap items-center justify-end gap-2 px-6 py-4"
              style={{ borderTop: '1px solid var(--border-default)' }}
            >
              <button
                type="button"
                className="btn nx-btn-sm"
                onClick={() => {
                  const mention = activeMention;
                  setSelectedMentionId(null);
                  onSendToInbox(mention);
                }}
              >
                Send to Inbox
              </button>
              <button
                type="button"
                className="primary nx-btn-sm"
                onClick={() => {
                  const mention = activeMention;
                  setSelectedMentionId(null);
                  onLogDecision({
                    title: `${mention.linkedSku ?? PLATFORM_LABELS[mention.platform]} action from live signal`,
                    action: `Address signal from ${mention.authorHandle}: "${mention.text.slice(0, 90)}"`,
                    indicator: 'Signal mention share (%)',
                  });
                }}
              >
                Log decision
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== DRAWER 2: COMMERCE SKU LIVE MONITOR ==================== */}
      {activeSku && (
        <div
          className="nx-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeSku.productName} live commerce monitor`}
          onClick={() => setSelectedSkuId(null)}
        >
          <aside className="nx-drawer" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 px-6 py-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <WalboxStatusPill label={activeSku.status} dotColor={skuStatusDot(activeSku.status)} />
              <button
                type="button"
                className="btn nx-icon-btn"
                aria-label="Close SKU monitor"
                onClick={() => setSelectedSkuId(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <ProductThumb
                  nameOrSku={`${activeSku.productName} ${activeSku.sku}`}
                  alt={activeSku.productName}
                  size={48}
                />
                <div className="min-w-0">
                  <h2 className="text-heading font-semibold text-fg m-0 truncate">
                    {activeSku.productName}
                  </h2>
                  <p className="text-small text-fg-2 m-0 mt-0.5 tnum">
                    {activeSku.sku}, {activeSku.variant}
                  </p>
                </div>
              </div>

              {/* 2-Column Live Commerce KPIs */}
              <div
                className="grid grid-cols-2 gap-4 pt-4 tnum"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <div>
                  <div className="text-caption text-fg-3">Units sold (7d)</div>
                  <div className="text-display font-semibold text-fg">
                    {activeSku.unitsSold.toLocaleString()}
                  </div>
                  <div className="text-caption text-fg-success">+{activeSku.unitsDeltaPct}% vs prior</div>
                </div>
                <div>
                  <div className="text-caption text-fg-3">Average rating</div>
                  <div className="text-display font-semibold text-fg">
                    {activeSku.avgRating.toFixed(1)}
                  </div>
                  <div className="text-caption text-fg-2">{activeSku.totalReviews} verified reviews</div>
                </div>
              </div>

              {/* Store-by-Store Breakdown */}
              <div
                className="flex flex-col gap-2 pt-4 tnum"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <span className="text-caption font-medium text-fg">Store breakdown</span>
                {activeSku.storeBreakdown.map((st) => (
                  <div key={st.storeName} className="flex items-center justify-between py-1 text-small">
                    <span className="inline-flex items-center gap-2 text-fg-2">
                      <PlatformLogo platform={st.platform} size="xs" />
                      <span>{st.storeName}</span>
                    </span>
                    <span className="text-fg font-medium">
                      {st.unitsSold} units, {st.avgRating.toFixed(1)}★
                    </span>
                  </div>
                ))}
              </div>

              {/* Rating Distribution */}
              <div
                className="flex flex-col gap-2 pt-4 tnum"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <span className="text-caption font-medium text-fg">Rating distribution</span>
                {activeSku.ratingBreakdown.map((rb) => (
                  <div key={rb.stars} className="flex items-center gap-3 text-caption">
                    <span className="text-fg-2 shrink-0" style={{ width: '28px' }}>
                      {rb.stars}★
                    </span>
                    <div className="flex-1 nx-eval-track" style={{ height: '6px' }}>
                      <div
                        className="nx-eval-current"
                        style={{ width: `${rb.pct}%`, backgroundColor: 'var(--text-primary)' }}
                      />
                    </div>
                    <span className="text-fg-3 shrink-0" style={{ width: '32px', textAlign: 'end' }}>
                      {rb.pct}%
                    </span>
                  </div>
                ))}
              </div>

              {/* Active Social Campaigns Driving This SKU */}
              {activeSku.activeCampaigns.length > 0 && (
                <div
                  className="flex flex-col gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <span className="text-caption font-medium text-fg">Active social campaigns</span>
                  <div className="flex flex-wrap gap-2">
                    {activeSku.activeCampaigns.map((camp) => (
                      <WalboxBadge key={camp} tone="neutral">
                        {camp}
                      </WalboxBadge>
                    ))}
                  </div>
                </div>
              )}

              {/* Latest Verified Buyer Reviews */}
              <div
                className="flex flex-col gap-2 pt-4"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <span className="text-caption font-medium text-fg">Latest buyer reviews</span>
                {activeSku.recentReviews.map((rev, idx) => (
                  <div
                    key={rev.id}
                    className="py-2 flex flex-col gap-1 text-caption"
                    style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-fg">
                        {rev.author} ({rev.storeName})
                      </span>
                      <span className="tnum text-fg-2">{rev.rating}.0★, {rev.time}</span>
                    </div>
                    <p className="m-0 text-fg-2">{rev.text}</p>
                  </div>
                ))}
              </div>
            </div>

            <div
              className="flex flex-wrap items-center justify-end gap-2 px-6 py-4"
              style={{ borderTop: '1px solid var(--border-default)' }}
            >
              <button
                type="button"
                className="btn nx-btn-sm"
                onClick={() => {
                  const skuCode = activeSku.sku;
                  setSelectedSkuId(null);
                  onNavigate('catalog', { sku: skuCode });
                }}
              >
                View in Catalog
              </button>
              <button
                type="button"
                className="primary nx-btn-sm"
                onClick={() => {
                  const skuObj = activeSku;
                  setSelectedSkuId(null);
                  onLogDecision({
                    title: `${skuObj.productName} (${skuObj.sku}) ${skuObj.status === 'Rating dip' ? 'rating recovery' : 'growth action'}`,
                    action:
                      skuObj.status === 'Rating dip'
                        ? `Inspect ${skuObj.flaggedIssues} flagged issues across ${skuObj.storeBreakdown.map((s) => s.storeName).join(' and ')}`
                        : `Expand inventory and campaign coverage for ${skuObj.sku} (+${skuObj.unitsDeltaPct}% 7d units)`,
                    indicator: skuObj.status === 'Rating dip' ? 'Average SKU rating (★)' : '7-day units sold',
                    sources: skuObj.storeBreakdown.map((s) => s.storeName),
                  });
                }}
              >
                Log decision
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== DRAWER 3: WATCHLIST UNIT INSPECTOR ==================== */}
      {activeWatchlistUnit && (
        <div
          className="nx-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeWatchlistUnit.label} details`}
          onClick={() => setDrawerWlId(null)}
        >
          <aside className="nx-drawer" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 px-6 py-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <WalboxStatusPill
                label={activeWatchlistUnit.state}
                dotColor={
                  activeWatchlistUnit.state === 'Active'
                    ? 'var(--status-success)'
                    : 'var(--text-tertiary)'
                }
              />
              <button
                type="button"
                className="btn nx-icon-btn"
                aria-label="Close watchlist unit"
                onClick={() => setDrawerWlId(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
              <div>
                <WalboxBadge tone="neutral">{activeWatchlistUnit.type}</WalboxBadge>
                <h2 className="text-heading font-semibold text-fg m-0 mt-2">
                  {activeWatchlistUnit.label}
                </h2>
                <p className="text-small text-fg-2 m-0 mt-1">
                  {activeWatchlistUnit.queryOrRef}
                </p>
              </div>

              <div
                className="flex flex-col pt-4"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">Platforms</span>
                  <span className="text-fg">
                    {activeWatchlistUnit.platforms.map((p) => PLATFORM_LABELS[p]).join(', ')}
                  </span>
                </div>
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">24h volume</span>
                  <span className="tnum font-medium text-fg">
                    {activeWatchlistUnit.signals24h} signals
                  </span>
                </div>
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">Alerts</span>
                  <span className="text-fg-2">
                    {activeWatchlistUnit.emailEnabled ? 'Email & in-app' : 'In-app only'}
                  </span>
                </div>
              </div>

              <div
                className="flex flex-col gap-2 pt-4"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <span className="text-caption font-medium text-fg">Recent real-time triggers</span>
                {activeWatchlistUnit.recentTriggers.map((tr, idx) => (
                  <div
                    key={tr.id}
                    className="py-2 flex flex-col gap-1 text-caption"
                    style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-fg-3 tnum">{tr.time}</span>
                      <WalboxBadge tone="neutral">{tr.matches} matches</WalboxBadge>
                    </div>
                    <p className="m-0 text-small text-fg-2">{tr.summary}</p>
                  </div>
                ))}
              </div>
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-2 px-6 py-4"
              style={{ borderTop: '1px solid var(--border-default)' }}
            >
              <button
                type="button"
                className="btn nx-btn-sm text-fg-danger"
                onClick={() => {
                  onDeleteWatchlistUnits([activeWatchlistUnit.id]);
                  setDrawerWlId(null);
                }}
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn nx-btn-sm"
                  onClick={() => onToggleWatchlistEmail([activeWatchlistUnit.id])}
                >
                  {activeWatchlistUnit.emailEnabled ? <BellOff size={14} /> : <Bell size={14} />}
                  <span>{activeWatchlistUnit.emailEnabled ? 'Mute email' : 'Enable email'}</span>
                </button>
                <button
                  type="button"
                  className="primary nx-btn-sm"
                  onClick={() => onToggleWatchlistState([activeWatchlistUnit.id])}
                >
                  {activeWatchlistUnit.state === 'Active' ? <Pause size={14} /> : <Play size={14} />}
                  <span>{activeWatchlistUnit.state === 'Active' ? 'Pause' : 'Resume'}</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== MODAL: ADD TO WATCHLIST ==================== */}
      {createOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add unit to watchlist"
          onClick={() => setCreateOpen(false)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Add to Watchlist</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Track a brand account, marketing campaign, keyword, hashtag, competitor, or store SKU alert.
                </p>
              </div>
              <button type="button" className="btn nx-icon-btn" onClick={() => setCreateOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleCreateUnit} className="mt-4 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Unit type</span>
                  <WalboxSelect<WatchlistUnitType>
                    variant="field"
                    ariaLabel="Unit type"
                    value={newType}
                    onChange={setNewType}
                    options={WATCHLIST_TYPES.map((t) => ({ value: t, label: t }))}
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Display label</span>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="e.g. Q1 Travel Kit Spark Ads"
                    className="field"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-caption font-medium text-fg">Handle, campaign ID, query, or SKU rule</span>
                <input
                  type="text"
                  required
                  value={newQuery}
                  onChange={(e) => setNewQuery(e.target.value)}
                  placeholder={queryPlaceholder[newType]}
                  className="field"
                />
              </label>

              <div className="flex flex-col gap-2">
                <span className="text-caption font-medium text-fg">Platforms</span>
                <PlatformPicker
                  platforms={ALL_PLATFORMS}
                  selected={newPlatforms}
                  onSelect={toggleNewPlatform}
                />
              </div>

              <label className="flex items-center gap-2 text-small text-fg-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newEmail}
                  onChange={(e) => setNewEmail(e.target.checked)}
                />
                <span>Send email alert on spike or rating dip</span>
              </label>

              <div
                className="flex items-center justify-end gap-2 pt-4"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  Activate listener
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
