import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUp,
  BarChart3,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileText,
  History,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Settings,
  Shield,
  Sparkles,
  Target,
  ThumbsDown,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { inferPlatformFromText, NexoraMark, PlatformLogo } from '../components/BrandAssets';
import type {
  AnalystBriefing,
  BillingInvoice,
  BillingPlanId,
  NavFocus,
  RouteId,
  SavedInsight,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceSummary,
} from '../data/types';
import {
  AUDIENCE_SEGMENTS,
  AVAILABLE_STORES,
  BILLING_PLANS,
  PRESET_BRIEFINGS,
  WORKSPACE_METRICS,
  WORKSPACE_QUOTA_USAGE,
} from '../data/workspaceData';
import {
  usePagination,
  useTableSortFilter,
  WalboxBadge,
  WalboxKpiGrid,
  WalboxPagination,
  WalboxSectionHeader,
  WalboxSelect,
  WalboxStatusPill,
  WalboxTabBar,
  WalboxTh,
} from '../components/WalboxPrimitives';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  briefing?: AnalystBriefing;
  sources?: { label: string; route: RouteId }[];
  time: string;
}

interface ChatSession {
  id: string;
  title: string;
  group: 'Today' | 'Previous 7 days';
  time: string;
  turns: ChatTurn[];
}

function buildInitialSessions(): ChatSession[] {
  return [
    {
      id: 'chat-weekly',
      title: 'Weekly signal briefing',
      group: 'Today',
      time: '8:30 AM',
      turns: [
        {
          id: 't-u1',
          role: 'user',
          text: 'Summarize weekly signals and flag anything concentrated in a single thread.',
          time: '8:30 AM',
        },
        {
          id: 't-a1',
          role: 'assistant',
          briefing: PRESET_BRIEFINGS['Summarize weekly signals'],
          sources: [
            { label: 'TRD-1 · 42 records', route: 'trends' },
            { label: 'TRD-2 · TH-904', route: 'trends' },
            { label: 'Opportunities (3 ready)', route: 'opportunities' },
          ],
          time: '8:30 AM',
        },
      ],
    },
    {
      id: 'chat-conc',
      title: 'Audit concentrated trends',
      group: 'Today',
      time: 'Yesterday',
      turns: [
        {
          id: 't-u2',
          role: 'user',
          text: 'Audit concentrated trends across active channels.',
          time: 'Yesterday',
        },
        {
          id: 't-a2',
          role: 'assistant',
          briefing: PRESET_BRIEFINGS['Audit concentrated trends'],
          sources: [
            { label: 'TRD-2 · TH-904', route: 'trends' },
            { label: 'Social Feed', route: 'sources' },
          ],
          time: 'Yesterday',
        },
      ],
    },
    {
      id: 'chat-dec',
      title: 'Review pending decisions',
      group: 'Previous 7 days',
      time: 'Dec 19',
      turns: [
        {
          id: 't-u3',
          role: 'user',
          text: 'Review pending decisions and check if any have scope warnings.',
          time: 'Dec 19',
        },
        {
          id: 't-a3',
          role: 'assistant',
          briefing: PRESET_BRIEFINGS['Review pending decisions'],
          sources: [
            { label: 'DEC-1 · VoltSync', route: 'decisions' },
            { label: 'DEC-2 · StrideCore', route: 'decisions' },
          ],
          time: 'Dec 19',
        },
      ],
    },
  ];
}

const EXECUTIVE_REPORT_TEMPLATES: {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  tag: string;
  icon: 'weekly' | 'launch' | 'swot';
}[] = [
  {
    id: 'rep-weekly',
    title: 'Weekly executive brief',
    subtitle: 'Verified lifts, urgent buyer inquiries, and decision outcomes.',
    prompt: 'Generate Weekly Executive Brief',
    tag: 'Weekly',
    icon: 'weekly',
  },
  {
    id: 'rep-launch',
    title: 'SKU launch health report',
    subtitle: 'Post-launch ratings, organic vs incentivized split, and return drivers.',
    prompt: 'Generate SKU Launch Health Report',
    tag: 'Product',
    icon: 'launch',
  },
  {
    id: 'rep-swot',
    title: 'Competitor SWOT & comparison',
    subtitle: 'Pricing gaps, sentiment edge, and whitespace vs rival brands.',
    prompt: 'Generate Competitor SWOT & Comparison Report',
    tag: 'Competitive',
    icon: 'swot',
  },
];

function generateAnalystReply(prompt: string): { briefing: AnalystBriefing; sources: { label: string; route: RouteId }[] } {
  const lower = prompt.toLowerCase();
  if (lower.includes('launch health') || lower.includes('sku launch')) {
    return {
      briefing: {
        id: `rep-launch-${Date.now()}`,
        prompt,
        timestamp: 'Just now',
        scope: 'First 30 days post-launch · 3 connected stores · organic vs incentivized verified',
        observations: [
          {
            text: 'VoltSync 65W Travel Hub reached 4.9★ across 184 reviews (89% organic, 11% voucher-incentivized) with 1.4% return rate.',
            metric: '4.9★ · 89% Organic',
            evidenceRef: 'VS-HUB-65W-TRV',
          },
          {
            text: 'AeroBrew Carafe 1.0L dipped −0.3★ (4.4★) driven primarily by lid silicone gasket seal (−0.42★ impact, 56% of returns).',
            metric: '−0.42★ · Return risk',
            evidenceRef: 'AB-TRF-10-SLT',
          },
          {
            text: 'StrideCore Running Shoe Wide 2E shows 4.2% return rate — 63% of returns cite Standard D vs Wide 2E title confusion.',
            metric: '4.2% Returns',
            evidenceRef: 'SC-RUN-2E',
          },
        ],
        hypotheses: [
          'Updating Shopee and TikTok Shop titles to state "Wide Fit 2E" explicitly should cut StrideCore width-mismatch returns by half within 14 days.',
          'AeroBrew gasket feedback is concentrated in fast-pour use cases; validating batch QC before tooling changes avoids unnecessary cost.',
        ],
        proposedTests: [
          {
            action: 'Deploy Wide Fit 2E title & size-comparison gallery slide on StrideCore listings.',
            ownerRole: 'Merchandising Lead',
            metric: 'Return rate delta (%)',
          },
          {
            action: 'Inspect AeroBrew gasket tolerance on batch #2026-11 and track 7-day review velocity.',
            ownerRole: 'Product QA Lead',
            metric: 'Gasket complaint share (%)',
          },
        ],
        withheldNote: 'Organic vs incentivized split excludes 12 unverified rows from expired YouTube feed.',
      },
      sources: [
        { label: 'Products & Stores', route: 'catalog' },
        { label: 'Opportunities', route: 'opportunities' },
      ],
    };
  }
  if (lower.includes('swot') || lower.includes('competitor')) {
    return {
      briefing: {
        id: `rep-swot-${Date.now()}`,
        prompt,
        timestamp: 'Just now',
        scope: '5 tracked competitors · 18 benchmark products · Shopee, TikTok Shop & Tokopedia',
        observations: [
          {
            text: 'Strength: VoltSync 65W runs 4°C cooler under sustained load than Anker Nano II while priced 8% lower on Tokopedia.',
            metric: 'Strength · −8% Price',
            evidenceRef: 'CMP-Anker',
          },
          {
            text: 'Weakness: StrideCore and LumaDesk titles omit key fit/clearance specs that rivals surface in the first 60 characters.',
            metric: 'Weakness · PDP Gap',
            evidenceRef: 'OPP-2 · OPP-5',
          },
          {
            text: 'Whitespace: Zero rival travel-charger listings bundle a 1.8m braided USB-C cable — 31 verified buyer requests in 7 days.',
            metric: 'Whitespace · 31 reqs',
            evidenceRef: 'TRD-6',
          },
        ],
        hypotheses: [
          'Bundling or cross-selling the standalone 1.8m braided cable captures high-margin accessory demand with zero direct rival.',
        ],
        proposedTests: [
          {
            action: 'Run a 14-day standalone 1.8m braided cable add-on bundle test on Shopee & Tokopedia.',
            ownerRole: 'Category Manager',
            metric: 'Attach rate (%)',
          },
          {
            action: 'Apply PDP Listing Optimizer title updates on VoltSync and StrideCore across all 3 stores.',
            ownerRole: 'eCommerce Lead',
            metric: 'Pre-purchase inquiry rate',
          },
        ],
      },
      sources: [
        { label: 'Competitors', route: 'catalog' },
        { label: 'Market Insights', route: 'trends' },
      ],
    };
  }
  if (lower.includes('weekly executive brief')) {
    return {
      briefing: PRESET_BRIEFINGS['Summarize weekly signals'],
      sources: [
        { label: 'TRD-1 · 42 records', route: 'trends' },
        { label: 'Opportunities (3 ready)', route: 'opportunities' },
      ],
    };
  }
  if (lower.includes('concentrat') || lower.includes('thread') || lower.includes('carafe') || lower.includes('seal')) {
    return {
      briefing: PRESET_BRIEFINGS['Audit concentrated trends'],
      sources: [
        { label: 'TRD-2 · TH-904', route: 'trends' },
        { label: 'Social Feed', route: 'sources' },
      ],
    };
  }
  if (lower.includes('decision') || lower.includes('scope') || lower.includes('review') || lower.includes('baseline')) {
    return {
      briefing: PRESET_BRIEFINGS['Review pending decisions'],
      sources: [
        { label: 'DEC-1 · VoltSync', route: 'decisions' },
        { label: 'DEC-2 · StrideCore', route: 'decisions' },
      ],
    };
  }
  if (lower.includes('summar') || lower.includes('weekly') || lower.includes('signal')) {
    return {
      briefing: PRESET_BRIEFINGS['Summarize weekly signals'],
      sources: [
        { label: 'TRD-1 · 42 records', route: 'trends' },
        { label: 'Opportunities (3 ready)', route: 'opportunities' },
      ],
    };
  }
  return {
    briefing: {
      id: `q-${Date.now()}`,
      prompt,
      timestamp: 'Just now',
      scope: 'Dec 15 – 21 vs Dec 8 – 14, 3 authorized sources',
      observations: [
        {
          text: 'Evaluated across 3 authorized sources with identical 14-day comparison windows (94% coverage).',
          metric: 'Verified scope',
          evidenceRef: 'Scope audit',
        },
        {
          text: 'Highest cross-source lift remains Compact 65W travel adapters (+6.0 pp across 29 independent threads).',
          metric: '+6.0 pp · Verified',
          evidenceRef: 'TRD-1',
        },
      ],
      hypotheses: [
        'Missing specification details in primary listing titles continue to drive repeatable pre-purchase questions.',
      ],
      proposedTests: [
        {
          action: 'Log a scoped listing revision decision with an assigned owner and 14-day review window.',
          ownerRole: 'Merchandising Lead',
          metric: 'Question share delta (pp)',
        },
      ],
      withheldNote: 'Claims relying on YouTube Product Reviews (expired Dec 14) were withheld.',
    },
    sources: [
      { label: 'Market Insights', route: 'trends' },
      { label: 'Integrations (10/11)', route: 'sources' },
    ],
  };
}

