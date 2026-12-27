import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bell,
  Check,
  CheckSquare,
  CornerDownLeft,
  Database,
  GitBranch,
  Inbox,
  LayoutGrid,
  Menu,
  Moon,
  Package,
  Plus,
  Radar,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type {
  CatalogItem,
  ConversationItem,
  DecisionPrefill,
  NavFocus,
  NotificationItem,
  Opportunity,
  RouteId,
  TrendRecord,
  WorkspaceSummary,
} from '../data/types';
import { WORKSPACE_META } from '../data/workspaceData';

interface ToolbarProps {
  onOpenMobile: () => void;
  onNavigate: (route: RouteId, focus?: NavFocus) => void;
  onOpenNewDecision?: (prefill?: DecisionPrefill) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  activeWorkspace: WorkspaceSummary;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  opportunities: Opportunity[];
  trends: TrendRecord[];
  conversations: ConversationItem[];
  catalog: CatalogItem[];
}

type SearchCategory = 'All' | 'Opportunities' | 'Products' | 'Trends' | 'Inbox' | 'Pages';

const SEARCH_CATEGORIES: SearchCategory[] = [
  'All',
  'Opportunities',
  'Products',
  'Trends',
  'Inbox',
  'Pages',
];

interface SearchResultItem {
  id: string;
  group: SearchCategory | 'Quick actions';
  title: string;
  detail?: string;
  badge?: string;
  shortcut?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

const PAGE_LINKS: { id: RouteId; label: string; detail: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', detail: 'Daily commercial summary', icon: <LayoutGrid size={15} /> },
  { id: 'conversations', label: 'Inbox', detail: 'Buyer inquiries & triage', icon: <Inbox size={15} /> },
  { id: 'ai-analyst', label: 'AI Analyst', detail: 'Evidence-backed answers', icon: <Sparkles size={15} /> },
  { id: 'monitors', label: 'Social Listening', detail: 'Live stream & watchlist', icon: <Radar size={15} /> },
  { id: 'catalog', label: 'Products & Stores', detail: 'SKUs, stores & competitors', icon: <Package size={15} /> },
  { id: 'trends', label: 'Market Insights', detail: 'Rising topics & segments', icon: <Activity size={15} /> },
  { id: 'opportunities', label: 'Opportunities', detail: 'Prioritized demand gaps', icon: <CheckSquare size={15} /> },
  { id: 'decisions', label: 'Decisions', detail: 'Execution & evaluations', icon: <GitBranch size={15} /> },
  { id: 'sources', label: 'Integrations', detail: 'Connected accounts & CSVs', icon: <Database size={15} /> },
  { id: 'settings', label: 'Settings', detail: 'Access, workspace & billing', icon: <Settings size={15} /> },
];

export const Toolbar: React.FC<ToolbarProps> = ({
  onOpenMobile,
  onNavigate,
  onOpenNewDecision,
  theme,
  onToggleTheme,
  activeWorkspace,
  notifications: allNotifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  opportunities,
  trends,
  conversations,
  catalog,
}) => {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchCat, setSearchCat] = useState<SearchCategory>('All');
  const [activeIdx, setActiveIdx] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'all' | 'monitor' | 'reminder' | 'sales'>('all');
  const [accountOpen, setAccountOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchListRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const closeSearch = () => {
    setSearchOpen(false);
    searchInputRef.current?.blur();
  };

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, []);

