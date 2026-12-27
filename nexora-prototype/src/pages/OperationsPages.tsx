import React, { useEffect, useMemo, useState } from 'react';
import {
  siClaude,
  siGithubcopilot,
  siGooglegemini,
  siPerplexity,
} from 'simple-icons';
import {
  AlertTriangle,
  Box,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Cpu,
  Database,
  Download,
  FileSpreadsheet,
  GitBranch,
  Globe,
  Kanban,
  KeyRound,
  Lamp,
  Layers,
  List,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  usePagination,
  useTableSortFilter,
  WalboxBadge,
  WalboxFilterButton,
  WalboxFilterPill,
  WalboxKpiGrid,
  WalboxPagination,
  WalboxSectionHeader,
  WalboxSelect,
  WalboxStatusPill,
  WalboxTabBar,
  WalboxTh,
  WalboxViewToggle,
} from '../components/WalboxPrimitives';
import {
  inferPlatformFromText,
  PlatformLogo,
  PlatformPicker,
  ProductThumb,
} from '../components/BrandAssets';
import type {
  BrandRecord,
  CatalogItem,
  CommerceSkuMonitor,
  CompetitorRecord,
  CsvImportRecord,
  DataSource,
  DecisionPrefill,
  DecisionRecord,
  EvaluationOutcome,
  MappingStatus,
  NavFocus,
  PlatformId,
  RouteId,
  SocialReference,
  StoreComparisonRow,
  StoreRecord,
} from '../data/types';

function cleanSeparators(value: string): string {
  return value.replace(/\s*·\s*/g, ', ');
}

/* ================= DECISIONS & ACTIONS ================= */
interface DecisionsPageProps {
  decisions: DecisionRecord[];
  focus?: NavFocus | null;
  onOpenNewDecision: () => void;
  onEvaluateDecision: (id: string, outcome: EvaluationOutcome) => void;
  onEditDecision: (id: string, patch: { owner: string; reviewDate: string; action: string }) => void;
}

type DecisionFilterTab = 'all' | 'active' | 'review' | 'evaluated';

function decisionDotColor(dec: DecisionRecord): string {
  if (dec.outcome === 'Stop') return 'var(--text-tertiary)';
  if (dec.outcome) return 'var(--status-success)';
  if (dec.scopeChanged || dec.status === 'Awaiting Review') return 'var(--status-warning)';
  return 'var(--status-success)';
}

function decisionStatusLabel(dec: DecisionRecord): string {
  if (dec.outcome) return `Evaluated: ${dec.outcome}`;
  if (dec.scopeChanged) return 'Scope warning';
  return dec.status;
}

