import React, { useEffect, useLayoutEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  MotionConfig,
  stagger,
  useAnimate,
  useReducedMotion,
} from 'motion/react';
import { Sidebar } from './components/Sidebar';
import { Toolbar } from './components/Toolbar';
import { NewDecisionModal } from './components/NewDecisionModal';
import { WorkspaceModal } from './components/WorkspaceModal';
import { OverviewPage } from './pages/OverviewPage';
import { OpportunitiesPage } from './pages/OpportunitiesPage';
import { OpportunityDetailPage } from './pages/OpportunityDetailPage';
import { TrendsPage } from './pages/TrendsPage';
import { TrendDetailPage } from './pages/TrendDetailPage';
import { ConversationsPage } from './pages/ConversationsPage';
import { DecisionsPage, SourcesPage } from './pages/OperationsPages';
import { ProductsStoresPage } from './pages/ProductsStoresPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { MonitorsPage } from './pages/MonitorsPage';
import { AiAnalystPage, MetricsPage, SegmentsPage, SettingsPage } from './pages/GovernancePages';
import type {
  ActionQueueItem,
  AnalysisRun,
  BillingInvoice,
  BillingPlanId,
  BrandRecord,
  CatalogItem,
  CompetitorRecord,
  ConversationItem,
  ConversationStatus,
  CsvImportRecord,
  DataSource,
  DecisionPrefill,
  DecisionRecord,
  EvaluationOutcome,
  LiveMentionItem,
  MappingStatus,
  MonitorRecord,
  NavFocus,
  NotificationItem,
  Opportunity,
  OpportunityStage,
  RouteId,
  SavedInsight,
  SocialReference,
  StoreRecord,
  WatchlistUnit,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceSummary,
} from './data/types';
import {
  BILLING_PLANS,
  DATA_SOURCES,
  INITIAL_ACTION_QUEUE,
  INITIAL_ANALYSIS_RUNS,
  INITIAL_BILLING_INVOICES,
  INITIAL_BRANDS,
  INITIAL_CATALOG,
  INITIAL_COMMERCE_MONITORS,
  INITIAL_COMPETITORS,
  INITIAL_CONVERSATIONS,
  INITIAL_CSV_IMPORTS,
  INITIAL_DECISIONS,
  INITIAL_INVITATIONS,
  INITIAL_LIVE_MENTIONS,
  INITIAL_MEMBERS,
  INITIAL_MONITORS,
  INITIAL_NOTIFICATIONS,
  INITIAL_OPPORTUNITIES,
  INITIAL_SAVED_INSIGHTS,
  INITIAL_SOCIAL_REFERENCES,
  INITIAL_STORES,
  INITIAL_WATCHLIST,
  INITIAL_WORKSPACES,
  STORE_COMPARISON_ROWS,
  TREND_RECORDS,
} from './data/workspaceData';

const VALID_ROUTES: RouteId[] = [
  'overview',
  'opportunities',
  'trends',
  'conversations',
  'ai-analyst',
  'catalog',
  'decisions',
  'monitors',
  'segments',
  'sources',
  'metrics',
  'settings',
];

function parseHashRoute(): { route: RouteId; detailId: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [segment, ...rest] = raw.split('/');
  const route = VALID_ROUTES.includes(segment as RouteId)
    ? (segment as RouteId)
    : 'overview';
  const detailId = rest.length > 0 && rest[0] ? decodeURIComponent(rest[0]) : null;
  return { route, detailId };
}

const PageTransition: React.FC<{ page: RouteId; children: React.ReactNode }> = ({
  page,
  children,
}) => {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    if (reduce || !scope.current) return;
    const rootChildren = Array.from(scope.current.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el.tagName !== 'DIALOG'
    );
    const targets =
      rootChildren.length === 1 && rootChildren[0].children.length > 1
        ? Array.from(rootChildren[0].children).filter(
            (el): el is HTMLElement => el instanceof HTMLElement && el.tagName !== 'DIALOG'
          )
        : rootChildren;
    if (!targets.length) return;
    const controls = animate(
      targets,
      { opacity: [0, 1], y: [6, 0] },
      { duration: 0.28, delay: stagger(0.035), ease: [0.22, 1, 0.36, 1] }
    );
    return () => controls.stop();
  }, [animate, scope, reduce, page]);

  return (
    <div ref={scope} data-page={page} className="flex flex-1 flex-col min-h-0">
      {children}
    </div>
  );
};