  const searchResults = useMemo<SearchResultItem[]>(() => {
    const raw = query.trim();
    const q = raw.toLowerCase();
    const items: SearchResultItem[] = [];
    const allow = (cat: SearchCategory) => searchCat === 'All' || searchCat === cat;
    const match = (text: string) => (!q ? true : text.toLowerCase().includes(q));

    if (allow('Opportunities')) {
      opportunities
        .filter((o) => match(`${o.title} ${o.category} ${o.linkedProduct} ${o.stage}`))
        .slice(0, q ? 4 : 2)
        .forEach((o) => {
          items.push({
            id: `opp-${o.id}`,
            group: 'Opportunities',
            title: o.title,
            detail: `${o.category} · ${o.linkedProduct}`,
            badge: o.stage,
            icon: <CheckSquare size={15} />,
            onSelect: () => {
              onNavigate('opportunities', { opportunityId: o.id });
              setQuery('');
              closeSearch();
            },
          });
        });
    }

    if (allow('Products')) {
      catalog
        .filter((c) => match(`${c.parentProduct} ${c.sku} ${c.variant} ${c.category}`))
        .slice(0, q ? 4 : 2)
        .forEach((c) => {
          items.push({
            id: `sku-${c.id}`,
            group: 'Products',
            title: `${c.parentProduct} (${c.variant})`,
            detail: `SKU ${c.sku} · ${c.category}`,
            badge: c.mappingStatus,
            icon: <Package size={15} />,
            onSelect: () => {
              onNavigate('catalog', { sku: c.sku });
              setQuery('');
              closeSearch();
            },
          });
        });
    }

    if (allow('Trends')) {
      trends
        .filter((t) => match(`${t.topic} ${t.category} ${t.source} ${t.status}`))
        .slice(0, q ? 4 : 2)
        .forEach((t) => {
          items.push({
            id: `trd-${t.id}`,
            group: 'Trends',
            title: t.topic,
            detail: `${t.category} · ${t.source}`,
            badge: t.status === 'Single-Thread Concentrated' ? 'Concentrated' : t.status,
            icon: <Activity size={15} />,
            onSelect: () => {
              onNavigate('trends', { trendId: t.id });
              setQuery('');
              closeSearch();
            },
          });
        });
    }

    if (allow('Inbox')) {
      conversations
        .filter((c) => match(`${c.quote} ${c.candidateSku} ${c.source} ${c.intent}`))
        .slice(0, q ? 4 : 2)
        .forEach((c) => {
          items.push({
            id: `conv-${c.id}`,
            group: 'Inbox',
            title: c.quote.length > 72 ? `${c.quote.slice(0, 72)}…` : c.quote,
            detail: `${c.source} · ${c.intent}`,
            badge: c.status,
            icon: <Inbox size={15} />,
            onSelect: () => {
              onNavigate('conversations', { conversationId: c.id });
              setQuery('');
              closeSearch();
            },
          });
        });
    }

    if (allow('Pages')) {
      PAGE_LINKS.filter((p) => match(`${p.label} ${p.detail}`))
        .slice(0, q ? 4 : 4)
        .forEach((p) => {
          items.push({
            id: `page-${p.id}`,
            group: 'Pages',
            title: p.label,
            detail: p.detail,
            icon: p.icon,
            onSelect: () => {
              onNavigate(p.id);
              setQuery('');
              closeSearch();
            },
          });
        });
    }

    if (raw && searchCat === 'All') {
      items.push({
        id: 'qa-ai',
        group: 'Quick actions',
        title: `Ask Nexora AI about “${raw}”`,
        detail: 'Summaries, evidence, and next steps',
        shortcut: '⌘J',
        icon: <Sparkles size={15} />,
        onSelect: () => {
          onNavigate('ai-analyst');
          setQuery('');
          closeSearch();
        },
      });
      if (onOpenNewDecision) {
        items.push({
          id: 'qa-decision',
          group: 'Quick actions',
          title: `Log decision “${raw}”`,
          detail: 'Create a tracked commercial action',
          shortcut: '⌘N',
          icon: <Plus size={15} />,
          onSelect: () => {
            onOpenNewDecision({ title: raw });
            setQuery('');
            closeSearch();
          },
        });
      }
    }

    return items;
  }, [query, searchCat, opportunities, catalog, trends, conversations, onNavigate, onOpenNewDecision]);

  useEffect(() => {
    setActiveIdx(0);
    searchListRef.current?.scrollTo(0, 0);
  }, [query, searchCat, searchOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setNotifOpen(false);
        setAccountOpen(false);
        setSearchOpen(true);
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === 'Escape') {
        closeSearch();
        setNotifOpen(false);
        setAccountOpen(false);
        return;
      }
      if (!searchOpen) return;

      const q = query.trim();
      if ((e.metaKey || e.ctrlKey) && q && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        onNavigate('ai-analyst');
        setQuery('');
        closeSearch();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && q && e.key.toLowerCase() === 'n' && onOpenNewDecision) {
        e.preventDefault();
        onOpenNewDecision({ title: q });
        setQuery('');
        closeSearch();
        return;
      }
      if (searchResults.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const next =
          (activeIdx + (e.key === 'ArrowDown' ? 1 : -1) + searchResults.length) %
          searchResults.length;
        setActiveIdx(next);
        const btn = searchListRef.current?.querySelectorAll<HTMLButtonElement>('[data-search-row]')[next];
        btn?.scrollIntoView({ block: 'nearest' });
        return;
      }
      if (e.key === 'Enter' && searchResults[activeIdx] && e.target instanceof HTMLInputElement) {
        e.preventDefault();
        searchResults[activeIdx].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, searchResults, activeIdx, query, onNavigate, onOpenNewDecision]);

  const unreadCount = allNotifications.filter((n) => !n.read).length;
  const notifications = allNotifications.filter((n) =>
    notifTab === 'all' ? true : n.feed === notifTab
  );

