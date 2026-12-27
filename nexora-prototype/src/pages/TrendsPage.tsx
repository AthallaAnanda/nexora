import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Download, Layers } from 'lucide-react';
import type { NavFocus, StoreComparisonRow, TrendRecord } from '../data/types';
import { AUDIENCE_SEGMENTS } from '../data/workspaceData';
import { SegmentsPage } from './GovernancePages';
import {
  usePagination,
  useTableSortFilter,
  WalboxBadge,
  WalboxPagination,
  WalboxSectionHeader,
  WalboxSelect,
  WalboxStatusPill,
  WalboxTabBar,
  WalboxTh,
} from '../components/WalboxPrimitives';
import { inferPlatformsFromText, PLATFORM_DISPLAY, PlatformLogo } from '../components/BrandAssets';

interface TrendsPageProps {
  trends: TrendRecord[];
  storeComparison: StoreComparisonRow[];
  focus?: NavFocus | null;
  onOpenTrend?: (id: string) => void;
}

export const TrendsPage: React.FC<TrendsPageProps> = ({
  trends,
  storeComparison,
  focus,
  onOpenTrend,
}) => {
  const [view, setView] = useState<'trends' | 'segments'>('trends');

  useEffect(() => {
    if (focus?.tab === 'segments' || focus?.tab === 'trends') {
      setView(focus.tab);
    }
  }, [focus]);
  const [timeWindow, setTimeWindow] = useState<'7d' | '14d' | '30d'>('7d');
  const [excludeTopThread, setExcludeTopThread] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(trends[0]?.id ?? '');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(trends.map((t) => t.category)))],
    [trends]
  );

  const visible = useMemo(
    () => trends.filter((t) => (categoryFilter === 'All' ? true : t.category === categoryFilter)),
    [trends, categoryFilter]
  );

  const trendsTable = useTableSortFilter(
    visible,
    useMemo(
      () => ({
        topic: {
          sortBy: (t: TrendRecord) => t.topic,
          filterBy: (t: TrendRecord) => `${t.topic} ${t.category}`,
          filterMode: 'text' as const,
        },
        source: {
          sortBy: (t: TrendRecord) => t.source,
          filterBy: (t: TrendRecord) => t.source,
          filterMode: 'select' as const,
        },
        base: { sortBy: (t: TrendRecord) => (t.denomA > 0 ? t.uniqueA / t.denomA : -1) },
        curr: { sortBy: (t: TrendRecord) => (t.denomB > 0 ? t.uniqueB / t.denomB : -1) },
        vol: { sortBy: (t: TrendRecord) => t.uniqueB - t.uniqueA },
        share: {
          sortBy: (t: TrendRecord) =>
            t.denomA > 0 && t.denomB > 0 ? t.uniqueB / t.denomB - t.uniqueA / t.denomA : -999,
        },
        threads: { sortBy: (t: TrendRecord) => t.threadCount ?? -1 },
        status: {
          sortBy: (t: TrendRecord) => t.status,
          filterBy: (t: TrendRecord) => t.status,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const storesTable = useTableSortFilter(
    storeComparison,
    useMemo(
      () => ({
        store: {
          sortBy: (r: StoreComparisonRow) => r.storeName,
          filterBy: (r: StoreComparisonRow) => `${r.storeName} ${r.platform}`,
          filterMode: 'text' as const,
        },
        orders: { sortBy: (r: StoreComparisonRow) => r.orders },
        demand: { sortBy: (r: StoreComparisonRow) => r.demandSharePct },
        returns: { sortBy: (r: StoreComparisonRow) => r.returnRatePct },
        repeat: { sortBy: (r: StoreComparisonRow) => r.repeatRatePct ?? -1 },
        reply: { sortBy: (r: StoreComparisonRow) => r.medianReplyMin },
      }),
      []
    )
  );

  const trendsPage = usePagination(trendsTable.rows, 5);
  const storesPage = usePagination(storesTable.rows, 8);

  const selected =
    visible.find((t) => t.id === selectedTopicId) ?? visible[0] ?? trends[0];

  const computeRow = (t: TrendRecord) => {
    const effNumB =
      excludeTopThread && t.topThreadCount !== null ? t.uniqueB - t.topThreadCount : t.uniqueB;
    const effDenomB =
      excludeTopThread && t.topThreadDenom !== null ? t.denomB - t.topThreadDenom : t.denomB;

    const shareA = t.denomA > 0 ? (t.uniqueA / t.denomA) * 100 : null;
    const shareB = effDenomB > 0 ? (effNumB / effDenomB) * 100 : null;
    const shareDiff = shareA !== null && shareB !== null ? shareB - shareA : null;
    const volPct =
      t.uniqueA > 0 && effDenomB > 0
        ? Math.round(((effNumB - t.uniqueA) / t.uniqueA) * 100)
        : null;

    return { effNumB, effDenomB, shareA, shareB, shareDiff, volPct };
  };

  const statusColor = (status: TrendRecord['status']) => {
    switch (status) {
      case 'Verified Lift':
        return 'var(--status-success)';
      case 'Single-Thread Concentrated':
        return 'var(--status-warning)';
      case 'Volume Up · Share Down':
        return 'var(--project-violet)';
      case 'Insufficient Data':
        return 'var(--status-danger)';
      default:
        return 'var(--status-neutral)';
    }
  };

  const shortStatus = (status: TrendRecord['status']) => {
    if (status === 'Single-Thread Concentrated') return 'Concentrated';
    if (status === 'Volume Up · Share Down') return 'Share down';
    return status;
  };

  const handleExportCsv = () => {
    const rows = [
      ['Topic', 'Category', 'Source', 'Baseline Share %', 'Current Share %', 'Status'],
      ...visible.map((t) => {
        const c = computeRow(t);
        return [
          t.topic,
          t.category,
          t.source,
          c.shareA !== null ? c.shareA.toFixed(1) : 'Insufficient Data',
          c.shareB !== null ? c.shareB.toFixed(1) : 'Insufficient Data',
          t.status,
        ];
      }),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexora-market-trends.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const selStats = selected ? computeRow(selected) : null;
  const verifiedCount = trends.filter((t) => t.status === 'Verified Lift').length;
  const concentratedCount = trends.filter((t) => t.status === 'Single-Thread Concentrated').length;
  const insufficientCount = trends.filter((t) => t.status === 'Insufficient Data').length;

  // Dynamic SVG points for selected topic
  const chartGeom = useMemo(() => {
    if (!selected || !selStats) return null;
    const baseY = selStats.shareA !== null ? Math.max(24, Math.min(106, 112 - selStats.shareA * 6)) : 96;
    const endY = selStats.shareB !== null ? Math.max(20, Math.min(108, 112 - selStats.shareB * 6)) : baseY;
    const midY = selected.status === 'Single-Thread Concentrated' && !excludeTopThread
      ? baseY - 4
      : (baseY + endY) / 2;
    const stroke = statusColor(selected.status);
    return {
      baseY,
      endY,
      stroke,
      line: `M 8 ${baseY} L 96 ${baseY - 2} L 184 ${midY} L 272 ${(midY + endY) / 2} L 392 ${endY}`,
      area: `M 8 ${baseY} L 96 ${baseY - 2} L 184 ${midY} L 272 ${(midY + endY) / 2} L 392 ${endY} L 392 118 L 8 118 Z`,
    };
  }, [selected, selStats, excludeTopThread]);

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header (Walbox Reports + Real-time Live Window) */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-display font-semibold m-0 text-fg">
            Market Insights
          </h1>
          <p className="m-0 mt-1 text-small text-fg-2">
            Compare rising topics and customer segments across social and store channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <WalboxSelect<'7d' | '14d' | '30d'>
            ariaLabel="Comparison window"
            value={timeWindow}
            onChange={setTimeWindow}
            options={[
              { value: '7d', label: 'Last 7 days' },
              { value: '14d', label: 'Last 14 days' },
              { value: '30d', label: 'Last 30 days' },
            ]}
          />
          <button type="button" className="primary" onClick={handleExportCsv}>
            <Download size={14} strokeWidth={2} />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Insight View Tabs: Market trends | Audience segments */}
      <div
        className="flex flex-wrap items-center justify-between gap-3"
        style={{ borderBottom: '1px solid var(--border-default)' }}
      >
        <div style={{ marginBottom: '-1px' }}>
          <WalboxTabBar<'trends' | 'segments'>
            ariaLabel="Market insight views"
            value={view}
            onChange={setView}
            items={[
              { id: 'trends', label: 'Market trends', count: trends.length },
              { id: 'segments', label: 'Audience segments', count: AUDIENCE_SEGMENTS.length },
            ]}
          />
        </div>
        {view === 'trends' && (
          <div className="pb-2">
            <button
              type="button"
              className="filter-pill cursor-pointer"
              aria-pressed={excludeTopThread}
              onClick={() => setExcludeTopThread((v) => !v)}
            >
              {excludeTopThread ? 'Top thread excluded' : 'Exclude top thread'}
            </button>
          </div>
        )}
      </div>

      {view === 'segments' && <SegmentsPage embedded />}

      {false && (
        <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
          <div className="nx-table-wrap">
            <table className="nx-table nx-cat-table">
              <thead>
                <tr>
                  <WalboxTh
                    label="Store"
                    sortable
                    sortDir={storesTable.sortKey === 'store' ? storesTable.sortDir : null}
                    onSort={() => storesTable.toggleSort('store')}
                    filterMode="text"
                    filterValue={storesTable.filters.store ?? ''}
                    onFilterChange={(v) => storesTable.setFilter('store', v)}
                  />
                  <WalboxTh
                    label="Orders"
                    sortable
                    sortDir={storesTable.sortKey === 'orders' ? storesTable.sortDir : null}
                    onSort={() => storesTable.toggleSort('orders')}
                  />
                  <WalboxTh
                    label="Verified demand share"
                    sortable
                    sortDir={storesTable.sortKey === 'demand' ? storesTable.sortDir : null}
                    onSort={() => storesTable.toggleSort('demand')}
                  />
                  <WalboxTh
                    label="Return rate"
                    sortable
                    sortDir={storesTable.sortKey === 'returns' ? storesTable.sortDir : null}
                    onSort={() => storesTable.toggleSort('returns')}
                  />
                  <WalboxTh
                    label="Repeat purchase"
                    sortable
                    sortDir={storesTable.sortKey === 'repeat' ? storesTable.sortDir : null}
                    onSort={() => storesTable.toggleSort('repeat')}
                  />
                  <WalboxTh
                    label="Median reply"
                    align="end"
                    sortable
                    sortDir={storesTable.sortKey === 'reply' ? storesTable.sortDir : null}
                    onSort={() => storesTable.toggleSort('reply')}
                  />
                </tr>
              </thead>
              <tbody>
                {storesPage.pageItems.map((row) => (
                  <tr key={row.storeId}>
                    <td>
                      <div className="flex items-center gap-3">
                        <PlatformLogo platform={row.platform} size="md" />
                        <div>
                          <div className="text-small font-medium text-fg">{row.storeName}</div>
                          <div className="text-caption text-fg-3 mt-0.5" style={{ textTransform: 'capitalize' }}>
                            {row.platform.replace('_', ' ')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap tnum text-small font-medium text-fg">
                      {row.orders.toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap tnum text-small text-fg-2">
                      {row.demandSharePct.toFixed(1)}%
                    </td>
                    <td className="whitespace-nowrap tnum text-small text-fg-2">
                      {row.returnRatePct.toFixed(1)}%
                    </td>
                    <td className="whitespace-nowrap tnum text-small font-medium text-fg-success">
                      {row.repeatRatePct !== null ? `${row.repeatRatePct.toFixed(1)}%` : 'Unavailable'}
                    </td>
                    <td className="whitespace-nowrap tnum text-small text-fg-2">
                      {row.medianReplyMin}m
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WalboxPagination
            page={storesPage.page}
            totalPages={storesPage.totalPages}
            totalItems={storesPage.totalItems}
            pageSize={storesPage.pageSize}
            onPageChange={storesPage.setPage}
            onPageSizeChange={storesPage.setPageSize}
            itemLabel="stores"
          />
        </section>
      )}

      {view === 'trends' && (
        <>

      {/* Top Row: 2 Balanced Walbox Analytics Cards */}
      <div className="nx-row-even">
        {/* Left Card: Selected Topic Comparison (Mailchimp + Walbox Sprint card) */}
        {selected && selStats && chartGeom && (
          <section className="card flex flex-col gap-3" style={{ padding: '16px 18px' }}>
            <WalboxSectionHeader
              icon={Activity}
              title={selected.topic}
              right={
                <WalboxSelect
                  ariaLabel="Select topic to inspect"
                  value={selected.id}
                  onChange={setSelectedTopicId}
                  options={trends.map((t) => ({
                    value: t.id,
                    label: t.topic,
                    dotColor: statusColor(t.status),
                  }))}
                />
              }
            />

            <div className="flex items-end justify-between gap-2">
              <p className="m-0 flex items-baseline gap-2 min-w-0">
                <span className="text-kpi font-medium tracking-tight tabular-nums text-fg">
                  {selStats.shareB !== null ? `${selStats.shareB.toFixed(1)}%` : 'Insufficient Data'}
                </span>
                <span className="text-small text-fg-2 tabular-nums truncate">
                  {selStats.effDenomB > 0
                    ? `${selStats.effNumB} of ${selStats.effDenomB} unique mentions`
                    : 'Zero denominator'}
                </span>
              </p>

              {selStats.shareDiff !== null && (
                <WalboxBadge
                  tone={selStats.shareDiff > 0 ? 'success' : 'neutral'}
                  className="tabular-nums"
                >
                  {selStats.shareDiff >= 0
                    ? `+${selStats.shareDiff.toFixed(1)} pp`
                    : `${selStats.shareDiff.toFixed(1)} pp`}
                </WalboxBadge>
              )}
            </div>

            <div className="flex flex-col gap-1" style={{ minHeight: '96px' }}>
              <svg
                viewBox="0 0 420 124"
                className="w-full overflow-visible"
                style={{ height: '92px' }}
                role="img"
                aria-label={`${selected.topic} share trend`}
              >
                <defs>
                  <linearGradient id="nxTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartGeom.stroke} stopOpacity="0.2" />
                    <stop offset="100%" stopColor={chartGeom.stroke} stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {[28, 68, 108].map((y) => (
                  <line key={y} x1="0" y1={y} x2="420" y2={y} stroke="var(--border-subtle)" strokeWidth="1" />
                ))}
                <line
                  x1="8"
                  y1={chartGeom.baseY}
                  x2="412"
                  y2={chartGeom.baseY}
                  stroke="var(--text-tertiary)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                {selStats.effDenomB > 0 && (
                  <>
                    <path d={chartGeom.area} fill="url(#nxTrendGrad)" />
                    <path
                      d={chartGeom.line}
                      fill="none"
                      stroke={chartGeom.stroke}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle
                      cx="392"
                      cy={chartGeom.endY}
                      r="4.5"
                      fill="var(--bg-surface)"
                      stroke={chartGeom.stroke}
                      strokeWidth="2.2"
                    />
                  </>
                )}
              </svg>
              <div className="flex justify-between text-caption text-fg-3 tabular-nums">
                <span>Dec 8</span>
                <span>Dec 12</span>
                <span>Dec 15</span>
                <span>Dec 18</span>
                <span>Dec 21</span>
              </div>
            </div>

            <div className="pt-2.5 border-t border-line-subtle flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-caption text-fg-3">Sources:</span>
                {inferPlatformsFromText(selected.source).map((platform) => (
                  <span
                    key={platform}
                    className="inline-flex items-center text-caption text-fg-2 font-medium"
                    style={{ gap: '6px' }}
                  >
                    <PlatformLogo platform={platform} size="xs" />
                    <span>{PLATFORM_DISPLAY[platform].label}</span>
                  </span>
                ))}
              </div>
              <p className="m-0 text-caption text-fg-2" style={{ lineHeight: '18px' }}>
                {selected.note}
              </p>
            </div>
          </section>
        )}

        {/* Right Card: Topic Health Breakdown (1:1 Walbox Reports Delivery card) */}
        <section className="card flex flex-col gap-3" style={{ padding: '16px 18px' }}>
          <WalboxSectionHeader
            icon={Layers}
            title="Signal quality"
            meta={`${trends.length} topics`}
            metaMuted
          />

          <div className="flex items-end justify-between gap-3">
            <p className="m-0 flex items-baseline gap-2">
              <span className="text-kpi font-medium tracking-tight tabular-nums text-fg">
                {verifiedCount}
              </span>
              <span className="text-small text-fg-2">
                of {trends.length} topics with distributed lift
              </span>
            </p>
            <WalboxBadge tone="neutral">No mixed denominators</WalboxBadge>
          </div>

          <div
            className="flex items-stretch"
            style={{ height: '10px', gap: '4px' }}
            role="img"
            aria-label="Signal quality distribution"
          >
            {[...trends]
              .sort((a, b) => {
                const rank = (s: TrendRecord['status']) =>
                  s === 'Verified Lift' || s === 'New Signal'
                    ? 0
                    : s === 'Insufficient Data'
                    ? 2
                    : 1;
                return rank(a.status) - rank(b.status);
              })
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={`${t.topic}: ${t.status}`}
                  onClick={() => setSelectedTopicId(t.id)}
                  className="flex-1 border-0 cursor-pointer"
                  style={{
                    backgroundColor: statusColor(t.status),
                    borderRadius: '3px',
                    padding: 0,
                  }}
                  aria-label={`Inspect ${t.topic}`}
                />
              ))}
          </div>

          <div className="flex flex-wrap gap-4 text-caption text-fg-2 tabular-nums">
            <span className="flex items-center" style={{ gap: '6px' }}>
              <span
                className="shrink-0"
                style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: 'var(--status-success)' }}
              />
              {verifiedCount} Verified lift
            </span>
            <span className="flex items-center" style={{ gap: '6px' }}>
              <span
                className="shrink-0"
                style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: 'var(--status-warning)' }}
              />
              {concentratedCount} Concentrated
            </span>
            <span className="flex items-center" style={{ gap: '6px' }}>
              <span
                className="shrink-0"
                style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: 'var(--status-danger)' }}
              />
              {insufficientCount} Insufficient data
            </span>
          </div>

          <div className="flex flex-col pt-1 mt-auto">
            <div className="flex justify-between text-caption text-fg-3 border-b border-line-subtle pb-1.5 font-medium">
              <span>Requires verification</span>
              <span>Flag</span>
            </div>
            {trends
              .filter((t) => t.status !== 'Verified Lift' && t.status !== 'New Signal')
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTopicId(t.id)}
                  className="divide-row w-full border-0 bg-transparent text-left cursor-pointer"
                  style={{ paddingBlock: '9px' }}
                >
                  <span className="text-small font-medium text-fg truncate flex-1">{t.topic}</span>
                  <WalboxStatusPill label={shortStatus(t.status)} dotColor={statusColor(t.status)} />
                </button>
              ))}
          </div>
        </section>
      </div>

      {/* Bottom: Clean Comparison Table (Sprout Social numeric precision + Walbox .card) */}
      <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
          style={{ borderBottom: '1px solid var(--border-default)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className="filter-pill cursor-pointer"
                aria-pressed={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          <span className="text-caption text-fg-3 tabular-nums">
            Click a row to inspect trend curve
          </span>
        </div>

        <div className="nx-table-wrap">
          <table className="nx-table nx-cat-table">
            <thead>
              <tr>
                <WalboxTh
                  label="Topic"
                  sortable
                  sortDir={trendsTable.sortKey === 'topic' ? trendsTable.sortDir : null}
                  onSort={() => trendsTable.toggleSort('topic')}
                  filterMode="text"
                  filterValue={trendsTable.filters.topic ?? ''}
                  onFilterChange={(v) => trendsTable.setFilter('topic', v)}
                />
                <WalboxTh
                  label="Source"
                  sortable
                  sortDir={trendsTable.sortKey === 'source' ? trendsTable.sortDir : null}
                  onSort={() => trendsTable.toggleSort('source')}
                  filterMode="select"
                  filterValue={trendsTable.filters.source ?? ''}
                  filterOptions={trendsTable.getOptions('source')}
                  onFilterChange={(v) => trendsTable.setFilter('source', v)}
                />
                <WalboxTh
                  label="Baseline (Dec 8–14)"
                  align="end"
                  sortable
                  sortDir={trendsTable.sortKey === 'base' ? trendsTable.sortDir : null}
                  onSort={() => trendsTable.toggleSort('base')}
                />
                <WalboxTh
                  label="Current (Dec 15–21)"
                  align="end"
                  sortable
                  sortDir={trendsTable.sortKey === 'curr' ? trendsTable.sortDir : null}
                  onSort={() => trendsTable.toggleSort('curr')}
                />
                <WalboxTh
                  label="Volume Δ"
                  align="end"
                  sortable
                  sortDir={trendsTable.sortKey === 'vol' ? trendsTable.sortDir : null}
                  onSort={() => trendsTable.toggleSort('vol')}
                />
                <WalboxTh
                  label="Share Δ"
                  align="end"
                  sortable
                  sortDir={trendsTable.sortKey === 'share' ? trendsTable.sortDir : null}
                  onSort={() => trendsTable.toggleSort('share')}
                />
                <WalboxTh
                  label="Threads"
                  align="end"
                  sortable
                  sortDir={trendsTable.sortKey === 'threads' ? trendsTable.sortDir : null}
                  onSort={() => trendsTable.toggleSort('threads')}
                />
                <WalboxTh
                  label="Status"
                  sortable
                  sortDir={trendsTable.sortKey === 'status' ? trendsTable.sortDir : null}
                  onSort={() => trendsTable.toggleSort('status')}
                  filterMode="select"
                  filterValue={trendsTable.filters.status ?? ''}
                  filterOptions={trendsTable.getOptions('status')}
                  onFilterChange={(v) => trendsTable.setFilter('status', v)}
                />
              </tr>
            </thead>
            <tbody>
              {trendsPage.pageItems.map((t) => {
                const c = computeRow(t);
                const isSelected = selected?.id === t.id;
                return (
                  <tr
                    key={t.id}
                    onClick={() => (onOpenTrend ? onOpenTrend(t.id) : setSelectedTopicId(t.id))}
                    style={{
                      cursor: 'pointer',
                      backgroundColor: isSelected ? 'var(--bg-subtle)' : undefined,
                    }}
                  >
                    <td>
                      <div className="text-small font-medium text-fg">{t.topic}</div>
                      <div className="text-caption text-fg-3">{t.category}</div>
                    </td>
                    <td className="text-caption text-fg-2 whitespace-nowrap">
                      {(() => {
                        const platforms = inferPlatformsFromText(t.source);
                        const primary = platforms[0];
                        const extraCount = platforms.length - 1;
                        const allNames = platforms.map((p) => PLATFORM_DISPLAY[p].label).join(', ');
                        return (
                          <span className="inline-flex items-center gap-2" title={allNames}>
                            <span
                              className="inline-grid place-items-center shrink-0"
                              style={{ width: '18px', height: '18px' }}
                            >
                              <PlatformLogo platform={primary} size="xs" />
                            </span>
                            <span>{PLATFORM_DISPLAY[primary].label}</span>
                            {extraCount > 0 && (
                              <span
                                className="inline-flex items-center justify-center rounded-full text-fg-3 tabular-nums"
                                style={{
                                  fontSize: '11px',
                                  lineHeight: '16px',
                                  fontWeight: 500,
                                  padding: '0 6px',
                                  background: 'var(--bg-subtle)',
                                  border: '1px solid var(--border-subtle)',
                                }}
                              >
                                +{extraCount}
                              </span>
                            )}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="tabular-nums" style={{ textAlign: 'end' }}>
                      <div className="text-small font-medium text-fg">
                        {c.shareA !== null ? `${c.shareA.toFixed(1)}%` : '—'}
                      </div>
                      <div className="text-caption text-fg-3">
                        {t.uniqueA}/{t.denomA}
                      </div>
                    </td>
                    <td className="tabular-nums" style={{ textAlign: 'end' }}>
                      {c.shareB !== null ? (
                        <>
                          <div className="text-small font-medium text-fg">{c.shareB.toFixed(1)}%</div>
                          <div className="text-caption text-fg-3">
                            {c.effNumB}/{c.effDenomB}
                          </div>
                        </>
                      ) : (
                        <span className="text-caption text-fg-danger font-medium">Insufficient Data</span>
                      )}
                    </td>
                    <td className="tabular-nums text-small" style={{ textAlign: 'end' }}>
                      {c.effDenomB === 0 ? (
                        <span className="text-fg-3">—</span>
                      ) : t.uniqueA === 0 ? (
                        <span className="font-medium text-fg">+{c.effNumB} new</span>
                      ) : (
                        <span className="font-medium text-fg">
                          {c.volPct !== null && c.volPct >= 0 ? `+${c.volPct}%` : `${c.volPct}%`}
                        </span>
                      )}
                    </td>
                    <td className="tabular-nums text-small font-medium" style={{ textAlign: 'end' }}>
                      {c.shareDiff !== null ? (
                        <span
                          className={
                            c.shareDiff > 0
                              ? 'text-fg-success'
                              : c.shareDiff < 0
                              ? 'text-fg-danger'
                              : 'text-fg-2'
                          }
                        >
                          {c.shareDiff >= 0 ? `+${c.shareDiff.toFixed(1)} pp` : `${c.shareDiff.toFixed(1)} pp`}
                        </span>
                      ) : (
                        <span className="text-fg-3">—</span>
                      )}
                    </td>
                    <td className="tabular-nums" style={{ textAlign: 'end' }}>
                      {t.threadCount === null ? (
                        <span className="text-caption text-fg-3">No thread IDs</span>
                      ) : (
                        <>
                          <div className="text-small text-fg">{t.threadCount}</div>
                          <div className="text-caption text-fg-3">Top {t.topThreadCount}/{t.uniqueB}</div>
                        </>
                      )}
                    </td>
                    <td>
                      <WalboxStatusPill label={shortStatus(t.status)} dotColor={statusColor(t.status)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <WalboxPagination
          page={trendsPage.page}
          totalPages={trendsPage.totalPages}
          totalItems={trendsPage.totalItems}
          pageSize={trendsPage.pageSize}
          onPageChange={trendsPage.setPage}
          onPageSizeChange={trendsPage.setPageSize}
          pageSizeOptions={[4, 6, 10, 20]}
          itemLabel="topics"
        />
      </section>
        </>
      )}
    </div>
  );
};