export const App: React.FC = () => {
  const initialHash = parseHashRoute();
  const [route, setRoute] = useState<RouteId>(initialHash.route);
  const [detailId, setDetailId] = useState<string | null>(initialHash.detailId);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [newDecisionOpen, setNewDecisionOpen] = useState(false);
  const [decisionPrefill, setDecisionPrefill] = useState<DecisionPrefill | null>(null);
  const [navFocus, setNavFocus] = useState<NavFocus | null>(null);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Multi-workspace & production state
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>(INITIAL_WORKSPACES);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(INITIAL_WORKSPACES[0].id);
  const [opportunities, setOpportunities] = useState<Opportunity[]>(INITIAL_OPPORTUNITIES);
  const [decisions, setDecisions] = useState<DecisionRecord[]>(INITIAL_DECISIONS);
  const [actions, setActions] = useState<ActionQueueItem[]>(INITIAL_ACTION_QUEUE);
  const [conversations, setConversations] = useState<ConversationItem[]>(INITIAL_CONVERSATIONS);
  const [catalog, setCatalog] = useState<CatalogItem[]>(INITIAL_CATALOG);
  const [stores, setStores] = useState<StoreRecord[]>(INITIAL_STORES);
  const [brands, setBrands] = useState<BrandRecord[]>(INITIAL_BRANDS);
  const [competitors, setCompetitors] = useState<CompetitorRecord[]>(INITIAL_COMPETITORS);
  const [monitors, setMonitors] = useState<MonitorRecord[]>(INITIAL_MONITORS);
  const [watchlist, setWatchlist] = useState<WatchlistUnit[]>(INITIAL_WATCHLIST);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [analysisRuns, setAnalysisRuns] = useState<AnalysisRun[]>(INITIAL_ANALYSIS_RUNS);
  const [activeRunId, setActiveRunId] = useState<string>(INITIAL_ANALYSIS_RUNS[0].id);
  const [savedInsights, setSavedInsights] = useState<SavedInsight[]>(INITIAL_SAVED_INSIGHTS);
  const [sources, setSources] = useState<DataSource[]>(DATA_SOURCES);
  const [socialRefs, setSocialRefs] = useState<SocialReference[]>(INITIAL_SOCIAL_REFERENCES);
  const [csvImports, setCsvImports] = useState<CsvImportRecord[]>(INITIAL_CSV_IMPORTS);
  const [members, setMembers] = useState<WorkspaceMember[]>(INITIAL_MEMBERS);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>(INITIAL_INVITATIONS);
  const [invoices, setInvoices] = useState<BillingInvoice[]>(INITIAL_BILLING_INVOICES);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setRoute(parsed.route);
      setDetailId(parsed.detailId);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const navigate = (next: RouteId, focus?: NavFocus) => {
    let targetRoute: RouteId = next;
    let targetFocus: NavFocus | null = focus ?? null;
    let targetDetailId: string | null = null;

    if (next === 'segments') {
      targetRoute = 'trends';
      targetFocus = { ...(focus ?? {}), tab: 'segments' };
    } else if (next === 'metrics') {
      targetRoute = 'settings';
      targetFocus = { ...(focus ?? {}), tab: 'metrics' };
    } else if (next === 'monitors' && focus?.tab === 'commerce') {
      targetRoute = 'catalog';
      targetFocus = { ...focus, tab: 'performance' };
    }

    if (targetRoute === 'catalog' && targetFocus?.sku) {
      const q = targetFocus.sku.toLowerCase();
      const matched = catalog.find(
        (c) =>
          c.id.toLowerCase() === q ||
          c.sku.toLowerCase() === q ||
          c.parentProduct.toLowerCase().includes(q)
      );
      if (matched) {
        targetDetailId = matched.id;
      }
    } else if (targetRoute === 'opportunities' && targetFocus?.opportunityId) {
      const matched = opportunities.find((o) => o.id === targetFocus.opportunityId);
      if (matched) {
        targetDetailId = matched.id;
      }
    } else if (targetRoute === 'trends' && targetFocus?.trendId) {
      const matched = TREND_RECORDS.find((t) => t.id === targetFocus.trendId);
      if (matched) {
        targetDetailId = matched.id;
      }
    }

    setRoute(targetRoute);
    setDetailId(targetDetailId);
    setNavFocus(targetFocus);
    window.location.hash = targetDetailId
      ? `#${targetRoute}/${encodeURIComponent(targetDetailId)}`
      : `#${targetRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenProductDetail = (id: string) => {
    setRoute('catalog');
    setDetailId(id);
    setNavFocus(null);
    window.location.hash = `#catalog/${encodeURIComponent(id)}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOpportunityDetail = (id: string) => {
    setRoute('opportunities');
    setDetailId(id);
    setNavFocus(null);
    window.location.hash = `#opportunities/${encodeURIComponent(id)}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTrendDetail = (id: string) => {
    setRoute('trends');
    setDetailId(id);
    setNavFocus(null);
    window.location.hash = `#trends/${encodeURIComponent(id)}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenNewDecision = (prefill?: DecisionPrefill) => {
    setDecisionPrefill(prefill ?? null);
    setNewDecisionOpen(true);
  };

  const handleSendMentionToInbox = (mention: LiveMentionItem) => {
    const newId = `conv-live-${Date.now()}`;
    const newItem: ConversationItem = {
      id: newId,
      evidenceId: `EVD-${Math.floor(88500 + Math.random() * 499)}`,
      source: mention.platform.replace('_', ' ').toUpperCase(),
      threadId: `TH-${Math.floor(4100 + Math.random() * 899)}`,
      timestamp: 'Just now',
      ageHours: 0.1,
      quote: mention.text,
      permissioned: true,
      intent: mention.signalTag === 'Product Issue' ? 'Service / Order Issue' : 'Active Demand',
      rationale: `Sent from Live Stream (${mention.authorHandle}, ${mention.matchedUnit}).`,
      candidateSku: mention.linkedSku ?? 'UNMAPPED',
      assignee: 'Elena Vance',
      status: 'Assigned',
    };
    setConversations((prev) => [newItem, ...prev]);
    navigate('conversations', { conversationId: newId });
    showToast(`Added ${mention.authorHandle} to Conversations Inbox.`);
  };

  const handleToggleAction = (id: string) => {
    setActions((prev) => prev.map((a) => (a.id === id ? { ...a, done: !a.done } : a)));
  };

  const handleAddAction = (title: string) => {
    setActions((prev) => [
      ...prev,
      {
        id: `act-${Date.now()}`,
        title,
        context: 'Workspace',
        contextColor: 'var(--status-success)',
        dueLabel: 'Today',
        done: false,
        targetRoute: 'decisions',
      },
    ]);
    showToast('Action item added to queue.');
  };

  const handleCreateDecision = (dec: DecisionRecord) => {
    setDecisions((prev) => [dec, ...prev]);
    showToast(`Decision logged with review date ${dec.reviewDate}.`);
  };

  const handleEvaluateDecision = (id: string, outcome: EvaluationOutcome) => {
    setDecisions((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              status: 'Evaluated',
              outcome,
              evaluations: [
                {
                  id: `ev-${Date.now()}`,
                  outcome,
                  date: 'Today',
                  reviewer: 'Elena Vance',
                  note: `Recorded ${outcome} outcome against active baseline window.`,
                },
                ...(d.evaluations ?? []),
              ],
            }
          : d
      )
    );
    showToast(`Decision evaluation recorded: ${outcome}.`);
  };

  const handleEditDecision = (
    id: string,
    patch: { owner: string; reviewDate: string; action: string }
  ) => {
    setDecisions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
    showToast('Decision details updated.');
  };

  const handleTriggerRun = () => {
    const nextNum = 241 + analysisRuns.length;
    const newRun: AnalysisRun = {
      id: `run-${nextNum}`,
      periodLabel: 'Dec 18 – Dec 25 vs Dec 11 – Dec 17',
      status: 'Completed',
      startedAt: 'Just now',
      evidenceCount: 1468,
      sourcesCount: sources.filter((s) => s.commercialPermission === 'Verified').length,
    };
    setAnalysisRuns((prev) => [newRun, ...prev]);
    setActiveRunId(newRun.id);
    showToast(`Analysis run ${newRun.id.toUpperCase()} completed across authorized sources.`);
  };

  const handleSaveInsight = (insight: SavedInsight) => {
    setSavedInsights((prev) => [insight, ...prev]);
    showToast('Insight saved to workspace library.');
  };

  const handleUpdateOpportunityStage = (
    id: string,
    stage: OpportunityStage,
    extra?: { rejectionReason?: string; evaluationOutcome?: EvaluationOutcome }
  ) => {
    setOpportunities((prev) =>
      prev.map((o) =>
        o.id === id
          ? {
              ...o,
              stage,
              listType: stage === 'Monitored' ? 'monitor' : o.listType,
              rejectionReason: extra?.rejectionReason ?? o.rejectionReason,
              evaluationOutcome: extra?.evaluationOutcome ?? o.evaluationOutcome,
            }
          : o
      )
    );
    showToast(`Opportunity moved to ${stage}.`);
  };

  const handleUpdateConversation = (id: string, status: ConversationStatus, assignee?: string) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              status,
              assignee: assignee ?? c.assignee,
              responseOrigin: status === 'Replied' ? 'Manual Admin Log' : c.responseOrigin,
              responseMinutes: status === 'Replied' ? c.responseMinutes ?? 11 : c.responseMinutes,
            }
          : c
      )
    );
    showToast(`Conversation updated to ${status}.`);
  };

  const handleUpdateMapping = (id: string, status: MappingStatus, note: string) => {
    setCatalog((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              mappingStatus: status,
              lastCorrection: { by: 'Elena Vance', date: 'Today', note },
            }
          : c
      )
    );
    showToast(`SKU mapping updated to ${status}.`);
  };

  const handleAddCatalogItem = (item: CatalogItem) => {
    setCatalog((prev) => [item, ...prev]);
    showToast(`Added ${item.parentProduct} to catalog.`);
  };

  const handleUpdateCatalogItem = (id: string, patch: Partial<CatalogItem>) => {
    setCatalog((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    showToast('Product details updated.');
  };

  const handleDeleteCatalogItem = (id: string) => {
    setCatalog((prev) => prev.filter((c) => c.id !== id));
    showToast('Product removed from catalog.');
  };

  const handleAddStore = (store: StoreRecord) => {
    setStores((prev) => [store, ...prev]);
    showToast(`Store ${store.name} added.`);
  };

  const handleToggleStoreActive = (id: string) => {
    setStores((prev) => prev.map((s) => (s.id === id ? { ...s, active: !s.active } : s)));
    showToast('Store status updated.');
  };

  const handleDeleteStore = (id: string) => {
    setStores((prev) => prev.filter((s) => s.id !== id));
    showToast('Store removed from workspace.');
  };

  const handleAddBrand = (brand: BrandRecord) => {
    setBrands((prev) => [...prev, brand]);
    showToast(`Brand ${brand.name} added.`);
  };

  const handleAddCompetitor = (comp: CompetitorRecord) => {
    setCompetitors((prev) => [comp, ...prev]);
    showToast(`Competitor ${comp.name} added.`);
  };

  const handleDeleteCompetitorProduct = (competitorId: string, productId: string) => {
    setCompetitors((prev) =>
      prev
        .map((c) =>
          c.id === competitorId
            ? { ...c, products: c.products.filter((p) => p.id !== productId) }
            : c
        )
        .filter((c) => c.products.length > 0)
    );
    showToast('Competitor benchmark product removed.');
  };

  const handleCreateMonitor = (mon: MonitorRecord) => {
    setMonitors((prev) => [mon, ...prev]);
    showToast(`Monitor "${mon.name}" created.`);
  };

  const handleToggleMonitorState = (id: string) => {
    setMonitors((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, state: m.state === 'Active' ? 'Paused' : 'Active' } : m
      )
    );
    showToast('Monitor schedule state updated.');
  };

  const handleToggleMonitorEmail = (id: string) => {
    setMonitors((prev) =>
      prev.map((m) => (m.id === id ? { ...m, emailEnabled: !m.emailEnabled } : m))
    );
    showToast('Monitor email notification setting updated.');
  };

  const handleRunMonitorPreview = (id: string) => {
    setMonitors((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              lastCheck: 'Just now',
              checks: [
                {
                  id: `chk-${Date.now()}`,
                  checkedAt: 'Just now',
                  status: 'Completed',
                  matchesFound: Math.floor(8 + Math.random() * 24),
                  summary: 'Manual preview check completed across authorized streams.',
                },
                ...m.checks,
              ],
            }
          : m
      )
    );
    showToast('Preview check completed.');
  };

  const handleDeleteMonitor = (id: string) => {
    setMonitors((prev) => prev.filter((m) => m.id !== id));
    showToast('Monitor deleted.');
  };

  const handleAddWatchlistUnit = (unit: WatchlistUnit) => {
    setWatchlist((prev) => [unit, ...prev]);
    showToast(`Added ${unit.label} to Watchlist.`);
  };

  const handleToggleWatchlistState = (ids: string[], nextState?: 'Active' | 'Paused') => {
    setWatchlist((prev) =>
      prev.map((u) =>
        ids.includes(u.id)
          ? { ...u, state: nextState ?? (u.state === 'Active' ? 'Paused' : 'Active') }
          : u
      )
    );
    showToast(`Updated ${ids.length} watchlist ${ids.length === 1 ? 'unit' : 'units'}.`);
  };

  const handleToggleWatchlistEmail = (ids: string[], nextEmail?: boolean) => {
    setWatchlist((prev) =>
      prev.map((u) =>
        ids.includes(u.id)
          ? { ...u, emailEnabled: nextEmail ?? !u.emailEnabled }
          : u
      )
    );
    showToast('Watchlist alert delivery updated.');
  };

  const handleDeleteWatchlistUnits = (ids: string[]) => {
    setWatchlist((prev) => prev.filter((u) => !ids.includes(u.id)));
    showToast(`Removed ${ids.length} watchlist ${ids.length === 1 ? 'unit' : 'units'}.`);
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showToast('All notifications marked as read.');
  };

  const handleRefreshSource = (id: string) => {
    setSources((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              commercialPermission: 'Verified',
              accessMatrix: {
                ...s.accessMatrix,
                comments: s.accessMatrix.comments === 'Expired' ? 'Verified' : s.accessMatrix.comments,
                reviews: s.accessMatrix.reviews === 'Expired' ? 'Verified' : s.accessMatrix.reviews,
              },
              lastSync: 'Live now',
              failedRows: 0,
            }
          : s
      )
    );
    showToast('Token reconnected. Real-time stream resumed.');
  };

  const handleAddSource = (src: DataSource) => {
    setSources((prev) => [src, ...prev]);
    showToast(`${src.name} connected and verified.`);
  };

  const handleDeleteSource = (id: string) => {
    setSources((prev) => prev.filter((s) => s.id !== id));
    showToast('Source disconnected. Historical evidence remains retained.');
  };

  const handleAddSocialRef = (ref: SocialReference) => {
    setSocialRefs((prev) => [ref, ...prev]);
    showToast(`Added ${ref.value} to monitored social references.`);
  };

  const handleDeleteSocialRef = (id: string) => {
    setSocialRefs((prev) => prev.filter((r) => r.id !== id));
    showToast('Social reference removed.');
  };

  const handleUploadCsv = (record: CsvImportRecord) => {
    setCsvImports((prev) => [record, ...prev]);
    showToast(`${record.fileName} uploaded for validation.`);
  };

  const handleConfirmCsv = (id: string) => {
    setCsvImports((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: 'Confirmed', failedRows: 0 } : c))
    );
    showToast('CSV import validated and committed to workspace dataset.');
  };

  const handleSwitchWorkspace = (workspaceId: string) => {
    const target = workspaces.find((w) => w.id === workspaceId);
    setActiveWorkspaceId(workspaceId);
    if (target) showToast(`Switched workspace to ${target.name}.`);
  };

  const handleCreateWorkspace = (ws: WorkspaceSummary) => {
    setWorkspaces((prev) => [...prev, ws]);
    setActiveWorkspaceId(ws.id);
    showToast(`Created workspace ${ws.name}.`);
  };

  const handleInviteMember = (email: string, role: 'owner' | 'member', taskOnly: boolean) => {
    setInvitations((prev) => [
      { id: `inv-${Date.now()}`, email, role, taskOnly, sentAt: 'Today' },
      ...prev,
    ]);
    showToast(`Invitation sent to ${email}.`);
  };

  const handleCancelInvitation = (id: string) => {
    setInvitations((prev) => prev.filter((i) => i.id !== id));
    showToast('Pending invitation revoked.');
  };

  const handleToggleMemberActive = (id: string) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, active: !m.active } : m))
    );
    showToast('Member access status updated.');
  };

  const handleToggleMemberExport = (id: string) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, exportAllowed: !m.exportAllowed } : m))
    );
    showToast('Member export permission updated.');
  };

  const handleToggleStoreGrant = (memberId: string, store: string) => {
    setMembers((prev) =>
      prev.map((m) => {
        if (m.id !== memberId) return m;
        const exists = m.storeGrants.includes(store);
        return {
          ...m,
          storeGrants: exists
            ? m.storeGrants.filter((s) => s !== store)
            : [...m.storeGrants, store],
        };
      })
    );
    showToast('Store access grant updated.');
  };

  const handleSelectPlanCheckout = (planId: BillingPlanId) => {
    const plan = BILLING_PLANS.find((p) => p.id === planId);
    if (!plan) return;
    const code = `NX${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    setInvoices((prev) => [
      {
        id: `inv-${Date.now()}`,
        code,
        planId,
        period: 'Dec 25, 2026 to Jan 24, 2027',
        amountIdr: plan.monthlyPriceIdr,
        status: 'open',
        provider: 'DOKU',
        createdAt: 'Today',
      },
      ...prev,
    ]);
    showToast(`DOKU invoice ${code} created for ${plan.name} plan.`);
  };

  const handlePayInvoice = (invoiceId: string) => {
    const inv = invoices.find((i) => i.id === invoiceId);
    setInvoices((prev) =>
      prev.map((i) => (i.id === invoiceId ? { ...i, status: 'paid', paidAt: 'Today' } : i))
    );
    if (inv) {
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === activeWorkspace.id
            ? { ...w, planId: inv.planId, billingKind: 'subscription' }
            : w
        )
      );
      showToast(`DOKU payment confirmed for ${inv.code}. Plan updated.`);
    }
  };

  const activeSourcesCount = sources.filter((s) => s.commercialPermission === 'Verified').length;

  const counts = {
    opportunities: opportunities.length,
    activeConversations: conversations.filter(
      (c) => c.intent === 'Active Demand' && (c.status === 'New' || c.status === 'Assigned')
    ).length,
    ambiguousCatalog: catalog.filter(
      (c) => c.mappingStatus === 'Ambiguous' || c.mappingStatus === 'Unmapped'
    ).length,
    activeDecisions: decisions.filter((d) => d.status !== 'Evaluated').length,
    activeMonitors: watchlist.filter((u) => u.state === 'Active').length,
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="nx-shell">
      <Sidebar
        activeRoute={route}
        onNavigate={navigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        onSwitchWorkspace={handleSwitchWorkspace}
        onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
        activeSourcesCount={activeSourcesCount}
        totalSourcesCount={sources.length}
        counts={counts}
      />

      <main className="nx-main">
        <div className="nx-workspace">
          {!detailId && (
            <Toolbar
              onOpenMobile={() => setMobileMenuOpen(true)}
              onNavigate={navigate}
              onOpenNewDecision={(prefill) => handleOpenNewDecision(prefill)}
              theme={theme}
              onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              activeWorkspace={activeWorkspace}
              notifications={notifications}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              opportunities={opportunities}
              trends={TREND_RECORDS}
              conversations={conversations}
              catalog={catalog}
            />
          )}

          <PageTransition key={`${route}:${detailId ?? ''}`} page={route}>
            {route === 'overview' && (
            <OverviewPage
              onNavigate={navigate}
              onOpenNewDecision={() => setNewDecisionOpen(true)}
              opportunities={opportunities}
              decisions={decisions}
              conversations={conversations}
              onUpdateConversation={handleUpdateConversation}
            />
          )}

          {route === 'opportunities' && (() => {
            const activeOpp = detailId
              ? opportunities.find((o) => o.id === detailId) ?? null
              : null;
            if (activeOpp) {
              return (
                <OpportunityDetailPage
                  opportunity={activeOpp}
                  catalog={catalog}
                  conversations={conversations}
                  liveMentions={INITIAL_LIVE_MENTIONS}
                  decisions={decisions}
                  onBack={() => navigate('opportunities')}
                  onNavigate={navigate}
                  onOpenProduct={handleOpenProductDetail}
                  onUpdateStage={handleUpdateOpportunityStage}
                  onLogDecision={handleOpenNewDecision}
                />
              );
            }
            return (
              <OpportunitiesPage
                opportunities={opportunities}
                conversations={conversations}
                focus={navFocus}
                onOpenOpportunity={handleOpenOpportunityDetail}
                onUpdateStage={handleUpdateOpportunityStage}
                onOpenNewDecision={handleOpenNewDecision}
              />
            );
          })()}

          {route === 'trends' && (() => {
            const activeTrend = detailId
              ? TREND_RECORDS.find((t) => t.id === detailId) ?? null
              : null;
            if (activeTrend) {
              return (
                <TrendDetailPage
                  trend={activeTrend}
                  catalog={catalog}
                  opportunities={opportunities}
                  liveMentions={INITIAL_LIVE_MENTIONS}
                  conversations={conversations}
                  onBack={() => navigate('trends')}
                  onNavigate={navigate}
                  onOpenProduct={handleOpenProductDetail}
                  onOpenOpportunity={handleOpenOpportunityDetail}
                  onLogDecision={handleOpenNewDecision}
                  onAddWatchlistUnit={handleAddWatchlistUnit}
                  onSendMentionToInbox={handleSendMentionToInbox}
                />
              );
            }
            return (
              <TrendsPage
                trends={TREND_RECORDS}
                storeComparison={STORE_COMPARISON_ROWS}
                focus={navFocus}
                onOpenTrend={handleOpenTrendDetail}
              />
            );
          })()}

          {route === 'conversations' && (
            <ConversationsPage
              conversations={conversations}
              focus={navFocus}
              onUpdateStatus={handleUpdateConversation}
            />
          )}

          {route === 'ai-analyst' && (
            <AiAnalystPage
              onNavigate={navigate}
              onOpenNewDecision={() => handleOpenNewDecision()}
              savedInsights={savedInsights}
              onSaveInsight={handleSaveInsight}
            />
          )}

          {route === 'catalog' && (() => {
            const activeProduct = detailId
              ? catalog.find((c) => c.id === detailId) ?? null
              : null;
            if (activeProduct) {
              const matchedPerf =
                INITIAL_COMMERCE_MONITORS.find(
                  (m) =>
                    m.sku === activeProduct.sku ||
                    m.productName.toLowerCase() === activeProduct.parentProduct.toLowerCase()
                ) ?? null;
              return (
                <ProductDetailPage
                  item={activeProduct}
                  allCatalog={catalog}
                  perf={matchedPerf}
                  competitors={competitors}
                  opportunities={opportunities}
                  decisions={decisions}
                  liveMentions={INITIAL_LIVE_MENTIONS}
                  conversations={conversations}
                  onBack={() => navigate('catalog')}
                  onNavigate={navigate}
                  onLogDecision={handleOpenNewDecision}
                  onUpdateMapping={handleUpdateMapping}
                  onUpdateCatalogItem={handleUpdateCatalogItem}
                  onDeleteCatalogItem={handleDeleteCatalogItem}
                  onSendMentionToInbox={handleSendMentionToInbox}
                />
              );
            }
            return (
              <ProductsStoresPage
                catalog={catalog}
                commerceSkus={INITIAL_COMMERCE_MONITORS}
                storeComparison={STORE_COMPARISON_ROWS}
                stores={stores}
                brands={brands}
                competitors={competitors}
                focus={navFocus}
                onNavigate={navigate}
                onOpenProduct={handleOpenProductDetail}
                onLogDecision={handleOpenNewDecision}
                onUpdateMapping={handleUpdateMapping}
                onAddCatalogItem={handleAddCatalogItem}
                onDeleteCatalogItem={handleDeleteCatalogItem}
                onAddStore={handleAddStore}
                onToggleStoreActive={handleToggleStoreActive}
                onDeleteStore={handleDeleteStore}
                onAddBrand={handleAddBrand}
                onAddCompetitor={handleAddCompetitor}
                onDeleteCompetitorProduct={handleDeleteCompetitorProduct}
              />
            );
          })()}

          {route === 'decisions' && (
            <DecisionsPage
              decisions={decisions}
              focus={navFocus}
              onOpenNewDecision={() => handleOpenNewDecision()}
              onEvaluateDecision={handleEvaluateDecision}
              onEditDecision={handleEditDecision}
            />
          )}

          {route === 'monitors' && (
            <MonitorsPage
              liveMentions={INITIAL_LIVE_MENTIONS}
              commerceSkus={INITIAL_COMMERCE_MONITORS}
              watchlist={watchlist}
              focus={navFocus}
              onAddWatchlistUnit={handleAddWatchlistUnit}
              onToggleWatchlistState={handleToggleWatchlistState}
              onToggleWatchlistEmail={handleToggleWatchlistEmail}
              onDeleteWatchlistUnits={handleDeleteWatchlistUnits}
              onSendToInbox={handleSendMentionToInbox}
              onLogDecision={handleOpenNewDecision}
              onNavigate={navigate}
            />
          )}

          {route === 'segments' && <SegmentsPage />}

          {route === 'sources' && (
            <SourcesPage
              sources={sources}
              socialRefs={socialRefs}
              csvImports={csvImports}
              onRefreshSource={handleRefreshSource}
              onAddSource={handleAddSource}
              onDeleteSource={handleDeleteSource}
              onAddSocialRef={handleAddSocialRef}
              onDeleteSocialRef={handleDeleteSocialRef}
              onUploadCsv={handleUploadCsv}
              onConfirmCsv={handleConfirmCsv}
            />
          )}

          {route === 'metrics' && <MetricsPage />}

          {route === 'settings' && (
            <SettingsPage
              activeWorkspace={activeWorkspace}
              members={members}
              invitations={invitations}
              invoices={invoices}
              focus={navFocus}
              onInviteMember={handleInviteMember}
              onCancelInvitation={handleCancelInvitation}
              onToggleMemberActive={handleToggleMemberActive}
              onToggleMemberExport={handleToggleMemberExport}
              onToggleStoreGrant={handleToggleStoreGrant}
              onSelectPlanCheckout={handleSelectPlanCheckout}
              onPayInvoice={handlePayInvoice}
              onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
            />
          )}
          </PageTransition>
        </div>
      </main>

      <NewDecisionModal
        open={newDecisionOpen}
        onClose={() => {
          setNewDecisionOpen(false);
          setDecisionPrefill(null);
        }}
        opportunities={opportunities}
        prefill={decisionPrefill}
        onCreate={handleCreateDecision}
      />

      <WorkspaceModal
        open={createWorkspaceOpen}
        onClose={() => setCreateWorkspaceOpen(false)}
        onCreate={handleCreateWorkspace}
      />

      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="toast-layer"
            role="status"
            aria-live="polite"
          >
            <div className="toast">
              <span>{toastMsg}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToastMsg(null)}
              >
                ×
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
};