  return (
    <div className="flex items-center gap-2.5 w-full">
      <button
        type="button"
        onClick={onOpenMobile}
        className="icon-btn lg:hidden"
        aria-label="Open navigation menu"
      >
        <Menu size={17} strokeWidth={1.7} />
      </button>

      {/* Walbox Dimmed Search Backdrop */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeSearch}
            className="fixed inset-0 z-40"
            style={{ backgroundColor: 'rgba(17, 17, 17, 0.24)' }}
          />
        )}
      </AnimatePresence>

      {/* 1:1 Walbox Expanding Global Search Combobox + SearchMenu */}
      <div className="relative" style={{ zIndex: searchOpen ? 50 : 10 }}>
        <div
          onClick={() => {
            setSearchOpen(true);
            setNotifOpen(false);
            setAccountOpen(false);
            searchInputRef.current?.focus();
          }}
          className="bg-surface flex items-center gap-2 rounded-full border pr-2 pl-3.5 transition-all"
          style={{
            height: searchOpen ? '40px' : '36px',
            width: searchOpen ? 'min(540px, calc(100vw - 320px))' : 'min(320px, 38vw)',
            minWidth: '220px',
            borderColor: searchOpen ? 'var(--border-strong)' : 'var(--border-control)',
            boxShadow: searchOpen ? 'var(--walbox-shadow-menu)' : 'none',
            transitionDuration: '180ms',
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <Search size={15} strokeWidth={1.7} className="text-fg-2 shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onFocus={() => {
              setSearchOpen(true);
              setNotifOpen(false);
              setAccountOpen(false);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search anything"
            role="combobox"
            aria-label="Global workspace search"
            aria-expanded={searchOpen}
            aria-controls="nexora-search-results"
            className="text-small placeholder:text-fg-3 min-w-0 flex-1 bg-transparent text-fg"
            style={{ border: 'none', outline: 'none', boxShadow: 'none' }}
          />
          {searchOpen && query ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setQuery('');
                searchInputRef.current?.focus();
              }}
              className="grid size-6 place-items-center rounded-full border-0 bg-muted text-fg-2 hover:text-fg cursor-pointer"
              aria-label="Clear query"
            >
              <X size={12} />
            </button>
          ) : (
            <kbd
              className="hidden sm:inline-flex items-center rounded-md px-1.5 py-0.5 text-micro font-medium"
              style={{
                backgroundColor: 'var(--bg-muted)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              ⌘K
            </kbd>
          )}
        </div>

        <AnimatePresence>
          {searchOpen && (
            <motion.div
              id="nexora-search-results"
              role="region"
              aria-label="Search results"
              initial={{ opacity: 0, y: -4, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.985 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="card absolute left-0 overflow-hidden"
              style={{
                top: 'calc(100% + 8px)',
                width: 'min(540px, calc(100vw - 32px))',
                padding: 0,
                borderRadius: '18px',
                boxShadow: 'var(--walbox-shadow-menu)',
              }}
            >
              {/* Category Filter Pills (1:1 Walbox SearchMenu) */}
              <div
                className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3 py-2.5"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                {SEARCH_CATEGORIES.map((cat) => {
                  const active = searchCat === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSearchCat(cat);
                        searchInputRef.current?.focus();
                      }}
                      className={`shrink-0 rounded-full border-0 px-3 text-caption font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-inverse text-fg-inverse'
                          : 'bg-muted text-fg-2 hover:bg-selected hover:text-fg'
                      }`}
                      style={{ height: '26px' }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Grouped Results */}
              <div
                ref={searchListRef}
                className="overflow-auto overscroll-contain px-1.5 py-1.5"
                style={{ maxHeight: 'min(calc(100dvh - 148px), 405px)' }}
              >
                {searchResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-8 px-4 text-center">
                    <span className="grid size-10 place-items-center rounded-xl bg-muted text-fg-3">
                      <Search size={18} />
                    </span>
                    <div className="text-small font-medium text-fg">No results</div>
                    <p className="m-0 text-caption text-fg-2">
                      Nothing matches “{query.trim().slice(0, 48)}” in {searchCat.toLowerCase()}.
                    </p>
                    <button
                      type="button"
                      className="btn nx-btn-sm mt-1"
                      onClick={() => {
                        setSearchCat('All');
                        setQuery('');
                        searchInputRef.current?.focus();
                      }}
                    >
                      Clear search
                    </button>
                  </div>
                ) : (
                  searchResults.map((res, idx) => {
                    const showHeader = idx === 0 || searchResults[idx - 1].group !== res.group;
                    const highlighted = activeIdx === idx;
                    return (
                      <div key={res.id}>
                        {showHeader && (
                          <div className="eyebrow px-2.5 pt-2 pb-1">{res.group}</div>
                        )}
                        <button
                          type="button"
                          data-search-row="true"
                          onMouseMove={() => setActiveIdx(idx)}
                          onFocus={() => setActiveIdx(idx)}
                          onClick={res.onSelect}
                          className={`w-full flex items-center gap-2.5 rounded-[10px] border-0 px-2.5 py-2 text-left cursor-pointer transition-colors ${
                            highlighted ? 'bg-muted text-fg' : 'bg-transparent text-fg hover:bg-muted'
                          }`}
                          style={{ minHeight: '48px' }}
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-fg-2">
                            {res.icon}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-small font-medium text-fg truncate">
                              {res.title}
                            </span>
                            {res.detail && (
                              <span className="block text-micro text-fg-3 truncate">
                                {res.detail}
                              </span>
                            )}
                          </span>
                          {res.badge && (
                            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-fg-2">
                              {res.badge}
                            </span>
                          )}
                          {res.shortcut && (
                            <kbd
                              className="shrink-0 rounded px-1.5 py-0.5 text-micro font-medium"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--text-secondary)',
                                border: '1px solid var(--border-subtle)',
                              }}
                            >
                              {res.shortcut}
                            </kbd>
                          )}
                          {highlighted && (
                            <CornerDownLeft size={13} className="shrink-0 text-fg-3" />
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <span className="mr-auto" />

      {/* Workspace Scope Chip (desktop) */}
      <div
        className="hidden md:inline-flex items-center gap-2 rounded-full px-3 text-caption text-fg-2"
        style={{
          height: '32px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-control)',
        }}
      >
        <ShieldCheck size={13} strokeWidth={1.7} style={{ color: 'var(--status-success)' }} />
        <span>{activeWorkspace.name}</span>
      </div>

      {/* Notifications Bell */}
      <div className="relative" ref={notifRef}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          className="icon-btn"
          aria-label="Notifications"
          aria-expanded={notifOpen}
          onClick={() => {
            setNotifOpen((v) => !v);
            setAccountOpen(false);
            setSearchOpen(false);
          }}
        >
          <Bell size={16} strokeWidth={1.7} />
          {unreadCount > 0 && <span className="nx-bell-badge tnum">{unreadCount}</span>}
        </motion.button>

        <AnimatePresence>
          {notifOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="nx-popover p-3"
              style={{ width: 'min(370px, 92vw)' }}
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-line-subtle">
                <span className="text-small font-semibold text-fg">Notifications</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="border-0 bg-transparent p-0 text-caption font-medium text-fg-2 hover:text-fg cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="mt-2 flex items-center gap-1">
                {([
                  { id: 'all', label: 'All' },
                  { id: 'monitor', label: 'Monitors' },
                  { id: 'reminder', label: 'Reminders' },
                  { id: 'sales', label: 'Sales' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setNotifTab(tab.id)}
                    className={`text-caption rounded-full px-2.5 py-1 border-0 cursor-pointer ${
                      notifTab === tab.id
                        ? 'bg-inverse text-fg-inverse font-medium'
                        : 'bg-muted text-fg-2 hover:text-fg'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-col gap-1">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      onMarkNotificationRead(n.id);
                      onNavigate(n.route);
                      setNotifOpen(false);
                    }}
                    className="w-full rounded-lg border-0 bg-transparent p-2.5 text-left cursor-pointer flex flex-col gap-0.5 hover:bg-muted"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-caption font-medium text-fg">
                        {!n.read && (
                          <span
                            className="rounded-full shrink-0"
                            style={{ width: '7px', height: '7px', backgroundColor: 'var(--status-alert)' }}
                          />
                        )}
                        <span>{n.title}</span>
                      </span>
                      <span className="text-micro tnum shrink-0 text-fg-3">{n.time}</span>
                    </div>
                    <span className="text-caption text-fg-2">{n.detail}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Crisp Circular Account Avatar */}
      <div className="relative" ref={accountRef}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => {
            setAccountOpen((v) => !v);
            setNotifOpen(false);
            setSearchOpen(false);
          }}
          className="nx-avatar-btn"
          aria-label="Account menu"
          aria-expanded={accountOpen}
        >
          {WORKSPACE_META.user.initials}
        </motion.button>

        <AnimatePresence>
          {accountOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="nx-popover p-2"
              style={{ width: '248px' }}
            >
              <div className="px-2.5 py-2 border-b border-line-subtle">
                <div className="text-small font-semibold">{WORKSPACE_META.user.name}</div>
                <div className="text-caption text-fg-2">
                  {WORKSPACE_META.user.role}, {activeWorkspace.name}
                </div>
              </div>

              <div className="mt-1 flex flex-col gap-0.5">
                <button type="button" onClick={onToggleTheme} className="nx-nav-item">
                  {theme === 'light' ? <Moon size={15} strokeWidth={1.6} /> : <Sun size={15} strokeWidth={1.6} />}
                  <span>{theme === 'light' ? 'Dark appearance' : 'Light appearance'}</span>
                  <span className="ml-auto text-fg-3">
                    <Check size={13} />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('settings');
                    setAccountOpen(false);
                  }}
                  className="nx-nav-item"
                >
                  <Settings size={15} strokeWidth={1.6} />
                  <span>Access & Billing</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