export const DecisionsPage: React.FC<DecisionsPageProps> = ({
  decisions,
  focus,
  onOpenNewDecision,
  onEvaluateDecision,
  onEditDecision,
}) => {
  const [tab, setTab] = useState<DecisionFilterTab>('all');
  const [displayMode, setDisplayMode] = useState<'board' | 'table'>('board');
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [dragDecId, setDragDecId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<'Active Test' | 'Awaiting Review' | 'Evaluated' | null>(null);
  const [drawerId, setDrawerId] = useState<string | null>(null);

  useEffect(() => {
    if (focus?.decisionId) {
      setTab('all');
      setDrawerId(focus.decisionId);
    }
  }, [focus]);
  const [editing, setEditing] = useState(false);
  const [editOwner, setEditOwner] = useState('');
  const [editReviewDate, setEditReviewDate] = useState('');
  const [editAction, setEditAction] = useState('');

  useEffect(() => {
    if (!drawerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerId]);

  const counts = useMemo(() => {
    const active = decisions.filter((d) => !d.outcome && d.status === 'Active Test').length;
    const review = decisions.filter((d) => !d.outcome && (d.status === 'Awaiting Review' || d.scopeChanged)).length;
    const evaluated = decisions.filter((d) => Boolean(d.outcome) || d.status === 'Evaluated').length;
    return { all: decisions.length, active, review, evaluated };
  }, [decisions]);

  const ownerOptions = useMemo(() => {
    const owners = Array.from(new Set(decisions.map((d) => d.owner))).sort();
    return [
      { value: 'all', label: 'Anyone' },
      ...owners.map((o) => ({ value: o, label: o })),
    ];
  }, [decisions]);

  const activeFilterCount =
    (ownerFilter !== 'all' ? 1 : 0) +
    (outcomeFilter !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0);

  const filtered = useMemo(() => {
    return decisions.filter((d) => {
      if (tab === 'active' && !(!d.outcome && d.status === 'Active Test')) return false;
      if (tab === 'review' && !(!d.outcome && (d.status === 'Awaiting Review' || d.scopeChanged)))
        return false;
      if (tab === 'evaluated' && !(Boolean(d.outcome) || d.status === 'Evaluated')) return false;
      if (ownerFilter !== 'all' && d.owner !== ownerFilter) return false;
      if (outcomeFilter !== 'all') {
        if (outcomeFilter === 'Pending' && d.outcome) return false;
        if (outcomeFilter !== 'Pending' && d.outcome !== outcomeFilter) return false;
      }
      if (scopeFilter === 'changed' && !d.scopeChanged) return false;
      if (scopeFilter === 'consistent' && d.scopeChanged) return false;
      return true;
    });
  }, [decisions, tab, ownerFilter, outcomeFilter, scopeFilter]);

  const activeDec = useMemo(
    () => (drawerId ? decisions.find((d) => d.id === drawerId) ?? null : null),
    [decisions, drawerId]
  );

  const decisionsTable = useTableSortFilter(
    filtered,
    useMemo(
      () => ({
        title: {
          sortBy: (d: DecisionRecord) => d.title,
          filterBy: (d: DecisionRecord) => `${d.title} ${d.action}`,
          filterMode: 'text' as const,
        },
        owner: {
          sortBy: (d: DecisionRecord) => d.owner,
          filterBy: (d: DecisionRecord) => d.owner,
          filterMode: 'select' as const,
        },
        delta: {
          sortBy: (d: DecisionRecord) =>
            d.baselineDenom > 0 && d.currentDenom > 0
              ? d.currentNum / d.currentDenom - d.baselineNum / d.baselineDenom
              : 0,
        },
        review: { sortBy: (d: DecisionRecord) => d.reviewDate },
        status: {
          sortBy: (d: DecisionRecord) => d.outcome ?? d.status,
          filterBy: (d: DecisionRecord) => d.outcome ?? d.status,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const decisionsPage = usePagination(decisionsTable.rows, 7);
  const scopeWarningCount = useMemo(
    () => decisions.filter((d) => d.scopeChanged).length,
    [decisions]
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-display font-semibold m-0 text-fg">
            Decisions & Evaluations
          </h1>
          <p className="m-0 mt-1 text-small text-fg-2">
            Log commercial actions, set review dates, and measure results against baseline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <WalboxViewToggle<'board' | 'table'>
            ariaLabel="Decision views"
            value={displayMode}
            onChange={(next) => {
              setDisplayMode(next);
              setTab('all');
            }}
            items={[
              { id: 'board', label: 'Board', icon: Kanban },
              { id: 'table', label: 'List', icon: List },
            ]}
          />
          <WalboxFilterButton
            activeCount={activeFilterCount}
            open={filtersOpen}
            onClick={() => setFiltersOpen((v) => !v)}
          />
          <button type="button" className="primary" onClick={onOpenNewDecision}>
            <Plus size={15} />
            <span>New decision</span>
          </button>
        </div>
      </div>

      {/* Walbox Inline Filter Pills */}
      {filtersOpen && (
        <div className="flex flex-wrap items-center gap-2" style={{ marginTop: '-6px' }}>
          <WalboxFilterPill
            label="Owner"
            value={ownerFilter}
            defaultValue="all"
            options={ownerOptions}
            onChange={setOwnerFilter}
          />
          <WalboxFilterPill
            label="Outcome"
            value={outcomeFilter}
            defaultValue="all"
            options={[
              { value: 'all', label: 'Any' },
              { value: 'Pending', label: 'Pending', dotColor: 'var(--status-neutral)' },
              { value: 'Continue', label: 'Continue', dotColor: 'var(--status-success)' },
              { value: 'Modify', label: 'Modify', dotColor: 'var(--status-warning)' },
              { value: 'Stop', label: 'Stop', dotColor: 'var(--status-danger)' },
            ]}
            onChange={setOutcomeFilter}
          />
          <WalboxFilterPill
            label="Scope"
            value={scopeFilter}
            defaultValue="all"
            options={[
              { value: 'all', label: 'All' },
              { value: 'consistent', label: 'Consistent', dotColor: 'var(--status-success)' },
              { value: 'changed', label: 'Scope changed', dotColor: 'var(--status-warning)' },
            ]}
            onChange={setScopeFilter}
          />
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setOwnerFilter('all');
                setOutcomeFilter('all');
                setScopeFilter('all');
              }}
              className="border-0 bg-transparent px-2 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      )}

      {/* Show 4-Card KPI Row only in Table view (clean full-height Board like Walbox) */}
      {displayMode === 'table' && (
        <WalboxKpiGrid
          items={[
            {
              label: 'Active tests',
              value: counts.active,
              sublabel: 'in progress',
              icon: GitBranch,
            },
            {
              label: 'Needs review',
              value: counts.review,
              sublabel: 'awaiting outcome',
              icon: RefreshCw,
            },
            {
              label: 'Evaluated',
              value: counts.evaluated,
              sublabel: 'completed reviews',
              icon: CheckCircle2,
              valueClassName: 'text-fg-success',
            },
            {
              label: 'Scope warnings',
              value: scopeWarningCount,
              sublabel: scopeWarningCount > 0 ? 'coverage changed' : 'all consistent',
              icon: ShieldAlert,
              valueClassName: scopeWarningCount > 0 ? 'text-fg-danger' : 'text-fg',
            },
          ]}
        />
      )}

      {/* Decisions Board (1:1 Walbox Kanban) or Full-width Table */}
      {displayMode === 'board' ? (
        filtered.length === 0 && activeFilterCount > 0 ? (
          <section className="panel py-12 flex flex-col items-center justify-center gap-2 text-center">
            <div className="text-body font-medium text-fg">
              No decisions match these filters
            </div>
            <p className="m-0 text-small text-fg-2">
              Clear the active Owner, Outcome, or Scope filters to see all board items.
            </p>
            <button
              type="button"
              className="btn sm mt-2"
              onClick={() => {
                setOwnerFilter('all');
                setOutcomeFilter('all');
                setScopeFilter('all');
              }}
            >
              Reset filters
            </button>
          </section>
        ) : (
        <div className="nx-board nx-board-3">
          {(
            [
              { status: 'Active Test', label: 'Active test', dot: 'var(--project-blue)' },
              { status: 'Awaiting Review', label: 'Awaiting review', dot: 'var(--status-warning)' },
              { status: 'Evaluated', label: 'Evaluated', dot: 'var(--status-success)' },
            ] as const
          ).map((col) => {
            const colItems = filtered.filter((d) => d.status === col.status);
            return (
              <div
                key={col.status}
                className="nx-board-col"
                data-drag-over={dragOverCol === col.status ? 'true' : undefined}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.status) setDragOverCol(col.status);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.status) setDragOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || dragDecId;
                  if (id && col.status === 'Evaluated') {
                    onEvaluateDecision(id, 'Continue');
                  } else if (id) {
                    setDrawerId(id);
                  }
                  setDragDecId(null);
                  setDragOverCol(null);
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
                    aria-label={`New decision in ${col.label}`}
                    onClick={onOpenNewDecision}
                    className="border-0 bg-transparent p-1 text-fg-3 hover:text-fg cursor-pointer rounded-md"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                {colItems.length === 0 ? (
                  <div className="py-6 text-caption text-fg-3 text-center">
                    No decisions in {col.label.toLowerCase()}
                  </div>
                ) : (
                  colItems.map((dec) => {
                    const isReviewDue = dec.status === 'Awaiting Review';
                    const outcomeColor =
                      dec.outcome === 'Continue'
                        ? 'var(--status-success)'
                        : dec.outcome === 'Stop'
                        ? 'var(--status-danger)'
                        : 'var(--status-warning)';

                    return (
                      <div
                        key={dec.id}
                        draggable
                        data-dragging={dragDecId === dec.id ? 'true' : undefined}
                        onDragStart={(e) => {
                          setDragDecId(dec.id);
                          e.dataTransfer.setData('text/plain', dec.id);
                        }}
                        onDragEnd={() => {
                          setDragDecId(null);
                          setDragOverCol(null);
                        }}
                        onClick={() => setDrawerId(dec.id)}
                        className="nx-board-card"
                      >
                        {/* Row 1: Indicator dot + label | Outcome/Progress dot (1:1 Walbox) */}
                        <div className="flex items-center justify-between gap-2 text-caption">
                          <span className="inline-flex items-center gap-1.5 text-fg-2 min-w-0">
                            <span
                              className="shrink-0"
                              style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '2px',
                                backgroundColor: col.dot,
                              }}
                            />
                            <span className="truncate">{dec.indicator}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-fg-2 shrink-0 tnum">
                            <span
                              className="rounded-full shrink-0"
                              style={{
                                width: '6px',
                                height: '6px',
                                backgroundColor: dec.outcome ? outcomeColor : col.dot,
                              }}
                            />
                            <span>{dec.outcome ?? `${dec.progressPct}%`}</span>
                          </span>
                        </div>

                        {/* Row 2: Crisp Decision Title */}
                        <div
                          className="text-small font-medium text-fg"
                          style={{ lineHeight: '20px' }}
                        >
                          {dec.title}
                        </div>

                        {/* Row 3 (optional): Walbox-style warm callout pill */}
                        {dec.scopeChanged && (
                          <span className="nx-board-callout">
                            <Sparkles size={11} />
                            <span>Scope changed since baseline</span>
                          </span>
                        )}

                        {/* Row 4: Owner avatar + source/eval counts | Review date pill (1:1 Walbox) */}
                        <div className="flex items-center justify-between gap-2 pt-0.5 text-caption text-fg-3 tnum">
                          <div className="inline-flex items-center gap-2.5">
                            <span
                              title={dec.owner}
                              className="grid shrink-0 place-items-center rounded-full bg-muted text-fg font-semibold"
                              style={{ width: '22px', height: '22px', fontSize: '10px' }}
                            >
                              {dec.ownerInitials}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 size={12} />
                              <span>{dec.sources.length}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare size={12} />
                              <span>{dec.evaluations?.length ?? 0}</span>
                            </span>
                          </div>
                          {isReviewDue ? (
                            <span className="nx-board-date-alert">
                              <Calendar size={11} />
                              <span>{dec.reviewDate}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-fg-2">
                              <Calendar size={12} />
                              <span>{dec.reviewDate}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                <button
                  type="button"
                  onClick={onOpenNewDecision}
                  className="inline-flex items-center gap-1.5 border-0 bg-transparent px-1.5 py-1 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer self-start"
                >
                  <Plus size={13} />
                  <span>New decision</span>
                </button>
              </div>
            );
          })}
        </div>
        )
      ) : (
        <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 px-5 text-center flex-1">
            <span className="nx-section-icon">
              <GitBranch size={16} />
            </span>
            <div className="text-body font-medium text-fg">No decisions in this view</div>
            <p className="m-0 text-small text-fg-2">
              Switch filter tabs or create a new decision to track an experiment.
            </p>
          </div>
        ) : (
          <div className="nx-table-wrap">
            <table className="nx-table nx-cat-table">
              <thead>
                <tr>
                  <WalboxTh
                    label="Decision"
                    sortable
                    sortDir={decisionsTable.sortKey === 'title' ? decisionsTable.sortDir : null}
                    onSort={() => decisionsTable.toggleSort('title')}
                    filterMode="text"
                    filterValue={decisionsTable.filters.title ?? ''}
                    onFilterChange={(v) => decisionsTable.setFilter('title', v)}
                  />
                  <WalboxTh
                    label="Owner"
                    sortable
                    sortDir={decisionsTable.sortKey === 'owner' ? decisionsTable.sortDir : null}
                    onSort={() => decisionsTable.toggleSort('owner')}
                    filterMode="select"
                    filterValue={decisionsTable.filters.owner ?? ''}
                    filterOptions={decisionsTable.getOptions('owner')}
                    onFilterChange={(v) => decisionsTable.setFilter('owner', v)}
                  />
                  <WalboxTh
                    label="Baseline to current"
                    sortable
                    sortDir={decisionsTable.sortKey === 'delta' ? decisionsTable.sortDir : null}
                    onSort={() => decisionsTable.toggleSort('delta')}
                  />
                  <WalboxTh
                    label="Review date"
                    sortable
                    sortDir={decisionsTable.sortKey === 'review' ? decisionsTable.sortDir : null}
                    onSort={() => decisionsTable.toggleSort('review')}
                  />
                  <WalboxTh
                    label="Status"
                    sortable
                    sortDir={decisionsTable.sortKey === 'status' ? decisionsTable.sortDir : null}
                    onSort={() => decisionsTable.toggleSort('status')}
                    filterMode="select"
                    filterValue={decisionsTable.filters.status ?? ''}
                    filterOptions={decisionsTable.getOptions('status')}
                    onFilterChange={(v) => decisionsTable.setFilter('status', v)}
                  />
                  <th aria-label="Open details" style={{ width: '40px' }} />
                </tr>
              </thead>
              <tbody>
                {decisionsPage.pageItems.map((dec) => {
                  const baseVal = dec.baselineDenom > 0 ? (dec.baselineNum / dec.baselineDenom) * 100 : null;
                  const currVal = dec.currentDenom > 0 ? (dec.currentNum / dec.currentDenom) * 100 : null;
                  const isOpen = drawerId === dec.id;

                  return (
                    <tr
                      key={dec.id}
                      className="nx-cat-row"
                      data-selected={isOpen ? 'true' : undefined}
                      onClick={() => setDrawerId(dec.id)}
                    >
                      <td style={{ maxWidth: '340px' }}>
                        <div className="text-small font-medium text-fg truncate">
                          {dec.title}
                        </div>
                        <div className="text-caption text-fg-3 mt-0.5 truncate">
                          {cleanSeparators(dec.action)}
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span className="nx-member-avatar bg-muted">{dec.ownerInitials}</span>
                          <span className="text-small text-fg-2">{dec.owner}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap tnum">
                        <div className="text-small font-medium text-fg">
                          {baseVal !== null ? `${baseVal.toFixed(1)}%` : 'None'}
                          <span className="text-fg-3"> → </span>
                          <span className={dec.scopeChanged ? 'text-fg-2' : 'text-fg'}>
                            {currVal !== null ? `${currVal.toFixed(1)}%` : 'Pending'}
                          </span>
                        </div>
                        <div className="text-caption text-fg-3 mt-0.5">
                          {dec.scopeChanged ? 'Claim withheld (scope change)' : dec.indicator}
                        </div>
                      </td>
                      <td className="whitespace-nowrap tnum">
                        <div className="text-small text-fg-2">{dec.reviewDate}</div>
                        <div className="mt-1" style={{ width: '72px' }}>
                          <div className="nx-eval-track" style={{ height: '4px' }}>
                            <div
                              className="nx-eval-current"
                              style={{
                                width: `${dec.progressPct}%`,
                                backgroundColor: dec.scopeChanged
                                  ? 'var(--status-warning)'
                                  : 'var(--text-primary)',
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        <WalboxStatusPill
                          label={decisionStatusLabel(dec)}
                          dotColor={decisionDotColor(dec)}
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
        )}

        <WalboxPagination
          page={decisionsPage.page}
          totalPages={decisionsPage.totalPages}
          totalItems={decisionsPage.totalItems}
          pageSize={decisionsPage.pageSize}
          onPageChange={decisionsPage.setPage}
          onPageSizeChange={decisionsPage.setPageSize}
          itemLabel="decisions"
        />
      </section>
      )}

      {/* Slide-over Decision Evaluation Drawer */}
      {activeDec && (() => {
        const baseVal = activeDec.baselineDenom > 0 ? (activeDec.baselineNum / activeDec.baselineDenom) * 100 : null;
        const currVal = activeDec.currentDenom > 0 ? (activeDec.currentNum / activeDec.currentDenom) * 100 : null;
        const maxBar = Math.max(baseVal ?? 0, currVal ?? 0, 25);

        return (
          <div
            className="nx-drawer-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${activeDec.title} evaluation details`}
            onClick={() => setDrawerId(null)}
          >
            <aside className="nx-drawer" onClick={(e) => e.stopPropagation()}>
              {/* Drawer Header */}
              <div
                className="flex items-center justify-between gap-3 px-6 py-4"
                style={{ borderBottom: '1px solid var(--border-default)' }}
              >
                <WalboxStatusPill
                  label={decisionStatusLabel(activeDec)}
                  dotColor={decisionDotColor(activeDec)}
                />
                <button
                  type="button"
                  className="btn nx-icon-btn"
                  aria-label="Close decision details"
                  onClick={() => setDrawerId(null)}
                >
                  <X size={15} />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
                <div>
                  <h2 className="text-heading font-semibold text-fg m-0">
                    {activeDec.title}
                  </h2>
                  <p className="text-small text-fg-2 m-0 mt-1">
                    {cleanSeparators(activeDec.action)}
                  </p>
                </div>

                {activeDec.scopeChanged && activeDec.scopeWarning && (
                  <div
                    className="rounded-xl p-3 flex items-start gap-2.5 text-caption"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-default)',
                    }}
                  >
                    <AlertTriangle
                      size={15}
                      className="mt-0.5 shrink-0"
                      style={{ color: 'var(--status-warning)' }}
                    />
                    <div className="text-fg-2">
                      <span className="font-medium text-fg">Scope change detected. </span>
                      {activeDec.scopeWarning}
                    </div>
                  </div>
                )}

                {/* Visual Baseline vs Current comparison */}
                <div
                  className="flex flex-col gap-3 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <div className="text-caption font-medium text-fg">{activeDec.indicator}</div>

                  <div className="flex flex-col gap-2.5 tnum">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2 text-caption">
                        <span className="text-fg-3">Baseline ({activeDec.baselineLabel})</span>
                        <span className="font-medium text-fg-2">
                          {baseVal !== null ? `${baseVal.toFixed(1)}%` : 'None'} ({activeDec.baselineNum}/{activeDec.baselineDenom})
                        </span>
                      </div>
                      <div className="nx-eval-track">
                        <div
                          className="nx-eval-baseline"
                          style={{ width: `${Math.min(100, ((baseVal ?? 0) / maxBar) * 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2 text-caption">
                        <span className="text-fg-3">Current (since {activeDec.effectiveDate})</span>
                        <span className="font-medium text-fg">
                          {currVal !== null ? `${currVal.toFixed(1)}%` : 'Pending'} ({activeDec.currentNum}/{activeDec.currentDenom})
                        </span>
                      </div>
                      <div className="nx-eval-track">
                        <div
                          className="nx-eval-current"
                          style={{
                            width: `${Math.min(100, ((currVal ?? 0) / maxBar) * 100)}%`,
                            backgroundColor: activeDec.scopeChanged
                              ? 'var(--status-warning)'
                              : 'var(--status-success)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Structured properties + inline Edit */}
                <div
                  className="flex flex-col gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-caption font-medium text-fg">Details</span>
                    {!editing ? (
                      <button
                        type="button"
                        className="border-0 bg-transparent p-0 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer"
                        onClick={() => {
                          setEditOwner(activeDec.owner);
                          setEditReviewDate(activeDec.reviewDate);
                          setEditAction(activeDec.action);
                          setEditing(true);
                        }}
                      >
                        Edit
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="border-0 bg-transparent p-0 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer"
                        onClick={() => setEditing(false)}
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {editing ? (
                    <form
                      className="flex flex-col gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        onEditDecision(activeDec.id, {
                          owner: editOwner.trim() || activeDec.owner,
                          reviewDate: editReviewDate.trim() || activeDec.reviewDate,
                          action: editAction.trim() || activeDec.action,
                        });
                        setEditing(false);
                      }}
                    >
                      <label className="flex flex-col gap-1">
                        <span className="text-caption text-fg-3">Owner</span>
                        <input
                          type="text"
                          value={editOwner}
                          onChange={(e) => setEditOwner(e.target.value)}
                          className="rounded-xl border border-line-control bg-surface px-3 py-1.5 text-small text-fg outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-caption text-fg-3">Review date</span>
                        <input
                          type="text"
                          value={editReviewDate}
                          onChange={(e) => setEditReviewDate(e.target.value)}
                          className="rounded-xl border border-line-control bg-surface px-3 py-1.5 text-small text-fg outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-caption text-fg-3">Action description</span>
                        <input
                          type="text"
                          value={editAction}
                          onChange={(e) => setEditAction(e.target.value)}
                          className="rounded-xl border border-line-control bg-surface px-3 py-1.5 text-small text-fg outline-none"
                        />
                      </label>
                      <div className="flex justify-end">
                        <button type="submit" className="primary nx-btn-sm">
                          Save changes
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-col">
                      <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                        <span className="nx-prop-label">Owner</span>
                        <span className="text-fg">{activeDec.owner}</span>
                      </div>
                      <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                        <span className="nx-prop-label">Planned</span>
                        <span className="tnum text-fg-2">{activeDec.plannedDate}</span>
                      </div>
                      <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                        <span className="nx-prop-label">Effective</span>
                        <span className="tnum text-fg">{activeDec.effectiveDate}</span>
                      </div>
                      <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                        <span className="nx-prop-label">Review</span>
                        <span className="tnum text-fg">{activeDec.reviewDate}</span>
                      </div>
                      <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                        <span className="nx-prop-label">Sources</span>
                        <span className="text-fg-2">{activeDec.sources.join(', ')}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Evaluation History Log */}
                <div
                  className="flex flex-col gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <span className="text-caption font-medium text-fg">Evaluation history</span>
                  {(activeDec.evaluations ?? []).length === 0 ? (
                    <p className="m-0 text-caption text-fg-3">
                      No outcomes recorded yet. Use the controls below to log Continue, Modify, or Stop.
                    </p>
                  ) : (
                    <div className="flex flex-col">
                      {(activeDec.evaluations ?? []).map((ev, idx) => (
                        <div
                          key={ev.id}
                          className="py-2 flex flex-col gap-0.5 text-caption"
                          style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-fg">{ev.outcome}</span>
                            <span className="text-fg-3 tnum">{ev.date}</span>
                          </div>
                          <span className="text-fg-2">{ev.note}</span>
                          <span className="text-fg-3">By {ev.reviewer}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Evaluation Footer */}
              <div
                className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <span className="text-caption text-fg-3">Record outcome</span>
                <div className="flex items-center gap-2">
                  {(['Continue', 'Modify', 'Stop'] as EvaluationOutcome[]).map((outcome) => (
                    <button
                      key={outcome}
                      type="button"
                      className={activeDec.outcome === outcome ? 'primary nx-btn-sm' : 'btn nx-btn-sm'}
                      onClick={() => onEvaluateDecision(activeDec.id, outcome)}
                    >
                      {outcome}
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        );
      })()}
    </div>
  );
};

/* ================= DATA SOURCES ================= */
interface SourcesPageProps {
  sources: DataSource[];
  socialRefs: SocialReference[];
  csvImports: CsvImportRecord[];
  onRefreshSource: (id: string) => void;
  onAddSource: (src: DataSource) => void;
  onDeleteSource: (id: string) => void;
  onAddSocialRef: (ref: SocialReference) => void;
  onDeleteSocialRef: (id: string) => void;
  onUploadCsv: (record: CsvImportRecord) => void;
  onConfirmCsv: (id: string) => void;
}

type SourceSectionTab = 'connections' | 'social-refs' | 'csv-imports' | 'mcp';

interface McpClientEntry {
  id: 'claude' | 'gemini' | 'perplexity' | 'copilot';
  name: string;
  description: string;
  scope: string;
  connected: boolean;
  lastCall: string;
}

const INITIAL_MCP_CLIENTS: McpClientEntry[] = [
  {
    id: 'claude',
    name: 'Claude',
    description: 'Claude Desktop & Claude.ai via remote MCP connector',
    scope: 'Trends, SKUs, opportunities (read-only)',
    connected: true,
    lastCall: '12m ago',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    description: 'Gemini workspace extensions and internal analysts',
    scope: 'Trends, SKUs, opportunities (read-only)',
    connected: true,
    lastCall: '1h ago',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    description: 'Cross-reference verified Nexora evidence with market research',
    scope: 'Market trends & competitor benchmarks',
    connected: false,
    lastCall: 'Not connected',
  },
  {
    id: 'copilot',
    name: 'Microsoft Copilot',
    description: 'Bring SKU rating drivers and weekly briefs into Teams & Excel',
    scope: 'Executive reports & SKU metrics',
    connected: false,
    lastCall: 'Not connected',
  },
];

const MCP_EXPOSED_TOOLS = [
  { name: 'get_sku_rating_drivers', desc: 'Star impact & return drivers per SKU' },
  { name: 'search_market_trends', desc: 'Verified lifts with denominator checks' },
  { name: 'list_opportunities', desc: 'Ready-to-test & monitored demand gaps' },
  { name: 'get_store_comparison', desc: 'Channel sales, ratings, & return rates' },
];

function renderMcpBrandIcon(id: McpClientEntry['id']) {
  const map = {
    claude: { path: siClaude.path, fill: `#${siClaude.hex}` },
    gemini: { path: siGooglegemini.path, fill: `#${siGooglegemini.hex}` },
    perplexity: { path: siPerplexity.path, fill: `#${siPerplexity.hex}` },
    copilot: { path: siGithubcopilot.path, fill: 'var(--text-primary)' },
  }[id];
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path d={map.path} fill={map.fill} />
    </svg>
  );
}

const PLATFORM_META: Record<
  PlatformId,
  { label: string; short: string; channelType: 'Marketplace' | 'Social Media'; placeholder: string }
> = {
  shopee: { label: 'Shopee', short: 'SP', channelType: 'Marketplace', placeholder: 'shop_id: 48291044' },
  tiktok_shop: { label: 'TikTok Shop', short: 'TS', channelType: 'Marketplace', placeholder: 'shop_cipher: TTP_ID_88421' },
  tokopedia: { label: 'Tokopedia', short: 'TP', channelType: 'Marketplace', placeholder: 'shop_cipher: TKP_ID_31904' },
  tiktok: { label: 'TikTok', short: 'TT', channelType: 'Social Media', placeholder: 'open_id: @brand.official' },
  instagram: { label: 'Instagram', short: 'IG', channelType: 'Social Media', placeholder: 'ig_business_id: 17841405829' },
  youtube: { label: 'YouTube', short: 'YT', channelType: 'Social Media', placeholder: 'channel_id: UC8x9BrandLab' },
  x: { label: 'X (Twitter)', short: 'X', channelType: 'Social Media', placeholder: 'account_id: 190482104' },
};

function permissionDotColor(state: string): string {
  if (state === 'Verified') return 'var(--status-success)';
  if (state === 'Expired' || state === 'Revoked') return 'var(--status-danger)';
  return 'var(--text-tertiary)';
}

function activeStreamsSummary(src: DataSource): string {
  const streams: string[] = [];
  if (src.accessMatrix.reviews === 'Verified') streams.push('Reviews');
  if (src.accessMatrix.transactions === 'Verified') streams.push('Transactions');
  if (src.accessMatrix.comments === 'Verified') streams.push('Comments');
  return streams.join(', ');
}

export const SourcesPage: React.FC<SourcesPageProps> = ({
  sources,
  socialRefs,
  csvImports,
  onRefreshSource,
  onAddSource,
  onDeleteSource,
  onAddSocialRef,
  onDeleteSocialRef,
  onUploadCsv,
  onConfirmCsv,
}) => {
  const [section, setSection] = useState<SourceSectionTab>('connections');
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);

  // Connect source modal form state
  const [newPlatform, setNewPlatform] = useState<PlatformId>('tiktok');
  const [newName, setNewName] = useState('');
  const [newAccountRef, setNewAccountRef] = useState('');

  // Inline social reference form state
  const [refPlatform, setRefPlatform] = useState<'tiktok' | 'instagram' | 'youtube' | 'x'>('tiktok');
  const [refKind, setRefKind] = useState<SocialReference['kind']>('Account');
  const [refValue, setRefValue] = useState('');

  // CSV upload modal form state
  const [csvKind, setCsvKind] = useState<'Sales CSV' | 'Social CSV'>('Sales CSV');
  const [csvTarget, setCsvTarget] = useState('Shopee Official Store');
  const [csvFileName, setCsvFileName] = useState('orders_export_dec_w4.csv');

  // AI & MCP state
  const [mcpClients, setMcpClients] = useState<McpClientEntry[]>(INITIAL_MCP_CLIENTS);
  const [mcpToken, setMcpToken] = useState('nx_mcp_live_9f4b2c8e1d7a60428f3a');
  const [revealToken, setRevealToken] = useState(false);
  const [mcpCopied, setMcpCopied] = useState<'url' | 'token' | 'json' | null>(null);

  useEffect(() => {
    if (!drawerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerId]);

  const activeSource = useMemo(
    () => (drawerId ? sources.find((s) => s.id === drawerId) ?? null : null),
    [sources, drawerId]
  );

  const sourcesTable = useTableSortFilter(
    sources,
    useMemo(
      () => ({
        name: {
          sortBy: (s: DataSource) => s.name,
          filterBy: (s: DataSource) => `${s.name} ${s.accountRef}`,
          filterMode: 'text' as const,
        },
        streams: { sortBy: (s: DataSource) => activeStreamsSummary(s) },
        quota: { sortBy: (s: DataSource) => s.usageUsed / Math.max(1, s.usageLimit) },
        activity: { sortBy: (s: DataSource) => s.lastSync },
        permission: {
          sortBy: (s: DataSource) => s.commercialPermission,
          filterBy: (s: DataSource) => s.commercialPermission,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const socialRefsTable = useTableSortFilter(
    socialRefs,
    useMemo(
      () => ({
        value: {
          sortBy: (r: SocialReference) => r.value,
          filterBy: (r: SocialReference) => r.value,
          filterMode: 'text' as const,
        },
        platform: {
          sortBy: (r: SocialReference) => PLATFORM_META[r.platform].label,
          filterBy: (r: SocialReference) => PLATFORM_META[r.platform].label,
          filterMode: 'select' as const,
        },
        kind: {
          sortBy: (r: SocialReference) => r.kind,
          filterBy: (r: SocialReference) => r.kind,
          filterMode: 'select' as const,
        },
        added: { sortBy: (r: SocialReference) => r.addedAt },
      }),
      []
    )
  );

  const csvImportsTable = useTableSortFilter(
    csvImports,
    useMemo(
      () => ({
        file: {
          sortBy: (c: CsvImportRecord) => c.fileName,
          filterBy: (c: CsvImportRecord) => `${c.fileName} ${c.kind}`,
          filterMode: 'text' as const,
        },
        target: {
          sortBy: (c: CsvImportRecord) => c.storeOrPlatform,
          filterBy: (c: CsvImportRecord) => c.storeOrPlatform,
          filterMode: 'select' as const,
        },
        rows: { sortBy: (c: CsvImportRecord) => c.rowsTotal },
        status: {
          sortBy: (c: CsvImportRecord) => c.status,
          filterBy: (c: CsvImportRecord) => c.status,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const sourcesPage = usePagination(sourcesTable.rows, 7);
  const socialRefsPage = usePagination(socialRefsTable.rows, 7);
  const csvImportsPage = usePagination(csvImportsTable.rows, 7);

  const integrationsSummary = useMemo(() => {
    const active = sources.filter((s) => s.commercialPermission === 'Verified').length;
    const expired = sources.filter(
      (s) => s.commercialPermission === 'Expired' || s.commercialPermission === 'Revoked'
    ).length;
    const used = sources.reduce((sum, s) => sum + s.usageUsed, 0);
    const limit = sources.reduce((sum, s) => sum + s.usageLimit, 0);
    const pct = limit > 0 ? Math.round((used / limit) * 100) : 0;
    return { active, total: sources.length, expired, used, pct };
  }, [sources]);

  const handleDownloadFailedRows = (src: DataSource) => {
    const csv = [
      ['Source', 'Platform', 'Failed Rows', 'Last Sync', 'Note'],
      [src.name, PLATFORM_META[src.platform].label, String(src.failedRows), src.lastSync, src.statusNote],
    ]
      .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${src.profileId}-failed-rows.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateSource = (e: React.FormEvent) => {
    e.preventDefault();
    const meta = PLATFORM_META[newPlatform];
    const trimmedName = newName.trim() || `${meta.label} Connection`;
    const isMarketplace = meta.channelType === 'Marketplace';
    onAddSource({
      id: `src-${Date.now()}`,
      profileId: `${newPlatform}-${Date.now().toString().slice(-4)}`,
      platform: newPlatform,
      name: trimmedName,
      accountRef: newAccountRef.trim() || meta.placeholder,
      channelType: meta.channelType,
      owner: 'Elena Vance',
      importMethod: newPlatform === 'tiktok' ? 'Webhook Stream' : 'Scheduled API',
      columns: isMarketplace
        ? ['listing_id', 'sku_code', 'order_id', 'units', 'review_text']
        : ['post_id', 'comment_id', 'thread_id', 'published_at', 'text'],
      commercialPermission: 'Verified',
      accessMatrix: isMarketplace
        ? { reviews: 'Verified', transactions: 'Verified', comments: 'Restricted' }
        : { reviews: 'Restricted', transactions: 'Restricted', comments: 'Verified' },
      retentionDays: isMarketplace ? 365 : 180,
      historyRange: 'Dec 2026 – Present',
      usageUsed: 0,
      usageLimit: 25000,
      lastSync: 'Just now',
      failedRows: 0,
      statusNote: `${meta.label} connector verified and scheduled for incremental sync.`,
    });
    setNewName('');
    setNewAccountRef('');
    setConnectOpen(false);
    setSection('connections');
  };

  const handleCreateSocialRef = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = refValue.trim();
    if (!trimmed) return;
    onAddSocialRef({
      id: `sref-${Date.now()}`,
      platform: refPlatform,
      kind: refKind,
      value: trimmed,
      addedBy: 'Elena Vance',
      addedAt: 'Today',
      active: true,
    });
    setRefValue('');
  };

  const handleCreateCsvImport = (e: React.FormEvent) => {
    e.preventDefault();
    onUploadCsv({
      id: `imp-${Date.now().toString().slice(-3)}`,
      kind: csvKind,
      storeOrPlatform: csvTarget.trim() || 'Shopee Official Store',
      fileName: csvFileName.trim() || 'dataset_upload.csv',
      uploadedAt: 'Just now',
      rowsTotal: 840,
      failedRows: 0,
      status: 'Awaiting validation',
    });
    setCsvOpen(false);
    setSection('csv-imports');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-display font-semibold m-0 text-fg">
            Integrations
          </h1>
          <p className="m-0 mt-1 text-small text-fg-2">
            Connect marketplace and social accounts or import CSV datasets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn" onClick={() => setCsvOpen(true)}>
            <Upload size={15} />
            <span>Upload CSV</span>
          </button>
          <button type="button" className="primary" onClick={() => setConnectOpen(true)}>
            <Plus size={15} />
            <span>Connect source</span>
          </button>
        </div>
      </div>

      {/* Section tabs: Connections / Social references / CSV imports */}
      <div
        className="flex flex-wrap items-center justify-between gap-3"
        style={{ borderBottom: '1px solid var(--border-default)' }}
      >
        <div style={{ marginBottom: '-1px' }}>
          <WalboxTabBar<SourceSectionTab>
            ariaLabel="Data source sections"
            value={section}
            onChange={setSection}
            items={[
              { id: 'connections', label: 'Connections', count: sources.length },
              { id: 'csv-imports', label: 'CSV imports', count: csvImports.length },
              {
                id: 'mcp',
                label: 'AI & MCP',
                count: mcpClients.filter((c) => c.connected).length,
              },
            ]}
          />
        </div>
      </div>

      {/* 1:1 Walbox 4-Card Integrations KPI Row */}
      <WalboxKpiGrid
        items={[
          {
            label: 'Connected accounts',
            value: integrationsSummary.active,
            sublabel: `of ${integrationsSummary.total} active`,
            icon: Globe,
          },
          {
            label: 'Needs reconnect',
            value: integrationsSummary.expired,
            sublabel: integrationsSummary.expired > 0 ? 'action required' : 'all healthy',
            icon: AlertTriangle,
            valueClassName:
              integrationsSummary.expired > 0 ? 'text-fg-danger' : 'text-fg-success',
          },
          {
            label: 'Records synced',
            value: integrationsSummary.used.toLocaleString(),
            sublabel: 'last 30 days',
            icon: Database,
          },
          {
            label: 'CSV datasets',
            value: csvImports.length,
            sublabel: 'validated uploads',
            icon: FileSpreadsheet,
          },
        ]}
      />

      {/* TAB 1: CONNECTED ACCOUNTS & MANAGED FEEDS */}
      {section === 'connections' && (
        <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
          {sources.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 px-5 text-center flex-1">
              <span className="nx-section-icon">
                <Database size={16} />
              </span>
              <div className="text-body font-medium text-fg">No connected accounts</div>
              <p className="m-0 text-small text-fg-2">
                Connect your Shopee, TikTok Shop, or Tokopedia seller accounts, or upload a CSV dataset.
              </p>
            </div>
          ) : (
            <div className="nx-table-wrap">
              <table className="nx-table nx-cat-table">
                <thead>
                  <tr>
                    <WalboxTh
                      label="Account"
                      sortable
                      sortDir={sourcesTable.sortKey === 'name' ? sourcesTable.sortDir : null}
                      onSort={() => sourcesTable.toggleSort('name')}
                      filterMode="text"
                      filterValue={sourcesTable.filters.name ?? ''}
                      onFilterChange={(v) => sourcesTable.setFilter('name', v)}
                    />
                    <WalboxTh
                      label="Data synced"
                      sortable
                      sortDir={sourcesTable.sortKey === 'streams' ? sourcesTable.sortDir : null}
                      onSort={() => sourcesTable.toggleSort('streams')}
                    />
                    <WalboxTh
                      label="Records (30d)"
                      sortable
                      sortDir={sourcesTable.sortKey === 'quota' ? sourcesTable.sortDir : null}
                      onSort={() => sourcesTable.toggleSort('quota')}
                    />
                    <WalboxTh
                      label="Last sync"
                      sortable
                      sortDir={sourcesTable.sortKey === 'activity' ? sourcesTable.sortDir : null}
                      onSort={() => sourcesTable.toggleSort('activity')}
                    />
                    <WalboxTh
                      label="Status"
                      sortable
                      sortDir={sourcesTable.sortKey === 'permission' ? sourcesTable.sortDir : null}
                      onSort={() => sourcesTable.toggleSort('permission')}
                      filterMode="select"
                      filterValue={sourcesTable.filters.permission ?? ''}
                      filterOptions={sourcesTable.getOptions('permission')}
                      onFilterChange={(v) => sourcesTable.setFilter('permission', v)}
                    />
                    <th aria-label="Open details" style={{ width: '40px' }} />
                  </tr>
                </thead>
                <tbody>
                  {sourcesPage.pageItems.map((src) => {
                    const streams = activeStreamsSummary(src);
                    const isExpired =
                      src.commercialPermission === 'Expired' || src.commercialPermission === 'Revoked';
                    const isOpen = drawerId === src.id;
                    const meta = PLATFORM_META[src.platform];
                    const isMarketplace =
                      src.platform === 'shopee' ||
                      src.platform === 'tiktok_shop' ||
                      src.platform === 'tokopedia';
                    const accessMode = isMarketplace ? 'Seller OAuth' : 'Nexora data feed';

                    return (
                      <tr
                        key={src.id}
                        className="nx-cat-row"
                        data-selected={isOpen ? 'true' : undefined}
                        onClick={() => setDrawerId(src.id)}
                      >
                        <td>
                          <div className="flex items-center gap-3 min-w-0">
                            <PlatformLogo platform={src.platform} size="md" />
                            <div className="min-w-0">
                              <div className="text-small font-medium text-fg truncate">
                                {src.name}
                              </div>
                              <div className="text-caption text-fg-3 mt-0.5 truncate">
                                {meta.label} · {accessMode}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap">
                          {streams ? (
                            <span className="text-small text-fg-2">{streams}</span>
                          ) : (
                            <span className="text-caption font-medium text-fg-danger">
                              Sync paused
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap tnum">
                          <div className="text-small font-medium text-fg">
                            {src.usageUsed.toLocaleString()}
                          </div>
                          <div className="text-caption text-fg-3 mt-0.5">
                            {isMarketplace ? 'orders & reviews' : 'public mentions'}
                          </div>
                        </td>
                        <td className="whitespace-nowrap tnum">
                          <div className="text-small text-fg-2">
                            {isExpired ? 'Paused' : src.lastSync}
                          </div>
                          {src.failedRows > 0 && (
                            <div className="text-caption text-fg-danger mt-0.5">
                              {src.failedRows} rows need review
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap">
                          {isExpired ? (
                            <button
                              type="button"
                              className="btn nx-btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRefreshSource(src.id);
                              }}
                            >
                              <RefreshCw size={12} />
                              <span>Reconnect</span>
                            </button>
                          ) : (
                            <WalboxStatusPill
                              label="Connected"
                              dotColor={permissionDotColor(src.commercialPermission)}
                            />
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
            </div>
          )}

          <WalboxPagination
            page={sourcesPage.page}
            totalPages={sourcesPage.totalPages}
            totalItems={sourcesPage.totalItems}
            pageSize={sourcesPage.pageSize}
            onPageChange={sourcesPage.setPage}
            onPageSizeChange={sourcesPage.setPageSize}
            itemLabel="sources"
          />
        </section>
      )}

      {/* TAB 2: SOCIAL REFERENCES CRUD (TikTok, Instagram, YouTube, X) */}
      {section === 'social-refs' && (
        <div className="flex flex-col gap-4 flex-1">
          <form
            onSubmit={handleCreateSocialRef}
            className="card p-4 flex flex-wrap items-center gap-2"
          >
            <WalboxSelect<'tiktok' | 'instagram' | 'youtube' | 'x'>
              ariaLabel="Social platform"
              value={refPlatform}
              onChange={setRefPlatform}
              options={[
                { value: 'tiktok', label: 'TikTok' },
                { value: 'instagram', label: 'Instagram' },
                { value: 'youtube', label: 'YouTube' },
                { value: 'x', label: 'X (Twitter)' },
              ]}
            />

            <WalboxSelect<SocialReference['kind']>
              ariaLabel="Reference type"
              value={refKind}
              onChange={setRefKind}
              options={[
                { value: 'Account', label: 'Account' },
                { value: 'Hashtag', label: 'Hashtag' },
                { value: 'Channel', label: 'Channel' },
                { value: 'Search query', label: 'Search query' },
              ]}
            />

            <input
              type="text"
              value={refValue}
              onChange={(e) => setRefValue(e.target.value)}
              placeholder="@handle, #hashtag, channel ID, or keyword query"
              className="flex-1 min-w-0 rounded-xl border border-line-control bg-surface px-3 py-2 text-small text-fg outline-none"
            />

            <button type="submit" className="primary nx-btn-sm" disabled={!refValue.trim()}>
              <Plus size={14} />
              <span>Add reference</span>
            </button>
          </form>

          <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
            <div className="nx-table-wrap">
              <table className="nx-table nx-cat-table">
                <thead>
                  <tr>
                    <WalboxTh
                      label="Reference"
                      sortable
                      sortDir={socialRefsTable.sortKey === 'value' ? socialRefsTable.sortDir : null}
                      onSort={() => socialRefsTable.toggleSort('value')}
                      filterMode="text"
                      filterValue={socialRefsTable.filters.value ?? ''}
                      onFilterChange={(v) => socialRefsTable.setFilter('value', v)}
                    />
                    <WalboxTh
                      label="Platform"
                      sortable
                      sortDir={socialRefsTable.sortKey === 'platform' ? socialRefsTable.sortDir : null}
                      onSort={() => socialRefsTable.toggleSort('platform')}
                      filterMode="select"
                      filterValue={socialRefsTable.filters.platform ?? ''}
                      filterOptions={socialRefsTable.getOptions('platform')}
                      onFilterChange={(v) => socialRefsTable.setFilter('platform', v)}
                    />
                    <WalboxTh
                      label="Type"
                      sortable
                      sortDir={socialRefsTable.sortKey === 'kind' ? socialRefsTable.sortDir : null}
                      onSort={() => socialRefsTable.toggleSort('kind')}
                      filterMode="select"
                      filterValue={socialRefsTable.filters.kind ?? ''}
                      filterOptions={socialRefsTable.getOptions('kind')}
                      onFilterChange={(v) => socialRefsTable.setFilter('kind', v)}
                    />
                    <WalboxTh
                      label="Added"
                      sortable
                      sortDir={socialRefsTable.sortKey === 'added' ? socialRefsTable.sortDir : null}
                      onSort={() => socialRefsTable.toggleSort('added')}
                    />
                    <th aria-label="Remove reference" style={{ width: '56px' }} />
                  </tr>
                </thead>
                <tbody>
                  {socialRefsPage.pageItems.map((ref) => {
                    const meta = PLATFORM_META[ref.platform];
                    return (
                      <tr key={ref.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <PlatformLogo platform={ref.platform} size="md" />
                            <span className="text-small font-medium text-fg">{ref.value}</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-small text-fg-2">{meta.label}</td>
                        <td className="whitespace-nowrap">
                          <WalboxBadge tone="neutral">{ref.kind}</WalboxBadge>
                        </td>
                        <td className="whitespace-nowrap text-caption text-fg-3 tnum">
                          {ref.addedAt}, {ref.addedBy}
                        </td>
                        <td className="whitespace-nowrap">
                          <button
                            type="button"
                            className="btn nx-icon-btn"
                            aria-label={`Remove ${ref.value}`}
                            onClick={() => onDeleteSocialRef(ref.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <WalboxPagination
              page={socialRefsPage.page}
              totalPages={socialRefsPage.totalPages}
              totalItems={socialRefsPage.totalItems}
              pageSize={socialRefsPage.pageSize}
              onPageChange={socialRefsPage.setPage}
              onPageSizeChange={socialRefsPage.setPageSize}
              itemLabel="references"
            />
          </section>
        </div>
      )}

      {/* TAB 3: SALES & SOCIAL CSV IMPORTS */}
      {section === 'csv-imports' && (
        <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
          <div className="nx-table-wrap">
            <table className="nx-table nx-cat-table">
              <thead>
                <tr>
                  <WalboxTh
                    label="Dataset file"
                    sortable
                    sortDir={csvImportsTable.sortKey === 'file' ? csvImportsTable.sortDir : null}
                    onSort={() => csvImportsTable.toggleSort('file')}
                    filterMode="text"
                    filterValue={csvImportsTable.filters.file ?? ''}
                    onFilterChange={(v) => csvImportsTable.setFilter('file', v)}
                  />
                  <WalboxTh
                    label="Target"
                    sortable
                    sortDir={csvImportsTable.sortKey === 'target' ? csvImportsTable.sortDir : null}
                    onSort={() => csvImportsTable.toggleSort('target')}
                    filterMode="select"
                    filterValue={csvImportsTable.filters.target ?? ''}
                    filterOptions={csvImportsTable.getOptions('target')}
                    onFilterChange={(v) => csvImportsTable.setFilter('target', v)}
                  />
                  <WalboxTh
                    label="Rows"
                    sortable
                    sortDir={csvImportsTable.sortKey === 'rows' ? csvImportsTable.sortDir : null}
                    onSort={() => csvImportsTable.toggleSort('rows')}
                  />
                  <WalboxTh
                    label="Status"
                    sortable
                    sortDir={csvImportsTable.sortKey === 'status' ? csvImportsTable.sortDir : null}
                    onSort={() => csvImportsTable.toggleSort('status')}
                    filterMode="select"
                    filterValue={csvImportsTable.filters.status ?? ''}
                    filterOptions={csvImportsTable.getOptions('status')}
                    onFilterChange={(v) => csvImportsTable.setFilter('status', v)}
                  />
                  <th style={{ textAlign: 'end' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {csvImportsPage.pageItems.map((imp) => (
                  <tr key={imp.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="nx-cat-icon">
                          <FileSpreadsheet size={16} strokeWidth={1.7} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-small font-medium text-fg truncate">
                            {imp.fileName}
                          </div>
                          <div className="text-caption text-fg-3 mt-0.5">
                            {imp.kind}, {imp.uploadedAt}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-small text-fg-2">{imp.storeOrPlatform}</td>
                    <td className="whitespace-nowrap tnum">
                      <span className="text-small text-fg">{imp.rowsTotal.toLocaleString()}</span>
                      {imp.failedRows > 0 && (
                        <span className="text-caption text-fg-danger"> ({imp.failedRows} issues)</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <WalboxStatusPill
                        label={imp.status}
                        dotColor={
                          imp.status === 'Confirmed'
                            ? 'var(--status-success)'
                            : 'var(--status-warning)'
                        }
                      />
                    </td>
                    <td className="whitespace-nowrap">
                      {imp.status !== 'Confirmed' ? (
                        <button
                          type="button"
                          className="primary nx-btn-sm"
                          onClick={() => onConfirmCsv(imp.id)}
                        >
                          <Check size={14} />
                          <span>Confirm import</span>
                        </button>
                      ) : (
                        <span className="text-caption text-fg-3">Committed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WalboxPagination
            page={csvImportsPage.page}
            totalPages={csvImportsPage.totalPages}
            totalItems={csvImportsPage.totalItems}
            pageSize={csvImportsPage.pageSize}
            onPageChange={csvImportsPage.setPage}
            onPageSizeChange={csvImportsPage.setPageSize}
            itemLabel="imports"
          />
        </section>
      )}

      {/* TAB 4: AI & MCP CONNECTOR (Revuze 2026 External AI Access × 1:1 Walbox) */}
      {section === 'mcp' &&
        (() => {
          const endpointUrl = 'https://mcp.nexora.id/v1/ws_meridian_01';
          const maskedToken = `${mcpToken.slice(0, 12)}••••••••${mcpToken.slice(-4)}`;
          const mcpConfigJson = JSON.stringify(
            {
              mcpServers: {
                nexora: {
                  url: endpointUrl,
                  headers: { Authorization: `Bearer ${mcpToken}` },
                },
              },
            },
            null,
            2
          );

          const copyMcp = (text: string, key: 'url' | 'token' | 'json') => {
            navigator.clipboard?.writeText(text).catch(() => {});
            setMcpCopied(key);
            window.setTimeout(() => setMcpCopied(null), 1600);
          };

          return (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
              {/* Left: Connected AI Clients */}
              <section className="card overflow-hidden" style={{ padding: 0 }}>
                <div
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                  style={{ borderBottom: '1px solid var(--border-subtle)' }}
                >
                  <WalboxSectionHeader
                    icon={Sparkles}
                    title="Connected AI clients"
                    meta={`${mcpClients.filter((c) => c.connected).length} of ${mcpClients.length} active`}
                    metaMuted
                  />
                </div>
                <div className="flex flex-col">
                  {mcpClients.map((client, idx) => (
                    <div
                      key={client.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className="grid shrink-0 place-items-center"
                          style={{ width: '24px', height: '24px' }}
                        >
                          {renderMcpBrandIcon(client.id)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-small font-medium text-fg">{client.name}</span>
                            <WalboxStatusPill
                              label={client.connected ? 'Connected' : 'Available'}
                              dotColor={
                                client.connected ? 'var(--status-success)' : 'var(--status-neutral)'
                              }
                            />
                          </div>
                          <div className="text-caption text-fg-3 mt-0.5 truncate">
                            {client.description} · {client.lastCall}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className={client.connected ? 'btn nx-btn-sm' : 'primary nx-btn-sm'}
                        onClick={() =>
                          setMcpClients((prev) =>
                            prev.map((c) =>
                              c.id === client.id
                                ? {
                                    ...c,
                                    connected: !c.connected,
                                    lastCall: !c.connected ? 'Connected just now' : 'Not connected',
                                  }
                                : c
                            )
                          )
                        }
                      >
                        {client.connected ? 'Disconnect' : 'Connect'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {/* Right: MCP Server Endpoint, Scoped Token & Exposed Tools */}
              <section className="card p-5 flex flex-col gap-4">
                <WalboxSectionHeader
                  icon={KeyRound}
                  title="MCP server credentials"
                  meta="Read-only"
                  metaMuted
                />

                <div className="flex flex-col gap-1.5">
                  <span className="text-caption font-medium text-fg-2">Server endpoint</span>
                  <div
                    className="flex items-center justify-between gap-2 bg-subtle px-3"
                    style={{
                      height: '36px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span className="text-caption text-fg tnum truncate">{endpointUrl}</span>
                    <button
                      type="button"
                      className="border-0 bg-transparent p-0 text-fg-2 hover:text-fg cursor-pointer shrink-0"
                      aria-label="Copy MCP endpoint URL"
                      onClick={() => copyMcp(endpointUrl, 'url')}
                    >
                      {mcpCopied === 'url' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-caption font-medium text-fg-2">Workspace access token</span>
                    <button
                      type="button"
                      className="border-0 bg-transparent p-0 text-micro font-medium text-fg-3 hover:text-fg cursor-pointer"
                      onClick={() => setRevealToken((v) => !v)}
                    >
                      {revealToken ? 'Hide' : 'Reveal'}
                    </button>
                  </div>
                  <div
                    className="flex items-center justify-between gap-2 bg-subtle px-3"
                    style={{
                      height: '36px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span className="text-caption text-fg tnum truncate">
                      {revealToken ? mcpToken : maskedToken}
                    </span>
                    <button
                      type="button"
                      className="border-0 bg-transparent p-0 text-fg-2 hover:text-fg cursor-pointer shrink-0"
                      aria-label="Copy MCP token"
                      onClick={() => copyMcp(mcpToken, 'token')}
                    >
                      {mcpCopied === 'token' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>

                <div
                  className="flex flex-col gap-2 pt-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <span className="text-caption font-medium text-fg-2">Exposed read-only tools</span>
                  <div className="flex flex-col gap-1.5">
                    {MCP_EXPOSED_TOOLS.map((tool) => (
                      <div
                        key={tool.name}
                        className="flex items-baseline justify-between gap-2 text-caption"
                      >
                        <code
                          className="text-fg font-medium"
                          style={{ fontSize: '11.5px', fontFamily: 'ui-monospace, SFMono-Regular, monospace' }}
                        >
                          {tool.name}
                        </code>
                        <span className="text-micro text-fg-3 truncate">{tool.desc}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div
                  className="flex items-center justify-between gap-2 pt-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    className="btn nx-btn-sm"
                    onClick={() =>
                      setMcpToken(`nx_mcp_live_${Math.random().toString(16).slice(2, 18)}`)
                    }
                  >
                    <RefreshCw size={12} />
                    <span>Rotate token</span>
                  </button>
                  <button
                    type="button"
                    className="primary nx-btn-sm"
                    onClick={() => copyMcp(mcpConfigJson, 'json')}
                  >
                    {mcpCopied === 'json' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{mcpCopied === 'json' ? 'Copied JSON' : 'Copy MCP config'}</span>
                  </button>
                </div>
              </section>
            </div>
          );
        })()}

      {/* Slide-over Source Detail Drawer */}
      {activeSource && (() => {
        const pct = Math.min(100, Math.round((activeSource.usageUsed / activeSource.usageLimit) * 100));
        const isExpired =
          activeSource.commercialPermission === 'Expired' ||
          activeSource.commercialPermission === 'Revoked';
        const meta = PLATFORM_META[activeSource.platform];

        return (
          <div
            className="nx-drawer-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${activeSource.name} permissions`}
            onClick={() => setDrawerId(null)}
          >
            <aside className="nx-drawer" onClick={(e) => e.stopPropagation()}>
              <div
                className="flex items-center justify-between gap-3 px-6 py-4"
                style={{ borderBottom: '1px solid var(--border-default)' }}
              >
                <WalboxStatusPill
                  label={activeSource.commercialPermission}
                  dotColor={permissionDotColor(activeSource.commercialPermission)}
                />
                <button
                  type="button"
                  className="btn nx-icon-btn"
                  aria-label="Close source details"
                  onClick={() => setDrawerId(null)}
                >
                  <X size={15} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
                <div className="flex items-start gap-3">
                  <span className="nx-cat-icon text-small font-semibold" style={{ width: '40px', height: '40px' }}>
                    {meta.short}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-heading font-semibold text-fg m-0">
                      {activeSource.name}
                    </h2>
                    <p className="text-small text-fg-2 m-0 mt-1">
                      {meta.label}, {activeSource.importMethod}
                    </p>
                  </div>
                </div>

                {/* Independent stream permissions */}
                <div
                  className="flex flex-col gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <span className="text-caption font-medium text-fg">Stream permissions</span>
                  {(['reviews', 'transactions', 'comments'] as const).map((stream) => (
                    <div
                      key={stream}
                      className="flex items-center justify-between py-1 text-small"
                    >
                      <span className="text-fg-2" style={{ textTransform: 'capitalize' }}>
                        {stream}
                      </span>
                      <WalboxStatusPill
                        label={activeSource.accessMatrix[stream]}
                        dotColor={permissionDotColor(activeSource.accessMatrix[stream])}
                      />
                    </div>
                  ))}
                </div>

                {/* Quota & metadata */}
                <div
                  className="flex flex-col gap-3 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <div className="flex flex-col gap-2 tnum">
                    <div className="flex items-baseline justify-between text-caption">
                      <span className="text-fg-3">Monthly row quota</span>
                      <span className="font-medium text-fg">
                        {activeSource.usageUsed.toLocaleString()} / {activeSource.usageLimit.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="nx-eval-track">
                      <div
                        className="nx-eval-current"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isExpired
                            ? 'var(--status-danger)'
                            : 'var(--status-success)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col">
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Profile</span>
                      <span className="tnum text-fg-2">{activeSource.profileId}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Account</span>
                      <span className="tnum text-fg-2">{activeSource.accountRef}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Owner</span>
                      <span className="text-fg">{activeSource.owner}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">History</span>
                      <span className="tnum text-fg-2">{activeSource.historyRange}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Retention</span>
                      <span className="tnum text-fg-2">{activeSource.retentionDays} days</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Last sync</span>
                      <span className="tnum text-fg-2">{activeSource.lastSync}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Failed rows</span>
                      <span className={`tnum ${activeSource.failedRows > 0 ? 'text-fg-danger font-medium' : 'text-fg-2'}`}>
                        {activeSource.failedRows}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Status note & authorized columns */}
                <div
                  className="flex flex-col gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <span className="text-caption font-medium text-fg">Authorized fields</span>
                  <p className="m-0 text-small text-fg-2">{activeSource.statusNote}</p>
                  <div className="flex flex-wrap gap-2 mt-1">
                    {activeSource.columns.map((col) => (
                      <WalboxBadge key={col} tone="neutral">
                        {col}
                      </WalboxBadge>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sticky Drawer Footer */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-6 py-4"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <button
                  type="button"
                  className="btn nx-btn-sm text-fg-danger"
                  onClick={() => {
                    onDeleteSource(activeSource.id);
                    setDrawerId(null);
                  }}
                >
                  <Trash2 size={14} />
                  <span>Disconnect</span>
                </button>
                <div className="flex items-center gap-2">
                  {activeSource.failedRows > 0 && (
                    <button
                      type="button"
                      className="btn nx-btn-sm"
                      onClick={() => handleDownloadFailedRows(activeSource)}
                    >
                      <Download size={14} />
                      <span>{activeSource.failedRows} failed</span>
                    </button>
                  )}
                  {isExpired ? (
                    <button
                      type="button"
                      className="primary nx-btn-sm"
                      onClick={() => onRefreshSource(activeSource.id)}
                    >
                      <RefreshCw size={14} />
                      <span>Reconnect token</span>
                    </button>
                  ) : (
                    <WalboxStatusPill label="Streaming live" dotColor="var(--status-success)" />
                  )}
                </div>
              </div>
            </aside>
          </div>
        );
      })()}

      {/* Connect Source Modal */}
      {connectOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Connect data source"
          onClick={() => setConnectOpen(false)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 pb-4" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Connect source</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Connect a marketplace seller account or add a social media feed.
                </p>
              </div>
              <button type="button" className="btn nx-icon-btn" onClick={() => setConnectOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleCreateSource} className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-caption font-medium text-fg">Marketplaces (Seller OAuth)</span>
                <PlatformPicker
                  platforms={['shopee', 'tiktok_shop', 'tokopedia']}
                  selected={[newPlatform]}
                  columns={3}
                  onSelect={(p) => setNewPlatform(p)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-caption font-medium text-fg">Social media (Nexora data feed)</span>
                <PlatformPicker
                  platforms={['tiktok', 'instagram', 'youtube', 'x']}
                  selected={[newPlatform]}
                  columns={4}
                  onSelect={(p) => setNewPlatform(p)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Connection label</span>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={`e.g. ${PLATFORM_META[newPlatform].label} Main Account`}
                    className="field"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Account or shop ID</span>
                  <input
                    type="text"
                    value={newAccountRef}
                    onChange={(e) => setNewAccountRef(e.target.value)}
                    placeholder={PLATFORM_META[newPlatform].placeholder}
                    className="field"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                <button type="button" className="btn" onClick={() => setConnectOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  Authorize & connect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload CSV Modal */}
      {csvOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Upload CSV dataset"
          onClick={() => setCsvOpen(false)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 pb-4" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Upload CSV dataset</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Import validated Sales CSV or Social CSV files into this workspace.
                </p>
              </div>
              <button type="button" className="btn nx-icon-btn" onClick={() => setCsvOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleCreateCsvImport} className="mt-4 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Dataset type</span>
                  <WalboxSelect<'Sales CSV' | 'Social CSV'>
                    variant="field"
                    ariaLabel="Dataset type"
                    value={csvKind}
                    onChange={setCsvKind}
                    options={[
                      { value: 'Sales CSV', label: 'Sales CSV (orders & returns)' },
                      { value: 'Social CSV', label: 'Social CSV (comments & mentions)' },
                    ]}
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Store or platform</span>
                  <input
                    type="text"
                    required
                    value={csvTarget}
                    onChange={(e) => setCsvTarget(e.target.value)}
                    className="field"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-caption font-medium text-fg">CSV file name</span>
                <input
                  type="text"
                  required
                  value={csvFileName}
                  onChange={(e) => setCsvFileName(e.target.value)}
                  className="field"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-4" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                <button type="button" className="btn" onClick={() => setCsvOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  Queue for validation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