/* ================= AI ANALYST (1:1 Walbox AI Chatbot) ================= */
export const AiAnalystPage: React.FC<{
  onNavigate?: (route: RouteId) => void;
  onOpenNewDecision?: () => void;
  savedInsights?: SavedInsight[];
  onSaveInsight?: (insight: SavedInsight) => void;
}> = ({ onNavigate, onOpenNewDecision, savedInsights = [], onSaveInsight }) => {
  const [sessions, setSessions] = useState<ChatSession[]>(buildInitialSessions);
  const [activeSessionId, setActiveSessionId] = useState<string>('chat-weekly');
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedTurnIds, setSavedTurnIds] = useState<Record<string, boolean>>({});
  const savedRef = useRef<HTMLDivElement>(null);
  const reportsRef = useRef<HTMLDivElement>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'up' | 'down'>>({});

  const historyRef = useRef<HTMLDivElement>(null);
  const streamEndRef = useRef<HTMLDivElement>(null);

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
      if (savedRef.current && !savedRef.current.contains(e.target as Node)) {
        setSavedOpen(false);
      }
      if (reportsRef.current && !reportsRef.current.contains(e.target as Node)) {
        setReportsOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHistoryOpen(false);
        setSavedOpen(false);
        setReportsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeSession?.turns.length, thinking]);

  const sendMessage = (raw: string) => {
    const text = raw.trim();
    if (!text || thinking) return;

    const nowLabel = 'Just now';
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      time: nowLabel,
    };

    let targetId = activeSessionId;
    if (!activeSession) {
      const newId = `chat-${Date.now()}`;
      targetId = newId;
      const newSession: ChatSession = {
        id: newId,
        title: text.length > 42 ? text.slice(0, 42) + '…' : text,
        group: 'Today',
        time: 'Now',
        turns: [userTurn],
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newId);
    } else {
      setSessions((prev) =>
        prev.map((s) => (s.id === targetId ? { ...s, turns: [...s.turns, userTurn] } : s))
      );
    }

    setDraft('');
    setThinking(true);

    window.setTimeout(() => {
      const { briefing, sources } = generateAnalystReply(text);
      const aiTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        briefing,
        sources,
        time: 'Just now',
      };
      setSessions((prev) =>
        prev.map((s) => (s.id === targetId ? { ...s, turns: [...s.turns, aiTurn] } : s))
      );
      setThinking(false);
    }, 420);
  };

  const handleCopyBriefing = (turnId: string, b: AnalystBriefing) => {
    const summary = [
      `Observations: ${b.observations.map((o) => `${o.text} (${o.metric})`).join(' ')}`,
      `Hypotheses: ${b.hypotheses.join(' ')}`,
      `Proposed tests: ${b.proposedTests.map((t) => t.action).join(' ')}`,
    ].join('\n');
    navigator.clipboard?.writeText(summary).catch(() => {});
    setCopiedId(turnId);
    window.setTimeout(() => setCopiedId((cur) => (cur === turnId ? null : cur)), 1800);
  };

  const metricDotColor = (metric: string) =>
    metric.includes('Verified') || metric.includes('Clean') || metric.includes('coverage')
      ? 'var(--status-success)'
      : metric.includes('Concentrated') || metric.includes('warning') || metric.includes('thread')
      ? 'var(--status-warning)'
      : 'var(--project-violet)';

  const filteredHistory = sessions.filter((s) =>
    s.title.toLowerCase().includes(historySearch.trim().toLowerCase())
  );

  return (
    <section className="card nx-ai-shell">
      <h1 className="sr-only">AI Analyst</h1>

      {/* 1:1 Walbox AI Assistant Header with Nexora Mark */}
      <header className="row border-line flex-wrap border-b py-3.5 pl-6 pr-[18px] gap-3 shrink-0">
        <NexoraMark size={24} />

        <div className="mr-auto min-w-0">
          <h2 className="m-0 text-body font-medium text-fg truncate">
            {activeSession ? activeSession.title : 'New chat'}
          </h2>
          <p className="m-0 text-caption text-fg-2 truncate">
            Uses verified trends, SKUs, and decisions
          </p>
        </div>

        {/* 1-Click Executive Report Templates popover */}
        <div ref={reportsRef} className="relative">
          <button
            type="button"
            className="btn h-8 px-3 text-caption"
            aria-expanded={reportsOpen}
            onClick={() => {
              setReportsOpen((v) => !v);
              setSavedOpen(false);
              setHistoryOpen(false);
            }}
          >
            <FileText size={14} strokeWidth={1.7} />
            <span>Reports</span>
            <ChevronDown size={13} className="text-fg-2" />
          </button>

          {reportsOpen && (
            <div
              className="pop-panel absolute right-0 mt-1.5 rounded-2xl p-2"
              style={{ width: '320px', zIndex: 60 }}
            >
              <div
                className="text-micro uppercase tracking-[.04em] font-medium text-fg-3 px-2.5 pt-1.5 pb-2"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                Executive report templates
              </div>
              <div className="mt-1.5 flex flex-col gap-1">
                {EXECUTIVE_REPORT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setReportsOpen(false);
                      setActiveSessionId('');
                      window.setTimeout(() => sendMessage(tpl.prompt), 0);
                    }}
                    className="w-full rounded-xl border-0 bg-transparent px-2.5 py-2 text-left hover:bg-muted cursor-pointer flex flex-col gap-0.5 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-small font-medium text-fg">{tpl.title}</span>
                      <span className="text-micro rounded-full bg-subtle px-2 py-0.5 text-fg-3 border border-line-subtle">
                        {tpl.tag}
                      </span>
                    </div>
                    <span className="text-caption text-fg-2">{tpl.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Saved insights library popover */}
        <div ref={savedRef} className="relative">
          <button
            type="button"
            className="btn h-8 px-3 text-caption"
            aria-expanded={savedOpen}
            onClick={() => {
              setSavedOpen((v) => !v);
              setHistoryOpen(false);
            }}
          >
            <Bookmark size={14} strokeWidth={1.7} />
            <span>Saved ({savedInsights.length})</span>
          </button>

          {savedOpen && (
            <div
              className="pop-panel absolute right-0 mt-1.5 rounded-2xl p-3"
              style={{ width: '340px', zIndex: 60 }}
            >
              <div className="text-caption font-medium text-fg pb-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                Saved workspace insights
              </div>
              <div className="mt-2 flex flex-col gap-2 overflow-y-auto" style={{ maxHeight: '288px' }}>
                {savedInsights.map((ins) => (
                  <div key={ins.id} className="py-1.5 flex flex-col gap-0.5 text-caption">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-fg">{ins.title}</span>
                      <WalboxBadge tone="neutral">{ins.metric}</WalboxBadge>
                    </div>
                    <p className="m-0 text-fg-2">{ins.summary}</p>
                    <span className="text-micro text-fg-3">
                      {ins.createdBy}, {ins.createdAt}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 1:1 Walbox "Recent chats" history popover */}
        <div ref={historyRef} className="relative">
          <button
            type="button"
            className="btn h-8 px-3 text-caption"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <History size={14} strokeWidth={1.7} />
            <span>Recent chats</span>
            <ChevronDown size={13} className="text-fg-2" />
          </button>

          {historyOpen && (
            <div
              className="pop-panel history-panel absolute right-0 mt-1.5 rounded-2xl p-2"
              style={{ width: '320px' }}
            >
              <div className="flex items-center gap-2 rounded-lg px-2.5 h-8 bg-subtle border border-line-control mb-1.5">
                <Search size={13} className="text-fg-3 shrink-0" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search chats"
                  className="w-full min-w-0 border-0 bg-transparent text-caption text-fg placeholder:text-fg-3 outline-none"
                />
              </div>

              <div className="pop-list no-scrollbar overflow-y-auto" style={{ maxHeight: '320px' }}>
                {(['Today', 'Previous 7 days'] as const).map((grp) => {
                  const items = filteredHistory.filter((s) => s.group === grp);
                  if (items.length === 0) return null;
                  return (
                    <div key={grp} className="mb-1">
                      <h3 className="m-0 text-micro uppercase font-medium text-fg-3 tracking-[.04em] px-2.5 pt-2 pb-1">
                        {grp}
                      </h3>
                      {items.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setActiveSessionId(s.id);
                            setHistoryOpen(false);
                          }}
                          className={`pop-option w-full flex items-center gap-2 rounded-lg border-0 px-2.5 text-left text-small text-fg cursor-pointer ${
                            s.id === activeSessionId ? 'bg-muted font-medium' : 'bg-transparent hover:bg-muted'
                          }`}
                        >
                          <MessageSquare size={14} className="text-fg-3 shrink-0" />
                          <span className="truncate mr-auto">{s.title}</span>
                          <span className="text-caption text-fg-3 tabular-nums shrink-0">{s.time}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
                {filteredHistory.length === 0 && (
                  <p className="m-0 text-caption text-fg-2 px-2.5 py-4 text-center">
                    No matching chats
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="primary h-8 px-3 text-caption"
          onClick={() => {
            setActiveSessionId('');
            setDraft('');
          }}
        >
          <Plus size={14} strokeWidth={2} />
          <span>New chat</span>
        </button>
      </header>

      {/* Centered 752px Walbox Chatbot Column */}
      <div className="nx-ai-column">
        <div className="message-stream stack text-body no-scrollbar gap-[22px] flex-1 overflow-y-auto overscroll-contain pt-6 pb-4">
          {!activeSession ? (
            <div className="my-auto flex flex-col items-center text-center gap-3 py-8">
              <NexoraMark size={34} />
              <h3 className="m-0 text-card-title font-medium text-fg">
                Start with a question or report.
              </h3>
              <p className="m-0 text-small text-fg-2" style={{ maxWidth: '440px' }}>
                Ask about market trends, SKU rating drivers, or generate a 1-click executive report from verified workspace data.
              </p>

              {/* 1-Click Executive Report Templates (Mobbin ClickUp/Productboard × Walbox) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full pt-3 text-left">
                {EXECUTIVE_REPORT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => sendMessage(tpl.prompt)}
                    className="bg-surface hover:bg-subtle flex flex-col gap-1.5 text-left transition-colors cursor-pointer"
                    style={{
                      padding: '14px 16px',
                      borderRadius: '14px',
                      border: '1px solid var(--border-control)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="grid size-7 place-items-center rounded-lg bg-muted text-fg-2">
                        {tpl.icon === 'weekly' ? (
                          <BarChart3 size={14} strokeWidth={1.7} />
                        ) : tpl.icon === 'launch' ? (
                          <Target size={14} strokeWidth={1.7} />
                        ) : (
                          <Shield size={14} strokeWidth={1.7} />
                        )}
                      </span>
                      <span className="text-micro text-fg-3 font-medium">{tpl.tag}</span>
                    </div>
                    <div className="text-small font-medium text-fg mt-1">{tpl.title}</div>
                    <div className="text-caption text-fg-2" style={{ lineHeight: '18px' }}>
                      {tpl.subtitle}
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {Object.keys(PRESET_BRIEFINGS).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => sendMessage(key)}
                    className="nx-prompt-chip"
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeSession.turns.map((turn) =>
                turn.role === 'user' ? (
                  <p
                    key={turn.id}
                    className="m-0 bg-muted ml-auto rounded-2xl py-2.5 px-3.5 text-body text-fg"
                    style={{ maxWidth: 'min(88%, 468px)', borderBottomRightRadius: '4px' }}
                  >
                    {turn.text}
                  </p>
                ) : turn.briefing ? (
                  <div key={turn.id} className="row !items-start gap-3">
                    <NexoraMark size={22} className="mt-0.5" />

                    <div className="stack gap-3.5 min-w-0 flex-1">
                      <p className="m-0 text-body text-fg" style={{ lineHeight: '22px' }}>
                        Analyzed across{' '}
                        <span className="font-medium">{turn.briefing.scope.replace(' · ', ', ')}</span>. Here are the computed observations, hypotheses to verify, and proposed tests.
                      </p>

                      {/* 1:1 Walbox embedded observations table card */}
                      <div className="card text-small overflow-hidden">
                        <div className="bg-subtle text-caption text-fg-2 flex justify-between border-b border-line px-3.5 py-2.5 font-medium">
                          <span>Computed observations</span>
                          <span>Evidence</span>
                        </div>
                        {turn.briefing.observations.map((obs, idx) => (
                          <div
                            key={idx}
                            className="divide-row gap-3 py-2.5 px-3.5"
                            style={{ alignItems: 'flex-start' }}
                          >
                            <WalboxStatusPill
                              label={obs.metric}
                              dotColor={metricDotColor(obs.metric)}
                            />
                            <span className="min-w-0 flex-1 text-small text-fg" style={{ lineHeight: '19px' }}>
                              {obs.text}
                            </span>
                            <span className="text-caption text-fg-3 tabular-nums shrink-0">
                              {obs.evidenceRef.split(' · ')[0]}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Hypotheses */}
                      <div className="stack gap-1.5">
                        <h3 className="m-0 text-body font-medium text-fg">Hypotheses to verify</h3>
                        {turn.briefing.hypotheses.map((h, idx) => (
                          <p
                            key={idx}
                            className="m-0 flex items-start gap-2.5 text-small text-fg-2"
                            style={{ lineHeight: '19px' }}
                          >
                            <span
                              className="size-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: 'var(--status-warning)', marginTop: '7px' }}
                            />
                            <span>{h}</span>
                          </p>
                        ))}
                      </div>

                      {/* Proposed tests (1:1 Walbox numbered plan) */}
                      <div className="stack gap-2">
                        <h3 className="m-0 text-body font-medium text-fg">Proposed tests</h3>
                        {turn.briefing.proposedTests.map((t, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2.5 text-small text-fg-2"
                            style={{ lineHeight: '19px' }}
                          >
                            <WalboxBadge tone="neutral" className="tabular-nums mt-0.5">
                              {idx + 1}
                            </WalboxBadge>
                            <div className="min-w-0 flex-1">
                              <span className="text-fg">{t.action}</span>{' '}
                              <span className="text-caption text-fg-3">
                                ({t.ownerRole}, {t.metric})
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {turn.briefing.withheldNote && (
                        <div className="flex items-center gap-2 text-caption text-fg-2">
                          <AlertTriangle size={13} className="shrink-0" style={{ color: 'var(--status-warning)' }} />
                          <span>{turn.briefing.withheldNote}</span>
                        </div>
                      )}

                      {/* 1:1 Walbox Action Row under AI reply */}
                      <div className="row gap-2 flex-wrap">
                        <button
                          type="button"
                          className="primary text-caption"
                          style={{ height: '30px', paddingInline: '12px' }}
                          onClick={() => onOpenNewDecision?.()}
                        >
                          <Plus size={13} strokeWidth={2} />
                          <span>Log test decision</span>
                        </button>
                        <button
                          type="button"
                          className="btn text-caption"
                          style={{ height: '30px', paddingInline: '12px' }}
                          onClick={() => {
                            const b = turn.briefing!;
                            const md = [
                              `# ${b.prompt}`,
                              `Scope: ${b.scope}`,
                              '',
                              '## Computed Observations',
                              ...b.observations.map((o) => `- **${o.metric}** (${o.evidenceRef}): ${o.text}`),
                              '',
                              '## Hypotheses to Verify',
                              ...b.hypotheses.map((h) => `- ${h}`),
                              '',
                              '## Proposed Tests',
                              ...b.proposedTests.map((t, i) => `${i + 1}. ${t.action} (${t.ownerRole} — ${t.metric})`),
                            ].join('\n');
                            const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `nexora-report-${b.id}.md`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                        >
                          <Download size={13} strokeWidth={1.7} />
                          <span>Export .md</span>
                        </button>
                        <button
                          type="button"
                          className="btn text-caption"
                          style={{ height: '30px', paddingInline: '12px' }}
                          onClick={() => onNavigate?.('opportunities')}
                        >
                          Open opportunities
                        </button>
                        <button
                          type="button"
                          className="btn text-caption"
                          style={{ height: '30px', paddingInline: '12px' }}
                          onClick={() => handleCopyBriefing(turn.id, turn.briefing!)}
                        >
                          {copiedId === turn.id ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedId === turn.id ? 'Copied' : 'Copy summary'}</span>
                        </button>
                      </div>

                      {/* 1:1 Walbox Sources Row */}
                      {turn.sources && turn.sources.length > 0 && (
                        <div className="row text-caption text-fg-2 flex-wrap gap-1.5">
                          <span className="mr-0.5">Sources</span>
                          {turn.sources.map((src) => (
                            <button
                              key={src.label}
                              type="button"
                              onClick={() => onNavigate?.(src.route)}
                              className="btn text-micro"
                              style={{ height: '24px', paddingInline: '8px', gap: '4px' }}
                            >
                              <FileText size={11} />
                              <span>{src.label}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Subtle Copy / Save / Feedback icons (1:1 Walbox) */}
                      <div className="row gap-1 text-fg-3">
                        <button
                          type="button"
                          aria-label="Copy response"
                          onClick={() => handleCopyBriefing(turn.id, turn.briefing!)}
                          className="border-0 bg-transparent p-1.5 text-fg-3 hover:text-fg cursor-pointer rounded-lg"
                        >
                          {copiedId === turn.id ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                        {onSaveInsight && (
                          <button
                            type="button"
                            aria-label="Save insight to workspace"
                            onClick={() => {
                              const firstObs = turn.briefing!.observations[0];
                              onSaveInsight({
                                id: `sins-${Date.now()}`,
                                title: turn.briefing!.prompt,
                                summary: firstObs?.text ?? turn.briefing!.hypotheses[0] ?? 'Saved briefing',
                                metric: firstObs?.metric ?? 'Verified',
                                createdBy: 'Elena Vance',
                                createdAt: 'Just now',
                                runId: 'run-241',
                              });
                              setSavedTurnIds((prev) => ({ ...prev, [turn.id]: true }));
                            }}
                            className={`border-0 bg-transparent p-1.5 cursor-pointer rounded-lg ${
                              savedTurnIds[turn.id] ? 'text-fg' : 'text-fg-3 hover:text-fg'
                            }`}
                          >
                            <Bookmark size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label="Helpful response"
                          onClick={() => setFeedbackMap((prev) => ({ ...prev, [turn.id]: 'up' }))}
                          className={`border-0 bg-transparent p-1.5 cursor-pointer rounded-lg ${
                            feedbackMap[turn.id] === 'up' ? 'text-fg' : 'text-fg-3 hover:text-fg'
                          }`}
                        >
                          <ThumbsUp size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label="Unhelpful response"
                          onClick={() => setFeedbackMap((prev) => ({ ...prev, [turn.id]: 'down' }))}
                          className={`border-0 bg-transparent p-1.5 cursor-pointer rounded-lg ${
                            feedbackMap[turn.id] === 'down' ? 'text-fg' : 'text-fg-3 hover:text-fg'
                          }`}
                        >
                          <ThumbsDown size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null
              )}

              {thinking && (
                <div className="row !items-center gap-3 text-small text-fg-2">
                  <span
                    className="grid shrink-0 place-items-center rounded-full bg-inverse text-fg-inverse"
                    style={{ width: '28px', height: '28px' }}
                  >
                    <Sparkles size={14} strokeWidth={1.8} />
                  </span>
                  <span>Checking authorized workspace streams…</span>
                </div>
              )}

              <div ref={streamEndRef} />
            </>
          )}
        </div>

        {/* 1:1 Walbox Multi-Line Chat Composer (se) */}
        <form
          data-assistant="true"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(draft);
          }}
          className="chat-input card stack gap-3 shrink-0"
          style={{
            borderRadius: '20px',
            padding: '14px 10px 10px 18px',
            boxShadow: 'var(--shadow-composer)',
          }}
        >
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                sendMessage(draft);
              }
            }}
            placeholder="Ask Nexora Analyst anything…"
            className="w-full min-w-0 resize-none border-0 bg-transparent text-body text-fg placeholder:text-fg-3 outline-none"
          />

          <div className="row flex-wrap gap-1.5">
            <label
              className="icon-btn cursor-pointer"
              style={{ width: '32px', height: '32px' }}
              title="Attach source context"
            >
              <input
                type="file"
                className="sr-only"
                aria-label="Attach context file"
                onChange={(e) => {
                  const name = e.target.files?.[0]?.name;
                  if (name) setDraft((prev) => (prev ? `${prev} ${name}` : `Analyze ${name}`));
                }}
              />
              <Paperclip size={14} strokeWidth={1.7} />
            </label>

            {[
              { label: 'Summarize', query: 'Summarize weekly signals' },
              { label: 'Check concentration', query: 'Audit concentrated trends' },
              { label: 'Pending decisions', query: 'Review pending decisions' },
            ].map((chip, idx) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => sendMessage(chip.query)}
                className={`btn h-8 px-3 py-0 text-caption ${idx > 0 ? 'hidden sm:inline-flex' : ''}`}
              >
                {chip.label}
              </button>
            ))}

            <button
              type="submit"
              disabled={!draft.trim() || thinking}
              className="nx-send-btn ml-auto"
              aria-label="Send message"
            >
              <ArrowUp size={15} strokeWidth={2} />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};

/* ================= AUDIENCE SEGMENTS ================= */
type SegmentFilterTab = 'all' | 'verified' | 'needs-only';

export const SegmentsPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [tab, setTab] = useState<SegmentFilterTab>('all');
  const [drawerId, setDrawerId] = useState<string | null>(null);

  useEffect(() => {
    if (!drawerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerId]);

  const totalEvidence = useMemo(
    () => AUDIENCE_SEGMENTS.reduce((sum, s) => sum + s.uniqueEvidenceCount, 0),
    []
  );

  const counts = useMemo(() => {
    const verified = AUDIENCE_SEGMENTS.filter((s) => s.repeatPurchaseAvailable).length;
    const needsOnly = AUDIENCE_SEGMENTS.filter((s) => !s.repeatPurchaseAvailable).length;
    return { all: AUDIENCE_SEGMENTS.length, verified, needsOnly };
  }, []);

  const filtered = useMemo(() => {
    return AUDIENCE_SEGMENTS.filter((seg) => {
      if (tab === 'verified') return seg.repeatPurchaseAvailable;
      if (tab === 'needs-only') return !seg.repeatPurchaseAvailable;
      return true;
    });
  }, [tab]);

  const activeSeg = useMemo(
    () => (drawerId ? AUDIENCE_SEGMENTS.find((s) => s.id === drawerId) ?? null : null),
    [drawerId]
  );

  const segmentsTable = useTableSortFilter(
    filtered,
    useMemo(
      () => ({
        segment: {
          sortBy: (s: (typeof AUDIENCE_SEGMENTS)[number]) => s.name,
          filterBy: (s: (typeof AUDIENCE_SEGMENTS)[number]) => `${s.name} ${s.statedNeed}`,
          filterMode: 'text' as const,
        },
        category: {
          sortBy: (s: (typeof AUDIENCE_SEGMENTS)[number]) => s.topCategory,
          filterBy: (s: (typeof AUDIENCE_SEGMENTS)[number]) => s.topCategory,
          filterMode: 'select' as const,
        },
        evidence: { sortBy: (s: (typeof AUDIENCE_SEGMENTS)[number]) => s.uniqueEvidenceCount },
        repeat: { sortBy: (s: (typeof AUDIENCE_SEGMENTS)[number]) => s.repeatRatePct ?? -1 },
        basis: {
          sortBy: (s: (typeof AUDIENCE_SEGMENTS)[number]) =>
            s.repeatPurchaseAvailable ? 'Verified IDs' : 'Needs only',
          filterBy: (s: (typeof AUDIENCE_SEGMENTS)[number]) =>
            s.repeatPurchaseAvailable ? 'Verified IDs' : 'Needs only',
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const segmentsPage = usePagination(segmentsTable.rows, 8);

  return (
    <div className="flex flex-col gap-5 flex-1">
      {!embedded && (
        <div>
          <h1 className="text-display font-semibold m-0 text-fg">
            Audience Segments
          </h1>
          <p className="m-0 mt-1 text-small text-fg-2">
            Built from stated customer needs and usage contexts within verified identity boundaries.
          </p>
        </div>
      )}

      {/* Filter bar: pills when embedded inside Market Insights to avoid double underline tabs */}
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <WalboxTabBar<SegmentFilterTab>
            pills
            ariaLabel="Audience segment filter"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'all', label: 'All segments', count: counts.all },
              { id: 'verified', label: 'Verified IDs', count: counts.verified },
              { id: 'needs-only', label: 'Needs only', count: counts.needsOnly },
            ]}
          />
          <span className="text-caption text-fg-3">
            Built from stated customer needs within verified identity boundaries.
          </span>
        </div>
      ) : (
        <div
          className="flex flex-wrap items-center justify-between gap-3"
          style={{ borderBottom: '1px solid var(--border-default)' }}
        >
          <div style={{ marginBottom: '-1px' }}>
            <WalboxTabBar<SegmentFilterTab>
              ariaLabel="Audience segment views"
              value={tab}
              onChange={setTab}
              items={[
                { id: 'all', label: 'All segments', count: counts.all },
                { id: 'verified', label: 'Verified IDs', count: counts.verified },
                { id: 'needs-only', label: 'Needs only', count: counts.needsOnly },
              ]}
            />
          </div>
        </div>
      )}

      {/* Full-width Segments table */}
      <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
        <div className="nx-table-wrap">
          <table className="nx-table nx-cat-table">
            <thead>
              <tr>
                <WalboxTh
                  label="Segment"
                  sortable
                  sortDir={segmentsTable.sortKey === 'segment' ? segmentsTable.sortDir : null}
                  onSort={() => segmentsTable.toggleSort('segment')}
                  filterMode="text"
                  filterValue={segmentsTable.filters.segment ?? ''}
                  onFilterChange={(v) => segmentsTable.setFilter('segment', v)}
                />
                <WalboxTh
                  label="Top category"
                  sortable
                  sortDir={segmentsTable.sortKey === 'category' ? segmentsTable.sortDir : null}
                  onSort={() => segmentsTable.toggleSort('category')}
                  filterMode="select"
                  filterValue={segmentsTable.filters.category ?? ''}
                  filterOptions={segmentsTable.getOptions('category')}
                  onFilterChange={(v) => segmentsTable.setFilter('category', v)}
                />
                <WalboxTh
                  label="Evidence"
                  sortable
                  sortDir={segmentsTable.sortKey === 'evidence' ? segmentsTable.sortDir : null}
                  onSort={() => segmentsTable.toggleSort('evidence')}
                />
                <WalboxTh
                  label="Repeat purchase"
                  sortable
                  sortDir={segmentsTable.sortKey === 'repeat' ? segmentsTable.sortDir : null}
                  onSort={() => segmentsTable.toggleSort('repeat')}
                />
                <WalboxTh
                  label="Identity basis"
                  sortable
                  sortDir={segmentsTable.sortKey === 'basis' ? segmentsTable.sortDir : null}
                  onSort={() => segmentsTable.toggleSort('basis')}
                  filterMode="select"
                  filterValue={segmentsTable.filters.basis ?? ''}
                  filterOptions={segmentsTable.getOptions('basis')}
                  onFilterChange={(v) => segmentsTable.setFilter('basis', v)}
                />
                <th aria-label="Open details" style={{ width: '40px' }} />
              </tr>
            </thead>
            <tbody>
              {segmentsPage.pageItems.map((seg) => {
                const sharePct = totalEvidence > 0 ? Math.round((seg.uniqueEvidenceCount / totalEvidence) * 100) : 0;
                const isOpen = drawerId === seg.id;
                return (
                  <tr
                    key={seg.id}
                    className="nx-cat-row"
                    data-selected={isOpen ? 'true' : undefined}
                    onClick={() => setDrawerId(seg.id)}
                  >
                    <td style={{ maxWidth: '340px' }}>
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="nx-cat-icon">
                          <Users size={16} strokeWidth={1.7} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-small font-medium text-fg truncate">
                            {seg.name}
                          </div>
                          <div className="text-caption text-fg-3 mt-0.5 truncate">
                            {seg.statedNeed}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="text-small text-fg-2">{seg.topCategory}</span>
                    </td>
                    <td className="whitespace-nowrap tnum">
                      <div className="text-small font-medium text-fg">
                        {seg.uniqueEvidenceCount}{' '}
                        <span className="text-caption font-normal text-fg-3">records</span>
                      </div>
                      <div className="mt-1" style={{ width: '72px' }}>
                        <div className="nx-eval-track" style={{ height: '4px' }}>
                          <div
                            className="nx-eval-current"
                            style={{
                              width: `${sharePct}%`,
                              backgroundColor: 'var(--text-primary)',
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap tnum">
                      {seg.repeatPurchaseAvailable && seg.repeatRatePct !== null ? (
                        <span className="text-small font-medium text-fg-success">
                          {seg.repeatRatePct}%
                        </span>
                      ) : (
                        <span className="text-caption text-fg-3">Needs only</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <WalboxStatusPill
                        label={seg.repeatPurchaseAvailable ? 'Verified IDs' : 'Needs only'}
                        dotColor={
                          seg.repeatPurchaseAvailable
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
              })}
            </tbody>
          </table>
        </div>

        <WalboxPagination
          page={segmentsPage.page}
          totalPages={segmentsPage.totalPages}
          totalItems={segmentsPage.totalItems}
          pageSize={segmentsPage.pageSize}
          onPageChange={segmentsPage.setPage}
          onPageSizeChange={segmentsPage.setPageSize}
          itemLabel="segments"
        />
      </section>

      {/* Slide-over Segment Detail Drawer */}
      {activeSeg && (
        <div
          className="nx-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeSeg.name} segment details`}
          onClick={() => setDrawerId(null)}
        >
          <aside className="nx-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Header */}
            <div
              className="flex items-center justify-between gap-3 px-6 py-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <WalboxStatusPill
                label={activeSeg.repeatPurchaseAvailable ? 'Verified IDs' : 'Needs only'}
                dotColor={
                  activeSeg.repeatPurchaseAvailable
                    ? 'var(--status-success)'
                    : 'var(--text-tertiary)'
                }
              />
              <button
                type="button"
                className="btn nx-icon-btn"
                aria-label="Close segment details"
                onClick={() => setDrawerId(null)}
              >
                <X size={15} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <span className="nx-cat-icon" style={{ width: '40px', height: '40px' }}>
                  <Users size={18} strokeWidth={1.7} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-heading font-semibold text-fg m-0">
                    {activeSeg.name}
                  </h2>
                  <p className="text-small text-fg-2 m-0 mt-1">
                    {activeSeg.topCategory}
                  </p>
                </div>
              </div>

              {/* Clean 2-column metric strip (grouped with space, no nested grey boxes) */}
              <div
                className="grid grid-cols-2 gap-4 pt-4 tnum"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <div className="flex flex-col gap-1">
                  <span className="text-caption text-fg-3">Unique evidence</span>
                  <span className="text-display font-semibold text-fg">
                    {activeSeg.uniqueEvidenceCount}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-caption text-fg-3">Repeat purchase</span>
                  {activeSeg.repeatPurchaseAvailable && activeSeg.repeatRatePct !== null ? (
                    <span className="text-display font-semibold text-fg-success">
                      {activeSeg.repeatRatePct}%
                    </span>
                  ) : (
                    <span className="text-heading font-medium text-fg-3 mt-1">
                      Unavailable
                    </span>
                  )}
                </div>
              </div>

              {/* Structured property list */}
              <div
                className="flex flex-col pt-4"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">Need</span>
                  <span className="text-fg">{activeSeg.statedNeed}</span>
                </div>
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">Context</span>
                  <span className="text-fg-2">{activeSeg.usageContext}</span>
                </div>
                <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                  <span className="nx-prop-label">Identity</span>
                  <span className="text-fg-2">{activeSeg.identityBasis}</span>
                </div>
              </div>

              {/* Linked evidence records */}
              <div
                className="flex flex-col gap-2 pt-4"
                style={{ borderTop: '1px solid var(--border-default)' }}
              >
                <span className="text-caption font-medium text-fg">Linked evidence</span>
                <div className="flex flex-wrap gap-2">
                  {activeSeg.sharedEvidenceIds.map((evdId) => (
                    <WalboxBadge key={evdId} tone="neutral" className="tnum">
                      {evdId}
                    </WalboxBadge>
                  ))}
                </div>
                <p className="m-0 mt-1 text-caption text-fg-3">
                  Derived strictly from stated customer needs and usage contexts without sensitive attribute inference.
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

/* ================= METRICS & READINESS ================= */
export const MetricsPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { northStar, executionRate, responseMetrics, funnel } = WORKSPACE_METRICS;
  const endToEndPct = funnel[0]?.count
    ? ((funnel[funnel.length - 1].count / funnel[0].count) * 100).toFixed(1)
    : '0.0';

  const guardrails = [
    {
      label: 'First response SLA under 20m',
      detail: `${responseMetrics.medianMinutes}m median (${responseMetrics.baselineDeltaPct}% vs baseline)`,
      status: 'Met',
      dotColor: 'var(--status-success)',
    },
    {
      label: `Decision execution at ${executionRate.thresholdPct}%+`,
      detail: `${executionRate.pct}% current (${executionRate.executed} of ${executionRate.approved} on time)`,
      status: 'In progress',
      dotColor: 'var(--status-warning)',
    },
    {
      label: 'H56 cohort maturity window',
      detail: 'Day 40 of 95, isolated test fixtures excluded',
      status: northStar.cohortStatus,
      dotColor: 'var(--status-warning)',
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {!embedded && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-display font-semibold m-0 text-fg">
              Metrics & Launch Readiness
            </h1>
            <p className="m-0 mt-1 text-small text-fg-2">
              Production cohort tracking across workspace activation, decision execution, and response SLA.
            </p>
          </div>
          <WalboxStatusPill
            label={`${northStar.cohortStatus} cohort`}
            dotColor="var(--status-warning)"
          />
        </div>
      )}

      {/* Top Row: 3 balanced Walbox KPI cards */}
      <div className="nx-row-3">
        <section className="card flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="nx-section-icon">
                <Target size={16} strokeWidth={1.7} />
              </span>
              <span className="text-small font-medium text-fg truncate">North Star Metric</span>
            </div>
            <WalboxStatusPill label={northStar.cohortStatus} dotColor="var(--status-warning)" />
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-kpi font-semibold tnum leading-none text-fg">
              {northStar.numerator}/{northStar.denominator}
            </span>
            <span className="text-small text-fg-2 mt-1">{northStar.label}</span>
          </div>

          <div
            className="mt-auto pt-3 text-caption text-fg-3"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            {northStar.maturityNote}
          </div>
        </section>

        <section className="card flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="nx-section-icon">
                <CheckCircle2 size={16} strokeWidth={1.7} />
              </span>
              <span className="text-small font-medium text-fg truncate">Decision Execution</span>
            </div>
            <WalboxStatusPill
              label={`Target ${executionRate.thresholdPct}%`}
              dotColor="var(--status-warning)"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-kpi font-semibold tnum leading-none text-fg">
              {executionRate.pct}%
            </span>
            <div className="nx-eval-track" style={{ height: '6px' }}>
              <div
                className="nx-eval-current"
                style={{
                  width: `${executionRate.pct}%`,
                  backgroundColor: 'var(--text-primary)',
                }}
              />
            </div>
          </div>

          <div
            className="mt-auto pt-3 text-caption text-fg-3 tnum"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            {executionRate.executed} of {executionRate.approved} approved decisions executed on time
          </div>
        </section>

        <section className="card flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="nx-section-icon">
                <Clock size={16} strokeWidth={1.7} />
              </span>
              <span className="text-small font-medium text-fg truncate">First Response SLA</span>
            </div>
            <WalboxStatusPill
              label={`${responseMetrics.baselineDeltaPct}% vs baseline`}
              dotColor="var(--status-success)"
            />
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-kpi font-semibold tnum leading-none text-fg">
              {responseMetrics.medianMinutes}m
            </span>
            <span className="text-small text-fg-2 mt-1">Median time to first human reply</span>
          </div>

          <div
            className="mt-auto pt-3 text-caption text-fg-3 tnum"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            Unanswered over 24h: <span className="font-medium text-fg">{responseMetrics.unansweredOver24hPct}%</span> ({responseMetrics.unansweredTrend})
          </div>
        </section>
      </div>

      {/* Bottom Row: Horizontal Funnel + Readiness Guardrails */}
      <div className="nx-row-asym">
        <section className="card flex flex-col gap-5 p-5">
          <WalboxSectionHeader
            icon={BarChart3}
            title="Acquisition & Activation Funnel"
            meta={`${endToEndPct}% end-to-end`}
          />

          <div className="flex flex-col gap-3 tnum">
            {funnel.map((step, idx) => {
              const ofInvited = Math.round((step.count / funnel[0].count) * 100);
              const prevCount = idx > 0 ? funnel[idx - 1].count : step.count;
              const stepConv = idx > 0 && prevCount > 0 ? Math.round((step.count / prevCount) * 100) : null;
              return (
                <div
                  key={step.stage}
                  className="flex items-center gap-4 py-1"
                >
                  <div className="flex items-center gap-2 shrink-0" style={{ width: '150px' }}>
                    <span className="text-caption text-fg-3" style={{ width: '16px' }}>
                      {idx + 1}.
                    </span>
                    <span className="text-small font-medium text-fg truncate">{step.stage}</span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="nx-eval-track" style={{ height: '10px' }}>
                      <div
                        className="nx-eval-current"
                        style={{
                          width: `${ofInvited}%`,
                          backgroundColor: 'var(--bg-inverse)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-baseline justify-end gap-3 shrink-0" style={{ width: '148px' }}>
                    <span className="text-small font-semibold text-fg">{step.count}</span>
                    <span className="text-caption text-fg-2" style={{ width: '38px', textAlign: 'end' }}>
                      {ofInvited}%
                    </span>
                    <span className="text-caption text-fg-3" style={{ width: '48px', textAlign: 'end' }}>
                      {stepConv !== null ? `${stepConv}% step` : 'Start'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card flex flex-col gap-4 p-5">
          <WalboxSectionHeader
            icon={Shield}
            title="Readiness Guardrails"
            meta="1 of 3 met"
          />

          <div className="flex flex-col">
            {guardrails.map((item, idx) => (
              <div
                key={item.label}
                className="flex items-start justify-between gap-3 py-3"
                style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-small font-medium text-fg">{item.label}</div>
                  <div className="text-caption text-fg-3 mt-0.5">{item.detail}</div>
                </div>
                <WalboxStatusPill label={item.status} dotColor={item.dotColor} />
              </div>
            ))}
          </div>

          <div
            className="mt-auto pt-3 text-caption text-fg-3"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            Zero denominators display Unavailable; immature cohorts carry Provisional labels.
          </div>
        </section>
      </div>
    </div>
  );
};

/* ================= SETTINGS & ACCESS ================= */
interface SettingsPageProps {
  activeWorkspace: WorkspaceSummary;
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
  invoices: BillingInvoice[];
  focus?: NavFocus | null;
  onInviteMember: (email: string, role: 'owner' | 'member', taskOnly: boolean) => void;
  onCancelInvitation: (id: string) => void;
  onToggleMemberActive: (id: string) => void;
  onToggleMemberExport: (id: string) => void;
  onToggleStoreGrant: (memberId: string, store: string) => void;
  onSelectPlanCheckout: (planId: BillingPlanId) => void;
  onPayInvoice: (invoiceId: string) => void;
  onOpenCreateWorkspace: () => void;
}

type SettingsTab = 'access' | 'billing' | 'workspace' | 'metrics';

const QUOTA_LABELS: { key: keyof typeof WORKSPACE_QUOTA_USAGE; label: string }[] = [
  { key: 'brands', label: 'Brands' },
  { key: 'products', label: 'Products' },
  { key: 'stores', label: 'Stores' },
  { key: 'monitoring_terms', label: 'Monitoring terms' },
  { key: 'social_accounts', label: 'Social accounts' },
  { key: 'competitors', label: 'Competitors' },
  { key: 'competitor_products', label: 'Competitor products' },
  { key: 'members', label: 'Team members' },
  { key: 'analysis_runs', label: 'Live stream pipelines' },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  activeWorkspace,
  members,
  invitations,
  invoices,
  focus,
  onInviteMember,
  onCancelInvitation,
  onToggleMemberActive,
  onToggleMemberExport,
  onToggleStoreGrant,
  onSelectPlanCheckout,
  onPayInvoice,
  onOpenCreateWorkspace,
}) => {
  const [tab, setTab] = useState<SettingsTab>('access');

  useEffect(() => {
    if (
      focus?.tab === 'access' ||
      focus?.tab === 'billing' ||
      focus?.tab === 'workspace' ||
      focus?.tab === 'metrics'
    ) {
      setTab(focus.tab);
    }
  }, [focus]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'owner' | 'member'>('member');
  const [inviteTaskOnly, setInviteTaskOnly] = useState(false);
  const [dokuInvoiceId, setDokuInvoiceId] = useState<string | null>(null);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [accessSubView, setAccessSubView] = useState<'members' | 'invites'>('members');
  const [wsNameDraft, setWsNameDraft] = useState(activeWorkspace.name);
  const [wsTimezoneDraft, setWsTimezoneDraft] = useState(activeWorkspace.timezone);
  const [wsSavedAt, setWsSavedAt] = useState<string | null>(null);
  const [wsPermissions, setWsPermissions] = useState<{
    invite: 'Owners only' | 'All members';
    exports: 'Owners only' | 'Approved members';
    decisions: 'Owners only' | 'All members';
  }>({
    invite: 'Owners only',
    exports: 'Approved members',
    decisions: 'All members',
  });

  useEffect(() => {
    setWsNameDraft(activeWorkspace.name);
    setWsTimezoneDraft(activeWorkspace.timezone);
    setWsSavedAt(null);
  }, [activeWorkspace.id, activeWorkspace.name, activeWorkspace.timezone]);

  const activePlan = useMemo(
    () => BILLING_PLANS.find((p) => p.id === activeWorkspace.planId) ?? BILLING_PLANS[1],
    [activeWorkspace.planId]
  );

  const activeDokuInvoice = useMemo(
    () => (dokuInvoiceId ? invoices.find((inv) => inv.id === dokuInvoiceId) ?? null : null),
    [dokuInvoiceId, invoices]
  );

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inviteEmail.trim();
    if (!trimmed) return;
    onInviteMember(trimmed, inviteRole, inviteTaskOnly);
    setInviteEmail('');
    setInviteRole('member');
    setInviteTaskOnly(false);
    setInviteOpen(false);
  };

  const membersTable = useTableSortFilter(
    members,
    useMemo(
      () => ({
        member: {
          sortBy: (m: WorkspaceMember) => m.name,
          filterBy: (m: WorkspaceMember) => `${m.name} ${m.email}`,
          filterMode: 'text' as const,
        },
        role: {
          sortBy: (m: WorkspaceMember) => m.role,
          filterBy: (m: WorkspaceMember) => m.role,
          filterMode: 'select' as const,
        },
        exports: {
          sortBy: (m: WorkspaceMember) => (m.exportAllowed ? 'Allowed' : 'Restricted'),
          filterBy: (m: WorkspaceMember) => (m.exportAllowed ? 'Allowed' : 'Restricted'),
          filterMode: 'select' as const,
        },
        access: {
          sortBy: (m: WorkspaceMember) => (m.active ? 'Active' : 'Revoked'),
          filterBy: (m: WorkspaceMember) => (m.active ? 'Active' : 'Revoked'),
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const invoicesTable = useTableSortFilter(
    invoices,
    useMemo(
      () => ({
        code: {
          sortBy: (i: BillingInvoice) => i.code,
          filterBy: (i: BillingInvoice) => `${i.code} ${i.planId}`,
          filterMode: 'text' as const,
        },
        period: { sortBy: (i: BillingInvoice) => i.period },
        amount: { sortBy: (i: BillingInvoice) => i.amountIdr },
        status: {
          sortBy: (i: BillingInvoice) => i.status,
          filterBy: (i: BillingInvoice) => i.status,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );

  const membersPage = usePagination(membersTable.rows, 8);
  const invoicesPage = usePagination(invoicesTable.rows, 5);

  const openInvoiceCount = invoices.filter((i) => i.status === 'open').length;

  const settingsNavItems: {
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    badge?: number;
  }[] = [
    { id: 'access', label: 'Members & access', icon: Users, badge: members.length },
    { id: 'billing', label: 'Billing & DOKU', icon: CreditCard, badge: openInvoiceCount || undefined },
    { id: 'workspace', label: 'Workspace', icon: Settings },
    { id: 'metrics', label: 'Readiness metrics', icon: BarChart3 },
  ];

  const getInitials = (name: string) =>
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');

  return (
    <div className="flex flex-col gap-5 flex-1">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-display font-semibold m-0 text-fg">
            Settings
          </h1>
          <p className="m-0 mt-1 text-small text-fg-2">
            Manage team access, store permissions, workspace preferences, and billing.
          </p>
        </div>
        {tab === 'access' && (
          <button type="button" className="primary" onClick={() => setInviteOpen(true)}>
            <Plus size={15} />
            <span>Invite member</span>
          </button>
        )}
        {tab === 'billing' && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn" onClick={() => setQuotaModalOpen(true)}>
              <span>Plan quotas</span>
            </button>
            <button type="button" className="primary" onClick={() => setPlanModalOpen(true)}>
              <CreditCard size={15} />
              <span>Change plan</span>
            </button>
          </div>
        )}
        {tab === 'workspace' && (
          <button type="button" className="btn" onClick={onOpenCreateWorkspace}>
            <Plus size={15} />
            <span>New workspace</span>
          </button>
        )}
      </div>

      {/* 1:1 Walbox 2-Column Settings Shell (232px Left Sticky Rail + Right Content Stack) */}
      <div className="grid gap-5 lg:grid-cols-[232px_minmax(0,1fr)] items-start flex-1">
        <nav
          aria-label="Workspace settings"
          className="card flex self-start overflow-x-auto no-scrollbar lg:flex-col lg:sticky"
          style={{ padding: '8px', gap: '2px', top: '20px' }}
        >
          {settingsNavItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`relative isolate flex items-center gap-2.5 whitespace-nowrap rounded-[10px] border-0 bg-transparent px-3 py-2 text-left text-small transition-colors cursor-pointer ${
                  active ? 'font-medium text-fg' : 'text-fg-2 hover:bg-muted hover:text-fg'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-subnav"
                    transition={{ type: 'spring', stiffness: 460, damping: 38 }}
                    className="absolute inset-0 -z-10 rounded-[10px] bg-muted"
                  />
                )}
                <Icon size={16} strokeWidth={active ? 1.85 : 1.55} />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge !== undefined && (
                  <span className="text-micro tnum rounded-full bg-surface px-2 py-0.5 text-fg-2 border border-line-subtle">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col gap-4 min-w-0">
          {/* TAB 1: MEMBERS, STORE GRANTS & PENDING INVITES */}
          {tab === 'access' && (
            <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
              <div
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2">
                  <WalboxTabBar<'members' | 'invites'>
                    pills
                    ariaLabel="Member directory views"
                    value={accessSubView}
                    onChange={setAccessSubView}
                    items={[
                      { id: 'members', label: 'Active members', count: members.length },
                      { id: 'invites', label: 'Pending invites', count: invitations.length },
                    ]}
                  />
                </div>
                <span className="text-caption text-fg-3 tnum">
                  {members.filter((m) => m.active).length} of {activePlan.limits.members} seats used
                </span>
              </div>

              {accessSubView === 'members' ? (
                <>
                  <div className="nx-table-wrap">
                    <table className="nx-table nx-cat-table">
                      <thead>
                        <tr>
                          <WalboxTh
                            label="Member"
                            sortable
                            sortDir={membersTable.sortKey === 'member' ? membersTable.sortDir : null}
                            onSort={() => membersTable.toggleSort('member')}
                            filterMode="text"
                            filterValue={membersTable.filters.member ?? ''}
                            onFilterChange={(v) => membersTable.setFilter('member', v)}
                          />
                          <WalboxTh
                            label="Role"
                            sortable
                            sortDir={membersTable.sortKey === 'role' ? membersTable.sortDir : null}
                            onSort={() => membersTable.toggleSort('role')}
                            filterMode="select"
                            filterValue={membersTable.filters.role ?? ''}
                            filterOptions={membersTable.getOptions('role')}
                            onFilterChange={(v) => membersTable.setFilter('role', v)}
                          />
                          <th>Store access</th>
                          <WalboxTh
                            label="Exports"
                            sortable
                            sortDir={membersTable.sortKey === 'exports' ? membersTable.sortDir : null}
                            onSort={() => membersTable.toggleSort('exports')}
                            filterMode="select"
                            filterValue={membersTable.filters.exports ?? ''}
                            filterOptions={membersTable.getOptions('exports')}
                            onFilterChange={(v) => membersTable.setFilter('exports', v)}
                          />
                          <WalboxTh
                            label="Status"
                            align="end"
                            sortable
                            sortDir={membersTable.sortKey === 'access' ? membersTable.sortDir : null}
                            onSort={() => membersTable.toggleSort('access')}
                            filterMode="select"
                            filterValue={membersTable.filters.access ?? ''}
                            filterOptions={membersTable.getOptions('access')}
                            onFilterChange={(v) => membersTable.setFilter('access', v)}
                          />
                        </tr>
                      </thead>
                      <tbody>
                        {membersPage.pageItems.map((m) => (
                          <tr key={m.id}>
                            <td>
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="grid shrink-0 place-items-center rounded-full bg-muted text-micro font-semibold text-fg"
                                  style={{ width: '30px', height: '30px' }}
                                >
                                  {getInitials(m.name)}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-small font-medium text-fg truncate">{m.name}</div>
                                  <div className="text-caption text-fg-3 truncate">{m.email}</div>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className="text-small text-fg-2" style={{ textTransform: 'capitalize' }}>
                                  {m.role}
                                </span>
                                {m.taskOnly && <WalboxBadge tone="neutral">Task only</WalboxBadge>}
                              </div>
                            </td>
                            <td>
                              <div className="flex flex-wrap gap-1.5">
                                {AVAILABLE_STORES.map((store) => {
                                  const granted = m.storeGrants.includes(store);
                                  const short = store
                                    .replace(' Official Store', '')
                                    .replace(' Indonesia', '')
                                    .replace(' Flagship', '');
                                  return (
                                    <button
                                      key={store}
                                      type="button"
                                      onClick={() => onToggleStoreGrant(m.id, store)}
                                      className="inline-flex items-center rounded-full px-2 text-micro font-medium transition-colors cursor-pointer"
                                      style={{
                                        height: '24px',
                                        gap: '5px',
                                        backgroundColor: granted ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                                        color: granted ? 'var(--text-primary)' : 'var(--text-tertiary)',
                                        border: granted
                                          ? '1px solid var(--border-strong)'
                                          : '1px solid var(--border-subtle)',
                                        opacity: granted ? 1 : 0.65,
                                      }}
                                    >
                                      <PlatformLogo platform={inferPlatformFromText(store)} size="xs" />
                                      <span>{short}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onToggleMemberExport(m.id)}
                                className="btn nx-btn-sm"
                                style={{ height: '26px', padding: '0 10px', fontSize: '12px' }}
                              >
                                {m.exportAllowed ? 'Allowed' : 'Restricted'}
                              </button>
                            </td>
                            <td className="whitespace-nowrap" style={{ textAlign: 'end' }}>
                              <button
                                type="button"
                                onClick={() => onToggleMemberActive(m.id)}
                                className="border-0 bg-transparent p-0 cursor-pointer"
                              >
                                <WalboxStatusPill
                                  label={m.active ? 'Active' : 'Revoked'}
                                  dotColor={m.active ? 'var(--status-success)' : 'var(--status-danger)'}
                                />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <WalboxPagination
                    page={membersPage.page}
                    totalPages={membersPage.totalPages}
                    totalItems={membersPage.totalItems}
                    pageSize={membersPage.pageSize}
                    onPageChange={membersPage.setPage}
                    onPageSizeChange={membersPage.setPageSize}
                    itemLabel="members"
                  />
                </>
              ) : (
                <div className="p-5 flex flex-col gap-2">
                  {invitations.length === 0 ? (
                    <div className="py-10 text-center flex flex-col items-center gap-2">
                      <span className="grid size-10 place-items-center rounded-xl bg-muted text-fg-3">
                        <Users size={18} />
                      </span>
                      <div className="text-small font-medium text-fg">No pending invitations</div>
                      <p className="m-0 text-caption text-fg-2">
                        Invite teammates to collaborate on inbox triage and commercial decisions.
                      </p>
                      <button
                        type="button"
                        className="primary nx-btn-sm mt-1"
                        onClick={() => setInviteOpen(true)}
                      >
                        <Plus size={14} />
                        <span>Invite member</span>
                      </button>
                    </div>
                  ) : (
                    invitations.map((inv, idx) => (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                        style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
                      >
                        <div>
                          <div className="text-small font-medium text-fg">{inv.email}</div>
                          <div className="text-caption text-fg-3">
                            Invited as {inv.role}{inv.taskOnly ? ' · task only' : ''} · {inv.sentAt}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn nx-btn-sm"
                          onClick={() => onCancelInvitation(inv.id)}
                        >
                          Revoke invite
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          )}

          {/* TAB 2: BILLING & DOKU (1:1 WALBOX PLAN BANNER + QUOTA STRIP + INVOICES) */}
          {tab === 'billing' && (
            <>
              <section className="card p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-caption font-medium text-fg-2">Current plan</span>
                      <WalboxStatusPill label="Active" dotColor="var(--status-success)" />
                    </div>
                    <div className="mt-1 flex items-baseline gap-2.5">
                      <span className="text-display font-semibold text-fg">{activePlan.name}</span>
                      <span className="text-small text-fg-2 tnum">
                        Rp {activePlan.monthlyPriceIdr.toLocaleString('id-ID')} / month · DOKU
                      </span>
                    </div>
                  </div>
                  <WalboxBadge tone="neutral">{activeWorkspace.billingKind}</WalboxBadge>
                </div>

                {/* Key Quota Usage Bars (Walbox Seat/Quota Progress Style) */}
                <div
                  className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  {([
                    { label: 'Connected stores', used: WORKSPACE_QUOTA_USAGE.stores, limit: activePlan.limits.stores },
                    { label: 'Catalog products', used: WORKSPACE_QUOTA_USAGE.products, limit: activePlan.limits.products },
                    { label: 'Team seats', used: members.filter((m) => m.active).length, limit: activePlan.limits.members },
                  ] as const).map((q) => {
                    const pct = Math.min(100, Math.round((q.used / q.limit) * 100));
                    return (
                      <div key={q.label} className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between text-caption tnum">
                          <span className="text-fg-2">{q.label}</span>
                          <span className="font-medium text-fg">
                            {q.used} / {q.limit}
                          </span>
                        </div>
                        <div className="w-full rounded-full bg-track overflow-hidden" style={{ height: '6px' }}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: pct >= 85 ? 'var(--status-warning)' : 'var(--status-success)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* DOKU Invoices Table */}
              <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
                <div className="px-5 py-3.5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <WalboxSectionHeader
                    icon={FileText}
                    title="Billing history (DOKU)"
                    meta={`${invoices.length} invoices`}
                    metaMuted
                  />
                </div>
                <div className="nx-table-wrap">
                  <table className="nx-table nx-cat-table">
                    <thead>
                      <tr>
                        <WalboxTh
                          label="Invoice"
                          sortable
                          sortDir={invoicesTable.sortKey === 'code' ? invoicesTable.sortDir : null}
                          onSort={() => invoicesTable.toggleSort('code')}
                          filterMode="text"
                          filterValue={invoicesTable.filters.code ?? ''}
                          onFilterChange={(v) => invoicesTable.setFilter('code', v)}
                        />
                        <WalboxTh
                          label="Billing period"
                          sortable
                          sortDir={invoicesTable.sortKey === 'period' ? invoicesTable.sortDir : null}
                          onSort={() => invoicesTable.toggleSort('period')}
                        />
                        <WalboxTh
                          label="Amount (IDR)"
                          sortable
                          sortDir={invoicesTable.sortKey === 'amount' ? invoicesTable.sortDir : null}
                          onSort={() => invoicesTable.toggleSort('amount')}
                        />
                        <WalboxTh
                          label="Status"
                          sortable
                          sortDir={invoicesTable.sortKey === 'status' ? invoicesTable.sortDir : null}
                          onSort={() => invoicesTable.toggleSort('status')}
                          filterMode="select"
                          filterValue={invoicesTable.filters.status ?? ''}
                          filterOptions={invoicesTable.getOptions('status')}
                          onFilterChange={(v) => invoicesTable.setFilter('status', v)}
                        />
                        <th style={{ textAlign: 'end' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoicesPage.pageItems.map((inv) => (
                        <tr key={inv.id}>
                          <td className="whitespace-nowrap tnum">
                            <div className="text-small font-medium text-fg">{inv.code}</div>
                            <div className="text-caption text-fg-3">
                              {inv.planId.charAt(0).toUpperCase() + inv.planId.slice(1)} plan
                            </div>
                          </td>
                          <td className="whitespace-nowrap text-small text-fg-2 tnum">{inv.period}</td>
                          <td className="whitespace-nowrap text-small font-medium text-fg tnum">
                            Rp {inv.amountIdr.toLocaleString('id-ID')}
                          </td>
                          <td className="whitespace-nowrap">
                            <WalboxStatusPill
                              label={inv.status === 'paid' ? 'Paid' : inv.status === 'open' ? 'Open' : 'Expired'}
                              dotColor={
                                inv.status === 'paid'
                                  ? 'var(--status-success)'
                                  : inv.status === 'open'
                                  ? 'var(--status-warning)'
                                  : 'var(--status-danger)'
                              }
                            />
                          </td>
                          <td className="whitespace-nowrap" style={{ textAlign: 'end' }}>
                            {inv.status === 'open' ? (
                              <button
                                type="button"
                                className="primary nx-btn-sm"
                                onClick={() => setDokuInvoiceId(inv.id)}
                              >
                                Pay via DOKU
                              </button>
                            ) : (
                              <span className="text-caption text-fg-3 tnum">
                                {inv.paidAt ? `Paid ${inv.paidAt}` : 'Closed'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <WalboxPagination
                  page={invoicesPage.page}
                  totalPages={invoicesPage.totalPages}
                  totalItems={invoicesPage.totalItems}
                  pageSize={invoicesPage.pageSize}
                  onPageChange={invoicesPage.setPage}
                  onPageSizeChange={invoicesPage.setPageSize}
                  pageSizeOptions={[4, 6, 10, 20]}
                  itemLabel="invoices"
                />
              </section>
            </>
          )}

          {/* TAB 3: WORKSPACE GENERAL (1:1 WALBOX + FOLK/V0 SETTINGS CARDS) */}
          {tab === 'workspace' && (
            <>
              <section className="card p-5 flex flex-col gap-4">
                <div>
                  <h2 className="m-0 text-card-title font-medium text-fg">Workspace profile</h2>
                  <p className="m-0 mt-0.5 text-caption text-fg-2">
                    Identity and reporting timezone used across alerts, schedules, and exports.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1">
                    <span className="text-caption font-medium text-fg">Workspace name</span>
                    <input
                      type="text"
                      value={wsNameDraft}
                      onChange={(e) => {
                        setWsNameDraft(e.target.value);
                        setWsSavedAt(null);
                      }}
                      className="field"
                      style={{ height: '38px', borderRadius: '10px', padding: '0 12px' }}
                    />
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="text-caption font-medium text-fg">Reporting timezone</span>
                    <WalboxSelect
                      variant="field"
                      ariaLabel="Workspace timezone"
                      value={wsTimezoneDraft}
                      onChange={(v) => {
                        setWsTimezoneDraft(v);
                        setWsSavedAt(null);
                      }}
                      options={[
                        { value: 'Asia/Jakarta (WIB, UTC+7)', label: 'Asia/Jakarta (WIB, UTC+7)' },
                        { value: 'Asia/Makassar (WITA, UTC+8)', label: 'Asia/Makassar (WITA, UTC+8)' },
                        { value: 'Asia/Singapore (SGT, UTC+8)', label: 'Asia/Singapore (SGT, UTC+8)' },
                        { value: 'UTC (Coordinated Universal Time)', label: 'UTC (Coordinated Universal Time)' },
                      ]}
                    />
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-3 pt-3.5"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <span className="text-caption text-fg-3 tnum">
                    {wsSavedAt
                      ? `Saved ${wsSavedAt}`
                      : `Workspace ID: ${activeWorkspace.id} · Role: ${activeWorkspace.role}`}
                  </span>
                  <button
                    type="button"
                    className="primary nx-btn-sm"
                    disabled={
                      wsNameDraft.trim() === activeWorkspace.name &&
                      wsTimezoneDraft === activeWorkspace.timezone
                    }
                    onClick={() => setWsSavedAt('just now')}
                  >
                    Save changes
                  </button>
                </div>
              </section>

              <section className="card p-5 flex flex-col gap-1">
                <div className="pb-2">
                  <h2 className="m-0 text-card-title font-medium text-fg">Workspace permissions</h2>
                  <p className="m-0 mt-0.5 text-caption text-fg-2">
                    Control who can invite teammates, export datasets, and approve commercial actions.
                  </p>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-small font-medium text-fg">Invite new members</div>
                    <div className="text-caption text-fg-3">Send workspace invitations and assign store grants</div>
                  </div>
                  <WalboxSelect<'Owners only' | 'All members'>
                    ariaLabel="Who can invite new members"
                    value={wsPermissions.invite}
                    onChange={(v) => setWsPermissions((prev) => ({ ...prev, invite: v }))}
                    options={[
                      { value: 'Owners only', label: 'Owners only' },
                      { value: 'All members', label: 'All members' },
                    ]}
                  />
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-small font-medium text-fg">Export CSV reports</div>
                    <div className="text-caption text-fg-3">Download trend, SKU, and evaluation datasets</div>
                  </div>
                  <WalboxSelect<'Owners only' | 'Approved members'>
                    ariaLabel="Who can export CSV reports"
                    value={wsPermissions.exports}
                    onChange={(v) => setWsPermissions((prev) => ({ ...prev, exports: v }))}
                    options={[
                      { value: 'Owners only', label: 'Owners only' },
                      { value: 'Approved members', label: 'Approved members' },
                    ]}
                  />
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-small font-medium text-fg">Approve commercial decisions</div>
                    <div className="text-caption text-fg-3">Move opportunities into active test & evaluation</div>
                  </div>
                  <WalboxSelect<'Owners only' | 'All members'>
                    ariaLabel="Who can approve commercial decisions"
                    value={wsPermissions.decisions}
                    onChange={(v) => setWsPermissions((prev) => ({ ...prev, decisions: v }))}
                    options={[
                      { value: 'Owners only', label: 'Owners only' },
                      { value: 'All members', label: 'All members' },
                    ]}
                  />
                </div>
              </section>
            </>
          )}

          {/* TAB 4: LAUNCH READINESS METRICS */}
          {tab === 'metrics' && <MetricsPage embedded />}
        </div>
      </div>

      {/* Change Plan Modal */}
      {planModalOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Change billing plan"
          onClick={() => setPlanModalOpen(false)}
        >
          <div className="nx-modal" style={{ width: 'min(760px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Workspace plans</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  All plans settle in IDR via DOKU with zero automatic overage charges.
                </p>
              </div>
              <button type="button" className="btn nx-icon-btn" onClick={() => setPlanModalOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="nx-row-3 mt-4">
              {BILLING_PLANS.map((plan) => {
                const isCurrent = plan.id === activeWorkspace.planId;
                return (
                  <div
                    key={plan.id}
                    className="flex flex-col gap-3 rounded-xl p-4 bg-subtle"
                    style={{ border: '1px solid var(--border-default)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-body font-semibold text-fg">{plan.name}</span>
                      {isCurrent && (
                        <WalboxStatusPill label="Active" dotColor="var(--status-success)" />
                      )}
                    </div>
                    <div className="text-heading font-semibold text-fg tnum">
                      Rp {plan.monthlyPriceIdr.toLocaleString('id-ID')}
                      <span className="text-caption font-normal text-fg-3"> / mo</span>
                    </div>
                    <p className="m-0 text-caption text-fg-2">{plan.description}</p>
                    <div className="text-micro text-fg-2 flex flex-col gap-1 tnum mt-auto pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                      <span>{plan.limits.stores} stores, {plan.limits.products} products</span>
                      <span>{plan.limits.social_accounts} social accounts, {plan.limits.members} members</span>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrent}
                      className={isCurrent ? 'btn nx-btn-sm w-full' : 'primary nx-btn-sm w-full'}
                      onClick={() => {
                        onSelectPlanCheckout(plan.id);
                        setPlanModalOpen(false);
                      }}
                    >
                      {isCurrent ? 'Current tier' : `Switch to ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Plan Quotas Modal */}
      {quotaModalOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace plan quotas"
          onClick={() => setQuotaModalOpen(false)}
        >
          <div className="nx-modal" style={{ width: 'min(640px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">
                  {activePlan.name} plan quotas
                </h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  9-dimension monthly usage across brands, products, stores, and real-time streams.
                </p>
              </div>
              <button type="button" className="btn nx-icon-btn" onClick={() => setQuotaModalOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="nx-row-3 tnum mt-4">
              {QUOTA_LABELS.map(({ key, label }) => {
                const used = WORKSPACE_QUOTA_USAGE[key];
                const limit = activePlan.limits[key];
                const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
                const nearLimit = pct >= 80;
                return (
                  <div key={key} className="flex flex-col gap-2 py-1">
                    <div className="flex items-baseline justify-between gap-2 text-caption">
                      <span className="text-fg-2">{label}</span>
                      <span className="font-medium text-fg">
                        {used} / {limit}
                      </span>
                    </div>
                    <div className="nx-eval-track" style={{ height: '5px' }}>
                      <div
                        className="nx-eval-current"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: nearLimit
                            ? 'var(--status-warning)'
                            : 'var(--text-primary)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Invite Member Modal */}
      {inviteOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Invite workspace member"
          onClick={() => setInviteOpen(false)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 pb-4" style={{ borderBottom: '1px solid var(--border-default)' }}>
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Invite member</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Send a workspace invitation with role and task-only scope.
                </p>
              </div>
              <button type="button" className="btn nx-icon-btn" onClick={() => setInviteOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="mt-4 flex flex-col gap-4">
              <label className="flex flex-col gap-1">
                <span className="text-caption font-medium text-fg">Work email</span>
                <input
                  type="email"
                  required
                  autoFocus
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  className="w-full rounded-xl border border-line-control bg-surface px-3 py-2 text-small text-fg outline-none"
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="text-caption font-medium text-fg">Role</span>
                <WalboxSelect<'owner' | 'member'>
                  variant="field"
                  ariaLabel="Member role"
                  value={inviteRole}
                  onChange={setInviteRole}
                  options={[
                    { value: 'member', label: 'Member' },
                    { value: 'owner', label: 'Owner' },
                  ]}
                />
              </div>

              <label className="flex items-center gap-2 text-small text-fg-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inviteTaskOnly}
                  onChange={(e) => setInviteTaskOnly(e.target.checked)}
                />
                <span>Restrict to assigned sales inbox tasks only</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-4" style={{ borderTop: '1px solid var(--border-default)' }}>
                <button type="button" className="btn nx-btn-sm" onClick={() => setInviteOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary nx-btn-sm">
                  Send invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DOKU Checkout Modal */}
      {activeDokuInvoice && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="DOKU payment checkout"
          onClick={() => setDokuInvoiceId(null)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 pb-4" style={{ borderBottom: '1px solid var(--border-default)' }}>
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">DOKU Checkout</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Invoice {activeDokuInvoice.code} for {activeWorkspace.name}
                </p>
              </div>
              <button type="button" className="btn nx-icon-btn" onClick={() => setDokuInvoiceId(null)}>
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                <span className="nx-prop-label">Plan</span>
                <span className="font-medium text-fg" style={{ textTransform: 'capitalize' }}>
                  {activeDokuInvoice.planId}
                </span>
              </div>
              <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                <span className="nx-prop-label">Period</span>
                <span className="tnum text-fg-2">{activeDokuInvoice.period}</span>
              </div>
              <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                <span className="nx-prop-label">Amount</span>
                <span className="tnum font-semibold text-fg">
                  Rp {activeDokuInvoice.amountIdr.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                <span className="nx-prop-label">Payment</span>
                <span className="text-fg-2">DOKU Virtual Account, QRIS, or Corporate Card</span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 pt-4" style={{ borderTop: '1px solid var(--border-default)' }}>
              <button type="button" className="btn nx-btn-sm" onClick={() => setDokuInvoiceId(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary nx-btn-sm"
                onClick={() => {
                  onPayInvoice(activeDokuInvoice.id);
                  setDokuInvoiceId(null);
                }}
              >
                <Check size={14} />
                <span>Confirm DOKU payment</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
