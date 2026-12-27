import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  Inbox,
  MailOpen,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import type { ConversationItem, ConversationNote, ConversationStatus, IntentType, NavFocus } from '../data/types';
import { usePagination, WalboxBadge, WalboxPagination, WalboxSelect, WalboxStatusPill } from '../components/WalboxPrimitives';
import { inferPlatformFromText, PlatformLogo } from '../components/BrandAssets';
import { INITIAL_CATALOG, INITIAL_MEMBERS } from '../data/workspaceData';

interface ConversationsPageProps {
  conversations: ConversationItem[];
  focus?: NavFocus | null;
  onUpdateStatus: (id: string, status: ConversationStatus, assignee?: string) => void;
}

type QueueTab = 'active' | 'unread' | 'all' | 'support' | 'done';

export const ConversationsPage: React.FC<ConversationsPageProps> = ({
  conversations,
  focus,
  onUpdateStatus,
}) => {
  const [nlQuery, setNlQuery] = useState('');
  const [excludeGiveaway, setExcludeGiveaway] = useState(true);
  const [intentFilter, setIntentFilter] = useState<IntentType | 'All'>('All');
  const [dateWindow, setDateWindow] = useState<'7d' | '14d' | '30d'>('7d');
  const [filterOpen, setFilterOpen] = useState(false);
  const [queueTab, setQueueTab] = useState<QueueTab>('active');
  const [selectedId, setSelectedId] = useState<string>(conversations[0]?.id ?? '');
  const [unreadMap, setUnreadMap] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    conversations.forEach((c, idx) => {
      // Unselected New inquiries start unread; first open thread starts read
      initial[c.id] = idx !== 0 && c.status === 'New';
    });
    return initial;
  });
  const [replyDraft, setReplyDraft] = useState('');

  useEffect(() => {
    if (!focus?.conversationId) return;
    setQueueTab('all');
    setSelectedId(focus.conversationId);
    setUnreadMap((prev) => ({ ...prev, [focus.conversationId!]: false }));
  }, [focus]);
  const [noteDraft, setNoteDraft] = useState('');
  const [internalNotes, setInternalNotes] = useState<Record<string, ConversationNote[]>>({
    'conv-1': [
      {
        id: 'note-1',
        author: 'Elena Vance',
        text: '@Marcus Chen please confirm 65W EU plug stock before we reply.',
        mentions: ['Marcus Chen'],
        createdAt: '08:20 AM',
      },
    ],
  });
  const [intentOverrides, setIntentOverrides] = useState<Record<string, IntentType>>({});
  const [auditNotes, setAuditNotes] = useState<Record<string, string[]>>({});
  const filterRef = useRef<HTMLDivElement>(null);

  const handleAddInternalNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !noteDraft.trim()) return;
    const text = noteDraft.trim();
    const mentions = INITIAL_MEMBERS.map((m) => m.name).filter((name) =>
      text.toLowerCase().includes(`@${name.toLowerCase()}`) ||
      text.toLowerCase().includes(`@${name.split(' ')[0].toLowerCase()}`)
    );
    setInternalNotes((prev) => ({
      ...prev,
      [selected.id]: [
        ...(prev[selected.id] ?? []),
        {
          id: `note-${Date.now()}`,
          author: 'Elena Vance',
          text,
          mentions,
          createdAt: 'Just now',
        },
      ],
    }));
    setNoteDraft('');
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const baseFiltered = useMemo(() => {
    const q = nlQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (excludeGiveaway && c.intent === 'Incentivized / Excluded') return false;
      if (intentFilter !== 'All' && c.intent !== intentFilter) return false;
      if (
        q &&
        !c.quote.toLowerCase().includes(q) &&
        !c.source.toLowerCase().includes(q) &&
        !c.candidateSku.toLowerCase().includes(q) &&
        !c.intent.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [conversations, excludeGiveaway, intentFilter, nlQuery]);

  const isUnread = (id: string) => Boolean(unreadMap[id]);

  const tabCounts = useMemo(
    () => ({
      active: baseFiltered.filter((c) => c.status === 'New' || c.status === 'Assigned').length,
      unread: baseFiltered.filter((c) => Boolean(unreadMap[c.id])).length,
      all: baseFiltered.length,
      support: baseFiltered.filter((c) => c.status === 'Escalated to Support').length,
      done: baseFiltered.filter((c) => c.status === 'Replied' || c.status === 'Resolved').length,
    }),
    [baseFiltered, unreadMap]
  );

  const visible = useMemo(() => {
    return baseFiltered.filter((c) => {
      if (queueTab === 'active') return c.status === 'New' || c.status === 'Assigned';
      if (queueTab === 'unread') return Boolean(unreadMap[c.id]);
      if (queueTab === 'support') return c.status === 'Escalated to Support';
      if (queueTab === 'done') return c.status === 'Replied' || c.status === 'Resolved';
      return true;
    });
  }, [baseFiltered, queueTab, unreadMap]);

  const threadPage = usePagination(visible, 5);
  const selected = visible.find((c) => c.id === selectedId) ?? visible[0] ?? baseFiltered[0];

  const intentDotColor = (intent: IntentType) =>
    intent === 'Active Demand'
      ? 'var(--status-success)'
      : intent === 'Service / Order Issue'
      ? 'var(--status-warning)'
      : intent === 'Usage Context'
      ? 'var(--project-violet)'
      : 'var(--status-neutral)';

  const statusDotColor = (status: ConversationStatus) =>
    status === 'Replied' || status === 'Resolved'
      ? 'var(--status-success)'
      : status === 'Escalated to Support'
      ? 'var(--status-warning)'
      : status === 'Assigned'
      ? 'var(--project-blue)'
      : status === 'Not Relevant'
      ? 'var(--status-neutral)'
      : 'var(--status-danger)';

  const handleTabClick = (next: QueueTab) => {
    setQueueTab(next);
    const firstMatch = baseFiltered.find((c) => {
      if (next === 'active') return c.status === 'New' || c.status === 'Assigned';
      if (next === 'unread') return Boolean(unreadMap[c.id]);
      if (next === 'support') return c.status === 'Escalated to Support';
      if (next === 'done') return c.status === 'Replied' || c.status === 'Resolved';
      return true;
    });
    if (firstMatch) setSelectedId(firstMatch.id);
  };

  const handleSelectConversation = (id: string) => {
    setSelectedId(id);
    if (queueTab !== 'unread' && unreadMap[id]) {
      setUnreadMap((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleMarkAllRead = () => {
    setUnreadMap({});
  };

  const handleToggleUnread = (id: string) => {
    setUnreadMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLogReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const note = replyDraft.trim();
    if (note) {
      setAuditNotes((prev) => ({
        ...prev,
        [selected.id]: [...(prev[selected.id] ?? []), `Manual reply note: “${note}”`],
      }));
    }
    setUnreadMap((prev) => ({ ...prev, [selected.id]: false }));
    onUpdateStatus(selected.id, 'Replied', selected.assignee ?? 'Elena Vance');
    setReplyDraft('');
  };

  const handleOverrideIntent = (nextIntent: IntentType) => {
    if (!selected) return;
    setIntentOverrides((prev) => ({ ...prev, [selected.id]: nextIntent }));
    setAuditNotes((prev) => ({
      ...prev,
      [selected.id]: [
        ...(prev[selected.id] ?? []),
        `Elena Vance reclassified intent to ${nextIntent} (original quote preserved)`,
      ],
    }));
  };

  const effectiveIntent = (item: ConversationItem): IntentType =>
    intentOverrides[item.id] ?? item.intent;

  const matchedCatalogItem = useMemo(() => {
    if (!selected) return null;
    return INITIAL_CATALOG.find((c) => c.sku === selected.candidateSku) ?? null;
  }, [selected]);

  const hasCustomFilter = intentFilter !== 'All' || dateWindow !== '7d' || !excludeGiveaway;

  return (
    <div className="card nx-inbox-shell" data-page="inbox">
      {/* LEFT PANE (1:1 Walbox Inbox left column, shared 16px alignment edge) */}
      <section className="nx-inbox-pane-left">
        {/* Heading + Mark all read + Filter Popover Trigger */}
        <div className="row inbox-tools gap-2 pt-4 pb-2 px-4">
          <h1 className="m-0 text-display font-semibold tracking-tight mr-auto truncate text-fg">
            Inbox
          </h1>

          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={tabCounts.unread === 0}
            className="icon-btn"
            style={{ width: '32px', height: '32px' }}
            aria-label="Mark all as read"
            title="Mark all as read"
          >
            <CheckCheck size={14} strokeWidth={1.7} />
          </button>

          <div ref={filterRef} className="relative">
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className="icon-btn relative"
              style={{ width: '32px', height: '32px' }}
              aria-label="Filter conversations"
              aria-expanded={filterOpen}
            >
              <SlidersHorizontal size={14} strokeWidth={1.7} />
              {hasCustomFilter && (
                <span
                  className="absolute top-1 right-1 size-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--status-success)' }}
                />
              )}
            </button>

            {filterOpen && (
              <div
                className="pop-panel absolute right-0 mt-1.5 rounded-2xl filter-content"
                style={{ width: '264px' }}
              >
                <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
                  <legend className="text-caption font-medium text-fg-2 mb-1">Time window</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: '7d', label: '7 days' },
                        { id: '14d', label: '14 days' },
                        { id: '30d', label: '30 days' },
                      ] as const
                    ).map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        className="filter-pill cursor-pointer"
                        aria-pressed={dateWindow === w.id}
                        onClick={() => setDateWindow(w.id)}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
                  <legend className="text-caption font-medium text-fg-2 mb-1">Buying intent</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        'All',
                        'Active Demand',
                        'Service / Order Issue',
                        'Usage Context',
                      ] as const
                    ).map((intent) => (
                      <button
                        key={intent}
                        type="button"
                        className="filter-pill cursor-pointer"
                        aria-pressed={intentFilter === intent}
                        onClick={() => setIntentFilter(intent)}
                      >
                        {intent}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
                  <legend className="text-caption font-medium text-fg-2 mb-1">Exclusions</legend>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className="filter-pill cursor-pointer"
                      aria-pressed={excludeGiveaway}
                      onClick={() => setExcludeGiveaway((v) => !v)}
                    >
                      Exclude giveaways
                    </button>
                  </div>
                </fieldset>

                <footer className="row justify-between pt-2 border-t border-line-subtle">
                  <button
                    type="button"
                    className="border-0 bg-transparent text-caption text-fg-2 font-medium hover:text-fg cursor-pointer"
                    onClick={() => {
                      setDateWindow('7d');
                      setIntentFilter('All');
                      setExcludeGiveaway(true);
                    }}
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    className="primary h-7 px-3 text-caption"
                    onClick={() => setFilterOpen(false)}
                  >
                    Apply
                  </button>
                </footer>
              </div>
            )}
          </div>
        </div>

        {/* Inline Search aligned to 16px */}
        <div className="px-4 pb-2.5">
          <div className="flex items-center gap-2 rounded-full px-3 h-8 bg-subtle border border-line-control">
            <Search size={13} className="text-fg-3 shrink-0" />
            <input
              type="text"
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              placeholder="Search quotes, SKUs, channels..."
              className="w-full min-w-0 border-0 bg-transparent text-caption text-fg placeholder:text-fg-3 outline-none"
              aria-label="Search conversations"
            />
            {nlQuery && (
              <button
                type="button"
                onClick={() => setNlQuery('')}
                className="border-0 bg-transparent p-0 cursor-pointer text-fg-3"
                aria-label="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Walbox Inbox Filter Tabs aligned to 16px */}
        <div className="row inbox-tabs no-scrollbar gap-1.5 overflow-x-auto shrink-0 pb-3 px-4">
          {(
            [
              { id: 'active', label: 'Open', count: tabCounts.active },
              { id: 'unread', label: 'Unread', count: tabCounts.unread },
              { id: 'all', label: 'All', count: tabCounts.all },
              { id: 'support', label: 'Support', count: tabCounts.support },
              { id: 'done', label: 'Replied', count: tabCounts.done },
            ] as const
          ).map((tab) => {
            const active = queueTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleTabClick(tab.id)}
                className={`text-caption shrink-0 rounded-full px-2.5 py-[5px] font-medium border-0 cursor-pointer ${
                  active ? 'bg-inverse text-fg-inverse' : 'bg-muted text-fg'
                }`}
              >
                {tab.label} <span className="opacity-70 tabular-nums">{tab.count}</span>
              </button>
            );
          })}
        </div>

        {/* Thread List */}
        <div className="thread-list min-h-0 max-h-72 overflow-y-auto overscroll-contain lg:flex-1 lg:max-h-none pb-2">
          {visible.length === 0 ? (
            <div className="p-6 text-center flex flex-col items-center gap-2">
              <Inbox size={20} className="text-fg-3" />
              <div className="text-small font-medium text-fg">No inquiries in this view</div>
              <p className="m-0 text-caption text-fg-2">
                Adjust filters or switch tabs to inspect other messages.
              </p>
            </div>
          ) : (
            threadPage.pageItems.map((item) => {
              const active = selected?.id === item.id;
              const unread = isUnread(item.id);
              const shortAge =
                item.ageHours < 24 ? `${Math.max(1, Math.round(item.ageHours))}h` : 'Yesterday';
              const ChannelIcon =
                item.intent === 'Service / Order Issue'
                  ? AlertTriangle
                  : item.source.includes('Marketplace')
                  ? ShoppingBag
                  : item.source.includes('Direct')
                  ? Store
                  : MessageCircle;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectConversation(item.id)}
                  className={`nx-thread-item flex items-start gap-3 text-left cursor-pointer ${
                    active ? 'bg-muted selected-thread' : 'bg-transparent hover:bg-subtle'
                  }`}
                >
                  <PlatformLogo platform={inferPlatformFromText(item.source)} size="sm" />

                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    {/* Line 1: Source + spaced SKU context (left) | Short time + larger unread dot (right) */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="min-w-0 flex-1 flex items-baseline gap-2 overflow-hidden">
                        <span className="truncate text-small font-medium text-fg shrink-0">
                          {item.source
                            .replace('Shopee Official Store', 'Shopee')
                            .replace('Tokopedia Flagship', 'Direct Store')
                            .replace('TikTok & X Stream', 'Social Feed')}
                        </span>
                        {item.candidateSku !== '—' && (
                          <span
                            className={`text-caption font-normal truncate tabular-nums ${
                              item.candidateSku === 'No Matching SKU'
                                ? 'text-fg-danger font-medium'
                                : 'text-fg-3'
                            }`}
                          >
                            {item.candidateSku === 'No Matching SKU'
                              ? 'No matching SKU'
                              : item.candidateSku}
                          </span>
                        )}
                      </div>
                      <span className="flex items-center gap-2 shrink-0 text-caption text-fg-3 tabular-nums">
                        {shortAge}
                        {unread && (
                          <span
                            className="shrink-0 rounded-full"
                            aria-label="Unread conversation"
                            style={{
                              width: '9px',
                              height: '9px',
                              backgroundColor: 'var(--status-alert)',
                            }}
                          />
                        )}
                      </span>
                    </div>

                    {/* Line 2: 2-line quote preview (Walbox text-small text-fg-2) */}
                    <div className="nx-clamp-2 text-small text-fg-2" style={{ lineHeight: '18px' }}>
                      {item.quote}
                    </div>

                    {/* Line 3: Left-aligned Walbox pills (surface fill when row is selected so pills never vanish into bg-muted) */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <WalboxBadge
                        tone={unread && item.intent === 'Active Demand' ? 'inverse' : 'neutral'}
                        className={active && !(unread && item.intent === 'Active Demand') ? 'bg-surface' : ''}
                      >
                        {item.intent}
                      </WalboxBadge>
                      {item.status !== 'New' && (
                        <span
                          className={`text-micro inline-flex shrink-0 items-center rounded-full px-[7px] py-0.5 font-medium whitespace-nowrap text-fg ${
                            active ? 'bg-surface' : 'bg-muted'
                          }`}
                        >
                          <span
                            className="mr-1.5 size-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: statusDotColor(item.status) }}
                          />
                          {item.status}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
        <WalboxPagination
          page={threadPage.page}
          totalPages={threadPage.totalPages}
          totalItems={threadPage.totalItems}
          pageSize={threadPage.pageSize}
          onPageChange={threadPage.setPage}
          itemLabel="threads"
          compact
        />
      </section>

      {/* RIGHT PANE (Plain triage density + 1:1 Walbox Inbox craft) */}
      {selected ? (
        <section className="flex flex-col min-h-0 min-w-0">
          {/* Header */}
          <header className="flex items-center gap-3 px-[22px] py-3.5 border-b border-line-subtle shrink-0">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="m-0 text-body font-semibold text-fg truncate">
                  {selected.source}
                </h2>
                <WalboxStatusPill
                  label={selected.status}
                  dotColor={statusDotColor(selected.status)}
                />
              </div>
              <div className="text-caption text-fg-2 mt-0.5 tabular-nums">
                Received {selected.timestamp}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                className="icon-btn"
                style={{ width: '32px', height: '32px' }}
                title={isUnread(selected.id) ? 'Mark as read' : 'Mark as unread'}
                aria-label={isUnread(selected.id) ? 'Mark as read' : 'Mark as unread'}
                onClick={() => handleToggleUnread(selected.id)}
              >
                <MailOpen size={14} strokeWidth={1.7} />
              </button>
              {selected.status === 'New' && (
                <button
                  type="button"
                  className="btn h-8 px-3 py-1 text-caption"
                  onClick={() => onUpdateStatus(selected.id, 'Assigned', 'Elena Vance')}
                >
                  <UserCheck size={13} />
                  <span>Assign</span>
                </button>
              )}
              {selected.status !== 'Escalated to Support' && selected.status !== 'Resolved' && (
                <button
                  type="button"
                  className="btn h-8 px-3 py-1 text-caption"
                  onClick={() =>
                    onUpdateStatus(selected.id, 'Escalated to Support', 'Support Desk')
                  }
                >
                  Escalate
                </button>
              )}
              <button
                type="button"
                className="btn h-8 px-3 py-1 text-caption"
                title="Opening the external thread does not record a first human reply"
                onClick={() => {}}
              >
                <span>Open thread</span>
                <ExternalLink size={12} strokeWidth={1.7} />
              </button>
            </div>
          </header>

          {/* Main Scrollable Content */}
          <div className="message-stream stack gap-5 flex-1 overflow-y-auto overscroll-contain px-[22px] py-5">
            {/* 1. Original Permissioned Customer Quote */}
            <article className="row gap-3 !items-start">
              <span className="grid size-8 shrink-0 place-items-center bg-tile rounded-full text-caption font-semibold text-fg">
                {selected.source.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <strong className="text-small font-medium text-fg">
                    Buyer via {selected.source}
                  </strong>
                  <span className="text-caption text-fg-3 tabular-nums">
                    {selected.timestamp}
                  </span>
                </div>
                <p className="m-0 text-body text-fg mt-1.5" style={{ lineHeight: '22px' }}>
                  “{selected.quote}”
                </p>
              </div>
            </article>

            {/* 2. Balanced 2-Column Context Grid (Triage & Classification | Catalog & Activity) */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 pt-2 border-t border-line-subtle">
              {/* Left: Triage & Classification Rationale (grouped together logically) */}
              <div className="rounded-xl border border-line p-4 flex flex-col gap-3 bg-surface">
                <div className="text-caption font-medium text-fg-2 flex items-center gap-1.5">
                  <Sparkles size={13} strokeWidth={1.7} />
                  <span>Triage & classification</span>
                </div>

                <div className="flex flex-col">
                  <div className="nx-prop-row">
                    <span className="nx-prop-label">Intent</span>
                    <div>
                      <WalboxSelect
                        ariaLabel="Reclassify buying intent"
                        value={effectiveIntent(selected)}
                        dotColor={intentDotColor(effectiveIntent(selected))}
                        onChange={handleOverrideIntent}
                        options={[
                          { value: 'Active Demand', label: 'Active Demand', dotColor: 'var(--status-success)' },
                          { value: 'Service / Order Issue', label: 'Service / Order Issue', dotColor: 'var(--status-warning)' },
                          { value: 'Usage Context', label: 'Usage Context', dotColor: 'var(--project-violet)' },
                          { value: 'Incentivized / Excluded', label: 'Not Relevant', dotColor: 'var(--status-neutral)' },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="nx-prop-row">
                    <span className="nx-prop-label">Assignee</span>
                    <span className="text-small text-fg">
                      {selected.assignee ?? 'Unassigned'}
                    </span>
                  </div>

                  <div className="nx-prop-row">
                    <span className="nx-prop-label">24h SLA</span>
                    <span
                      className={`flex items-center gap-1.5 text-small tabular-nums ${
                        selected.responseOrigin
                          ? 'text-fg-success font-medium'
                          : selected.ageHours >= 18
                          ? 'text-fg-danger font-medium'
                          : 'text-fg'
                      }`}
                    >
                      <Clock size={13} strokeWidth={1.7} />
                      {selected.responseOrigin
                        ? `Replied in ${selected.responseMinutes ?? 12}m`
                        : `${selected.ageHours.toFixed(1)}h elapsed`}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-line-subtle flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg-3">Rationale</span>
                  <p className="m-0 text-small text-fg-2" style={{ lineHeight: '19px' }}>
                    {selected.rationale}
                  </p>
                </div>
              </div>

              {/* Right: Matched Catalog + Activity Audit Trail */}
              <div className="rounded-xl border border-line p-4 flex flex-col gap-3 bg-surface">
                <div className="text-caption font-medium text-fg-2 flex items-center gap-1.5">
                  <Package size={13} strokeWidth={1.7} />
                  <span>Matched catalog</span>
                </div>

                <div className="flex flex-col">
                  <div className="nx-prop-row">
                    <span className="nx-prop-label">Product</span>
                    <span className="text-small text-fg">
                      {matchedCatalogItem ? matchedCatalogItem.parentProduct : 'No linked product'}
                    </span>
                  </div>

                  <div className="nx-prop-row">
                    <span className="nx-prop-label">SKU</span>
                    <span
                      className={`text-small tabular-nums ${
                        selected.candidateSku === 'No Matching SKU'
                          ? 'text-fg-danger font-medium'
                          : 'text-fg'
                      }`}
                    >
                      {selected.candidateSku === 'No Matching SKU'
                        ? 'No matching SKU'
                        : selected.candidateSku}
                    </span>
                  </div>

                  <div className="nx-prop-row">
                    <span className="nx-prop-label">Variant</span>
                    <span className="text-caption text-fg-2">
                      {matchedCatalogItem ? matchedCatalogItem.variant : 'Requires catalog review'}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-line-subtle flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-caption font-medium text-fg-3">Assignee & activity</span>
                    <WalboxSelect
                      ariaLabel="Assign team member"
                      value={selected.assignee ?? 'Unassigned'}
                      onChange={(next) =>
                        onUpdateStatus(
                          selected.id,
                          next === 'Unassigned' ? 'New' : selected.status === 'New' ? 'Assigned' : selected.status,
                          next === 'Unassigned' ? '' : next
                        )
                      }
                      options={[
                        { value: 'Unassigned', label: 'Unassigned' },
                        ...INITIAL_MEMBERS.map((m) => ({ value: m.name, label: m.name })),
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 text-caption text-fg-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="size-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: intentDotColor(selected.intent) }}
                      />
                      <span>
                        Classified as <strong className="text-fg font-medium">{selected.intent}</strong>
                      </span>
                    </div>

                    {selected.assignee && (
                      <div className="flex items-center gap-2">
                        <span
                          className="size-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--project-blue)' }}
                        />
                        <span>
                          Assigned to <strong className="text-fg font-medium">{selected.assignee}</strong>
                        </span>
                      </div>
                    )}

                    {selected.responseOrigin && (
                      <div className="flex items-center gap-2 text-fg-success font-medium tabular-nums">
                        <ShieldCheck size={13} />
                        <span>
                          {selected.responseOrigin}
                          {selected.responseMinutes ? ` (${selected.responseMinutes}m)` : ''}
                        </span>
                      </div>
                    )}

                    {(auditNotes[selected.id] ?? []).map((entry, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span
                          className="size-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--text-tertiary)' }}
                        />
                        <span>{entry}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Internal Team Notes with @mentions */}
                <div className="pt-3 border-t border-line-subtle flex flex-col gap-2">
                  <span className="text-caption font-medium text-fg-3">Internal notes</span>
                  {(internalNotes[selected.id] ?? []).length > 0 && (
                    <div className="flex flex-col gap-2">
                      {(internalNotes[selected.id] ?? []).map((n) => (
                        <div key={n.id} className="flex flex-col gap-0.5 text-caption">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-fg">{n.author}</span>
                            <span className="text-fg-3 tnum">{n.createdAt}</span>
                          </div>
                          <p className="m-0 text-fg-2">{n.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  <form onSubmit={handleAddInternalNote} className="flex items-center gap-2 mt-1">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Add internal note (use @name to mention)..."
                      className="flex-1 min-w-0 rounded-xl border border-line-control bg-surface px-2.5 py-1.5 text-caption text-fg outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!noteDraft.trim()}
                      className="btn nx-btn-sm"
                      style={{ height: '30px', padding: '0 10px', fontSize: '12px' }}
                    >
                      Post
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Response Log Dock */}
          <footer className="px-[22px] py-3.5 border-t border-line-subtle bg-surface shrink-0">
            {selected.status === 'Replied' ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-caption text-fg-2">
                  Reply logged. Mark resolved once buyer follow-up completes.
                </span>
                <button
                  type="button"
                  className="primary h-8 px-3.5 text-caption"
                  onClick={() =>
                    onUpdateStatus(selected.id, 'Resolved', selected.assignee ?? 'Elena Vance')
                  }
                >
                  <Check size={13} />
                  <span>Mark resolved</span>
                </button>
              </div>
            ) : selected.status === 'Resolved' || selected.status === 'Escalated to Support' ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-caption text-fg-2">
                  Status is <strong className="text-fg">{selected.status}</strong>. Original quote text remains unchanged.
                </span>
                <button
                  type="button"
                  className="btn h-8 px-3 text-caption"
                  onClick={() =>
                    onUpdateStatus(selected.id, 'Assigned', selected.assignee ?? 'Elena Vance')
                  }
                >
                  Reopen
                </button>
              </div>
            ) : (
              <form onSubmit={handleLogReply} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  className="field flex-1 text-small"
                  placeholder="Add response note after replying in source thread..."
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                />
                <button type="submit" className="primary h-9 px-4 text-small">
                  <Check size={14} strokeWidth={2} />
                  <span>Log manual reply</span>
                </button>
              </form>
            )}
          </footer>
        </section>
      ) : (
        <div className="flex items-center justify-center p-8 text-small text-fg-2">
          Select an inquiry to inspect its evidence and log a response.
        </div>
      )}
    </div>
  );
};
