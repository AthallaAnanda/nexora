import React, { useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Flag,
  FolderKanban,
  Inbox,
  Layers,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AnalystBriefing,
  AttentionInsight,
  ConversationItem,
  ConversationStatus,
  DecisionRecord,
  NavFocus,
  Opportunity,
  RouteId,
} from '../data/types';
import {
  ATTENTION_INSIGHTS,
  PRESET_BRIEFINGS,
  WORKSPACE_META,
  WORKSPACE_METRICS,
} from '../data/workspaceData';
import {
  WalboxBadge,
  WalboxSectionHeader,
  WalboxStatusPill,
  WalboxTabBar,
} from '../components/WalboxPrimitives';

interface OverviewPageProps {
  onNavigate: (route: RouteId, focus?: NavFocus) => void;
  onOpenNewDecision: () => void;
  opportunities: Opportunity[];
  decisions: DecisionRecord[];
  conversations: ConversationItem[];
  onUpdateConversation: (id: string, status: ConversationStatus, assignee?: string) => void;
}

const HEAT_COLORS = [
  'var(--heat-0)',
  'var(--heat-1)',
  'var(--heat-2)',
  'var(--heat-3)',
  'var(--heat-4)',
];

const SIGNAL_SERIES = [
  {
    id: 'hub',
    label: '65W Hub',
    share: '12.0%',
    counts: '42 of 350 unique mentions',
    baselineLabel: 'Baseline 6.0%',
    badge: 'Verified lift',
    badgeTone: 'success' as const,
    strokeColor: 'var(--status-success)',
    gradId: 'nxGradSuccess',
    path: 'M 8 92 L 72 84 L 136 74 L 200 66 L 264 56 L 328 42 L 392 32',
    area: 'M 8 92 L 72 84 L 136 74 L 200 66 L 264 56 L 328 42 L 392 32 L 392 120 L 8 120 Z',
    baselinePath: 'M 8 88 L 452 84',
    dot: { cx: 392, cy: 32 },
  },
  {
    id: 'seal',
    label: 'Carafe',
    share: '12.0%',
    counts: '36 of 300 mentions (6.0% ex. top thread)',
    baselineLabel: 'Baseline 6.0%',
    badge: 'Concentrated',
    badgeTone: 'outline' as const,
    strokeColor: 'var(--status-warning)',
    gradId: 'nxGradWarn',
    path: 'M 8 88 L 72 88 L 136 86 L 200 84 L 264 82 L 328 34 L 392 32',
    area: 'M 8 88 L 72 88 L 136 86 L 200 84 L 264 82 L 328 34 L 392 32 L 392 120 L 8 120 Z',
    baselinePath: 'M 8 88 L 452 88',
    dot: { cx: 392, cy: 32 },
  },
  {
    id: 'wide',
    label: 'Wide-Fit',
    share: '6.0%',
    counts: '30 of 500 mentions (+200% vol, −4.0 pp share)',
    baselineLabel: 'Baseline 10.0%',
    badge: 'Share down',
    badgeTone: 'neutral' as const,
    strokeColor: 'var(--project-violet)',
    gradId: 'nxGradViolet',
    path: 'M 8 52 L 72 58 L 136 65 L 200 72 L 264 78 L 328 84 L 392 88',
    area: 'M 8 52 L 72 58 L 136 65 L 200 72 L 264 78 L 328 84 L 392 88 L 392 120 L 8 120 Z',
    baselinePath: 'M 8 52 L 452 52',
    dot: { cx: 392, cy: 88 },
  },
];

const SOURCE_HEALTH_MATRIX = [
  { name: 'Marketplace A', days: [3, 4, 3, 4, 4, 3, 4], status: 'OK' },
  { name: 'Direct Store', days: [2, 3, 3, 3, 2, 2, 3], status: 'OK' },
  { name: 'Social Feed', days: [4, 4, 3, 4, 4, 3, 4], status: 'OK' },
  { name: 'Review Feed', days: [2, 2, 1, 0, 0, 0, 0], status: 'Expired' },
];

function getInsightVisual(tag: AttentionInsight['tag']) {
  switch (tag) {
    case 'Ready to Test':
      return { icon: CheckCircle2, dotColor: 'var(--status-success)' };
    case 'Concentration':
      return { icon: AlertTriangle, dotColor: 'var(--status-warning)' };
    case 'Scope Alert':
      return { icon: ShieldAlert, dotColor: 'var(--status-danger)' };
    case 'Mapping Queue':
      return { icon: Layers, dotColor: 'var(--project-violet)' };
    default:
      return { icon: Clock, dotColor: 'var(--text-tertiary)' };
  }
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  onNavigate,
  onOpenNewDecision,
  opportunities,
  decisions,
  conversations,
  onUpdateConversation,
}) => {
  const railRef = useRef<HTMLDivElement>(null);
  const [insightIndex, setInsightIndex] = useState(0);
  const [promptInput, setPromptInput] = useState('');
  const [activeBriefing, setActiveBriefing] = useState<AnalystBriefing | null>(null);
  const [activeSeriesId, setActiveSeriesId] = useState<string>('hub');
  const [decisionFilter, setDecisionFilter] = useState<'all' | 'active' | 'review'>('all');

  const scrollRail = (dir: -1 | 1) => {
    const next = Math.max(0, Math.min(ATTENTION_INSIGHTS.length - 1, insightIndex + dir));
    setInsightIndex(next);
    if (railRef.current) {
      railRef.current.scrollBy({ left: dir * 238, behavior: 'smooth' });
    }
  };

  const runPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (PRESET_BRIEFINGS[trimmed]) {
      setActiveBriefing(PRESET_BRIEFINGS[trimmed]);
    } else {
      setActiveBriefing({
        id: `custom-${Date.now()}`,
        prompt: trimmed,
        timestamp: 'Updated 8:30 AM',
        scope: WORKSPACE_META.analysisScope,
        observations: [
          {
            text: 'Query evaluated across 3 verified sources; expired review stream excluded automatically.',
            metric: '94% coverage',
            evidenceRef: 'Scope check',
          },
          {
            text: 'Top verified lift remains Compact 65W travel adapters (+6.0 pp across 29 threads).',
            metric: '42 / 350 mentions',
            evidenceRef: 'TRD-1',
          },
        ],
        hypotheses: [
          'Listing clarity gaps drive the highest volume of repeatable pre-purchase inquiries across categories.',
        ],
        proposedTests: [
          {
            action: 'Open AI Analyst to inspect line-level permissioned quotes and export filters.',
            ownerRole: 'Workspace Analyst',
            metric: 'Evidence audit',
          },
        ],
      });
    }
    setPromptInput('');
  };

  const readyCount = opportunities.filter((o) => o.listType === 'ready').length;
  const monitorCount = opportunities.filter((o) => o.listType === 'monitor').length;
  const ambiguousCount = opportunities.filter((o) => o.skuMatch === 'Ambiguous SKU').length;

  const activeIntentQueue = conversations
    .filter((c) => c.intent !== 'Incentivized / Excluded')
    .slice(0, 5);
  const openIntentCount = activeIntentQueue.filter(
    (c) => c.status === 'New' || c.status === 'Assigned'
  ).length;

  const currentSeries =
    SIGNAL_SERIES.find((s) => s.id === activeSeriesId) ?? SIGNAL_SERIES[0];

  const visibleDecisions = decisions.filter((d) => {
    if (decisionFilter === 'active') return d.status === 'Active Test';
    if (decisionFilter === 'review') return d.status === 'Awaiting Review' || d.scopeChanged;
    return true;
  });

  return (
    <div className="flex flex-col gap-[18px]">
      {/* Page Heading (1:1 Walbox) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1
            className="m-0 font-semibold text-fg"
            style={{ fontSize: '24px', lineHeight: '32px', letterSpacing: '-0.36px' }}
          >
            Overview
          </h1>
          <p className="m-0 mt-0.5 text-small text-fg-2">
            Daily summary of buyer inquiries, market shifts, and commercial priorities.
          </p>
        </div>

        <button type="button" className="primary" onClick={onOpenNewDecision}>
          <Plus size={15} strokeWidth={2} />
          <span>New decision</span>
        </button>
      </div>

      {/* ROW 1: Signal Briefing & AI Analyst (1fr) + Buying Intent Queue (372px) */}
      <div className="nx-row-asym">
        {/* Attention & AI Briefing Card (1:1 Walbox) */}
        <section
          className="card relative overflow-hidden flex flex-col gap-5"
          style={{ padding: '22px 18px' }}
        >
          <div className="brief-glow pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="dot-grid absolute inset-0" />
          </div>

          <div className="relative flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-card-title font-medium tracking-[-0.01em] text-fg">
                {ATTENTION_INSIGHTS.length} signals need your attention
              </h2>
              <p className="m-0 mt-1 text-small text-fg-2">Updated 8:30 AM</p>
            </div>

            <span className="text-caption text-fg-2 font-medium tabular-nums shrink-0">
              {insightIndex + 1} / {ATTENTION_INSIGHTS.length}
            </span>

            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                className="icon-btn"
                style={{ width: '28px', height: '28px' }}
                onClick={() => scrollRail(-1)}
                disabled={insightIndex === 0}
                aria-label="Previous signal"
              >
                <ArrowLeft size={14} />
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: '28px', height: '28px' }}
                onClick={() => scrollRail(1)}
                disabled={insightIndex === ATTENTION_INSIGHTS.length - 1}
                aria-label="Next signal"
              >
                <ArrowRight size={14} />
              </button>
            </div>
          </div>

          {/* Edge-to-edge Insight Rail */}
          <div
            className="insight-rail relative"
            style={{ marginInline: '-18px', marginTop: '-6px' }}
            data-start={insightIndex === 0 ? 'true' : 'false'}
            data-end={insightIndex === ATTENTION_INSIGHTS.length - 1 ? 'true' : 'false'}
          >
            <div ref={railRef} className="nx-insight-strip no-scrollbar">
              {ATTENTION_INSIGHTS.map((ins) => {
                const { icon: TagIcon, dotColor } = getInsightVisual(ins.tag);
                return (
                  <article key={ins.id} className="nx-insight-card">
                    <div className="flex items-center gap-2">
                      <span className="nx-insight-tile">
                        <TagIcon size={15} strokeWidth={1.7} />
                      </span>
                      <span className="text-caption text-fg-2 flex items-center gap-1.5 font-medium">
                        <span className="size-1.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                        {ins.tag}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col gap-1">
                      <h3 className="m-0 text-small font-medium text-fg" style={{ lineHeight: '18px' }}>
                        {ins.title}
                      </h3>
                      <p className="m-0 text-caption text-fg-2" style={{ lineHeight: '16px' }}>
                        {ins.subtitle}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate(ins.targetRoute)}
                      className="mt-1 pt-2 flex items-center justify-between border-0 border-t border-line-subtle bg-transparent p-0 text-caption font-medium text-fg cursor-pointer"
                    >
                      <span>{ins.ctaLabel}</span>
                      <ArrowRight size={13} strokeWidth={1.7} className="text-fg-2" />
                    </button>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Prompt Suggestions & AI Analyst Composer */}
          <div className="relative flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-caption text-fg-3 mr-0.5">Try</span>
              {Object.keys(PRESET_BRIEFINGS).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => runPrompt(prompt)}
                  className="nx-prompt-chip"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {activeBriefing && (
              <div className="nx-inner-box flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-small font-semibold flex items-center gap-1.5 text-fg">
                    <Sparkles size={13} style={{ color: 'var(--project-violet)' }} />
                    {activeBriefing.prompt}
                  </span>
                  <span className="text-caption tabular-nums text-fg-3">{activeBriefing.timestamp}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <div className="rounded-lg p-2.5 bg-surface border border-line-subtle">
                    <div className="text-caption font-medium text-fg-2 mb-1">Observations</div>
                    {activeBriefing.observations.slice(0, 2).map((obs, i) => (
                      <p key={i} className="m-0 mb-1.5 last:mb-0 text-caption text-fg">
                        {obs.text}{' '}
                        <span className="font-medium tabular-nums text-fg-success">
                          ({obs.metric})
                        </span>
                      </p>
                    ))}
                  </div>
                  <div className="rounded-lg p-2.5 bg-surface border border-line-subtle">
                    <div className="text-caption font-medium text-fg-2 mb-1">Hypotheses</div>
                    {activeBriefing.hypotheses.map((h, i) => (
                      <p key={i} className="m-0 mb-1 last:mb-0 text-caption text-fg-2">
                        {h}
                      </p>
                    ))}
                  </div>
                  <div className="rounded-lg p-2.5 bg-surface border border-line-subtle">
                    <div className="text-caption font-medium text-fg-2 mb-1">Proposed Tests</div>
                    {activeBriefing.proposedTests.slice(0, 2).map((t, i) => (
                      <p key={i} className="m-0 mb-1 last:mb-0 text-caption text-fg">
                        {t.action}
                      </p>
                    ))}
                  </div>
                </div>

                {activeBriefing.withheldNote && (
                  <div className="text-caption flex items-center gap-1.5 text-fg-2">
                    <AlertTriangle size={13} style={{ color: 'var(--status-warning)' }} />
                    <span>{activeBriefing.withheldNote}</span>
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runPrompt(promptInput);
              }}
              className="flex flex-col gap-2.5 rounded-[14px] p-3 bg-surface"
              style={{
                border: '1px solid var(--border-control)',
                boxShadow: 'var(--shadow-composer)',
              }}
            >
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="Ask Nexora Analyst about trends, SKU mapping, or baselines..."
                className="text-small placeholder:text-fg-3 w-full border-0 bg-transparent outline-none text-fg"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => runPrompt('Summarize weekly signals')}
                    className="btn text-caption"
                    style={{ padding: '4px 10px' }}
                  >
                    <Sparkles size={12} />
                    <span>Summarize</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('ai-analyst')}
                    className="btn text-caption"
                    style={{ padding: '4px 10px' }}
                  >
                    <span>Open Analyst</span>
                  </button>
                </div>
                <button type="submit" className="nx-send-btn" aria-label="Run analyst query">
                  <ArrowUp size={15} strokeWidth={2} />
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Buying Intent Queue (1:1 Walbox My tasks structure) */}
        <section className="card flex flex-col gap-3" style={{ padding: '16px 18px' }}>
          <WalboxSectionHeader
            icon={Inbox}
            title="Buying intent queue"
            meta={`${openIntentCount} open`}
            metaMuted
          />

          <ul className="m-0 list-none p-0 flex flex-col">
            {activeIntentQueue.map((item) => {
              const isDone = item.status === 'Replied' || item.status === 'Resolved';
              const dotColor =
                item.intent === 'Active Demand'
                  ? 'var(--status-success)'
                  : item.intent === 'Service / Order Issue'
                  ? 'var(--status-warning)'
                  : 'var(--project-violet)';

              return (
                <li
                  key={item.id}
                  className="divide-row task-row"
                  style={{ paddingBlock: '9px', alignItems: 'flex-start' }}
                >
                  <input
                    type="checkbox"
                    checked={isDone}
                    onChange={() =>
                      onUpdateConversation(
                        item.id,
                        isDone ? 'Assigned' : 'Replied',
                        item.assignee ?? 'Elena Vance'
                      )
                    }
                    style={{ marginTop: '2px' }}
                    aria-label={`Mark inquiry ${item.evidenceId} replied`}
                  />
                  <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('conversations', { conversationId: item.id })}
                      className="border-0 bg-transparent p-0 text-left text-small font-medium cursor-pointer truncate"
                      style={{
                        color: isDone ? 'var(--text-tertiary)' : 'var(--text-primary)',
                        textDecoration: isDone ? 'line-through' : 'none',
                      }}
                    >
                      {item.quote}
                    </button>
                    <span className="flex items-center gap-1.5 text-caption text-fg-2 truncate">
                      <span className="size-1.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                      <span className="truncate">{item.source}</span>
                    </span>
                  </div>
                  <WalboxBadge
                    tone={!isDone && item.ageHours >= 18 ? 'danger' : 'neutral'}
                    className="tabular-nums"
                  >
                    {isDone ? item.status : `${Math.round(item.ageHours)}h`}
                  </WalboxBadge>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={() => onNavigate('conversations')}
            className="mt-auto flex items-center justify-between border-0 border-t border-line-subtle bg-transparent pt-2.5 text-small font-medium text-fg cursor-pointer"
          >
            <span>Open buying intent queue</span>
            <ArrowRight size={14} className="text-fg-2" />
          </button>
        </section>
      </div>

      {/* ROW 2: Opportunity Pipeline (50%) + Signal Share vs Baseline (50%) */}
      <div className="nx-row-even">
        {/* Opportunity Pipeline (1:1 Walbox Portfolio health) */}
        <section className="card flex flex-col gap-3" style={{ padding: '16px 18px' }}>
          <WalboxSectionHeader
            icon={FolderKanban}
            title="Opportunity pipeline"
            meta={`${opportunities.length} tracked`}
            metaMuted
          />

          <div className="flex items-end gap-3">
            <p className="m-0 flex flex-1 items-baseline gap-1.5">
              <span className="text-kpi font-medium tracking-tight tabular-nums text-fg">
                {readyCount}
              </span>
              <span className="text-small text-fg-2">
                of {opportunities.length} opportunities ready to test
              </span>
            </p>
            <WalboxBadge tone="success" className="tabular-nums">
              +2 vs prior week
            </WalboxBadge>
          </div>

          {/* 1-segment-per-opportunity bar, grouped cleanly by status */}
          <div
            className="flex items-stretch"
            style={{ height: '10px', gap: '4px' }}
            role="img"
            aria-label={`${readyCount} ready to test, ${monitorCount} monitored`}
          >
            {[...opportunities]
              .sort((a, b) => {
                const rank = (o: Opportunity) =>
                  o.listType === 'ready' ? 0 : o.skuMatch === 'Ambiguous SKU' ? 2 : 1;
                return rank(a) - rank(b);
              })
              .map((opp) => {
                const color =
                  opp.listType === 'ready'
                    ? 'var(--status-success)'
                    : opp.skuMatch === 'Ambiguous SKU'
                    ? 'var(--status-danger)'
                    : 'var(--status-warning)';
                return (
                  <span
                    key={opp.id}
                    title={`${opp.title} (${opp.stage})`}
                    className="flex-1"
                    style={{ backgroundColor: color, borderRadius: '3px' }}
                  />
                );
              })}
          </div>

          <ul className="m-0 list-none p-0 flex flex-wrap gap-4 text-caption text-fg-2 tabular-nums">
            <li className="flex items-center" style={{ gap: '6px' }}>
              <span
                className="shrink-0"
                style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: 'var(--status-success)' }}
              />
              {readyCount} Ready to test
            </li>
            <li className="flex items-center" style={{ gap: '6px' }}>
              <span
                className="shrink-0"
                style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: 'var(--status-warning)' }}
              />
              {monitorCount - ambiguousCount} Monitor
            </li>
            <li className="flex items-center" style={{ gap: '6px' }}>
              <span
                className="shrink-0"
                style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: 'var(--status-danger)' }}
              />
              {ambiguousCount} Ambiguous SKU
            </li>
          </ul>

          <div className="flex flex-col pt-1">
            <div className="flex items-center justify-between text-caption text-fg-3 pb-1.5 font-medium">
              <span>Top ranked</span>
              <span>Review</span>
            </div>
            {opportunities.slice(0, 3).map((opp) => (
              <button
                key={opp.id}
                type="button"
                onClick={() => onNavigate('opportunities', { opportunityId: opp.id })}
                className="divide-row w-full border-0 bg-transparent text-left cursor-pointer"
                style={{ paddingBlock: '9px' }}
              >
                <span className="nx-rank-circle tabular-nums">#{opp.priorityRank}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-small font-medium text-fg truncate">{opp.title}</div>
                  <div className="text-caption text-fg-2 truncate">
                    {opp.category} ({opp.independentSources} sources)
                  </div>
                </div>
                <WalboxStatusPill
                  label={opp.stage}
                  dotColor={opp.listType === 'ready' ? 'var(--status-success)' : 'var(--status-warning)'}
                />
                <span className="text-caption text-fg-2 font-medium tabular-nums shrink-0 w-12 text-right">
                  {opp.reviewDate ?? 'Unset'}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('opportunities')}
            className="mt-auto flex items-center justify-between border-0 border-t border-line-subtle bg-transparent pt-2.5 text-small font-medium text-fg cursor-pointer"
          >
            <span>View all {opportunities.length} opportunities</span>
            <ArrowRight size={14} className="text-fg-2" />
          </button>
        </section>

        {/* Signal Share vs Baseline (1:1 Walbox Sprint 14 card + concise topic pills) */}
        <section className="card flex flex-col gap-3" style={{ padding: '16px 18px' }}>
          <WalboxSectionHeader
            icon={Activity}
            title="Signal share"
            right={
              <WalboxTabBar
                pills
                ariaLabel="Tracked topics"
                value={activeSeriesId}
                onChange={setActiveSeriesId}
                items={SIGNAL_SERIES.map((s) => ({ id: s.id, label: s.label }))}
              />
            }
          />

          <div className="flex items-end justify-between gap-2">
            <p className="m-0 flex items-baseline gap-2 min-w-0">
              <span className="text-kpi font-medium tracking-tight tabular-nums text-fg">
                {currentSeries.share}
              </span>
              <span className="text-small text-fg-2 tabular-nums truncate">
                {currentSeries.counts}
              </span>
            </p>
            <WalboxBadge tone={currentSeries.badgeTone}>{currentSeries.badge}</WalboxBadge>
          </div>

          <div className="flex flex-1 flex-col gap-1.5" style={{ minHeight: '150px' }}>
            <svg
              viewBox="0 0 460 135"
              className="w-full overflow-visible"
              style={{ height: '135px' }}
              role="img"
              aria-label={`${currentSeries.label} topic share versus baseline`}
            >
              <defs>
                <linearGradient id={currentSeries.gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={currentSeries.strokeColor} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={currentSeries.strokeColor} stopOpacity="0.01" />
                </linearGradient>
              </defs>
              {[25, 65, 105].map((y) => (
                <line key={y} x1="0" y1={y} x2="460" y2={y} stroke="var(--border-subtle)" strokeWidth="1" />
              ))}
              <path
                d={currentSeries.baselinePath}
                fill="none"
                stroke="var(--text-tertiary)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <path d={currentSeries.area} fill={`url(#${currentSeries.gradId})`} />
              <path
                d={currentSeries.path}
                fill="none"
                stroke={currentSeries.strokeColor}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={currentSeries.dot.cx}
                cy={currentSeries.dot.cy}
                r="4.5"
                fill="var(--bg-surface)"
                stroke={currentSeries.strokeColor}
                strokeWidth="2.2"
              />
            </svg>

            <div className="flex justify-between text-caption text-fg-3 tabular-nums">
              {['D1', 'D3', 'D5', 'D7', 'D9', 'D11', 'D13', 'D14'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            <div className="flex items-center gap-4 text-caption text-fg-2">
              <span className="flex items-center gap-1.5">
                <span
                  style={{
                    width: '14px',
                    height: '2px',
                    backgroundColor: currentSeries.strokeColor,
                    display: 'inline-block',
                  }}
                />
                Current 14d
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  style={{
                    width: '14px',
                    borderTop: '1.5px dashed var(--text-tertiary)',
                    display: 'inline-block',
                  }}
                />
                {currentSeries.baselineLabel}
              </span>
            </div>
          </div>

          <dl className="m-0 grid grid-cols-3 pt-3 border-t border-line-subtle">
            <div>
              <dt className="text-caption text-fg-2">Verified lift</dt>
              <dd className="m-0 mt-0.5 text-small font-semibold text-fg tabular-nums">2 topics</dd>
            </div>
            <div>
              <dt className="text-caption text-fg-2">Concentrated</dt>
              <dd className="m-0 mt-0.5 text-small font-semibold text-fg tabular-nums">1 topic</dd>
            </div>
            <div>
              <dt className="text-caption text-fg-2">Insufficient data</dt>
              <dd className="m-0 mt-0.5 text-small font-semibold text-fg tabular-nums">1 topic</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* ROW 3: Decision Evaluations (1fr) + Response SLA & Streams (372px) */}
      <div className="nx-row-asym">
        <section className="card flex flex-col gap-3" style={{ padding: '16px 18px' }}>
          <WalboxSectionHeader
            icon={Flag}
            title="Decision evaluations"
            right={
              <WalboxTabBar
                pills
                ariaLabel="Decision filter"
                value={decisionFilter}
                onChange={setDecisionFilter}
                items={[
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'review', label: 'Needs review' },
                ]}
              />
            }
          />

          <div className="flex flex-col">
            {visibleDecisions.map((dec) => {
              const basePct = dec.baselineDenom > 0 ? (dec.baselineNum / dec.baselineDenom) * 100 : 0;
              const currPct = dec.currentDenom > 0 ? (dec.currentNum / dec.currentDenom) * 100 : 0;
              const maxScale = Math.max(basePct, currPct, 25);

              return (
                <button
                  key={dec.id}
                  type="button"
                  onClick={() => onNavigate('decisions', { decisionId: dec.id })}
                  className="divide-row w-full border-0 bg-transparent text-left cursor-pointer"
                  style={{ paddingBlock: '11px', alignItems: 'center' }}
                >
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="size-2 rounded-[2px] shrink-0" style={{ backgroundColor: dec.accentColor }} />
                      <span className="text-small font-medium text-fg truncate">{dec.title}</span>
                      {dec.scopeChanged && (
                        <WalboxStatusPill label="Scope warning" dotColor="var(--status-warning)" />
                      )}
                    </div>
                    <div className="text-caption text-fg-2 truncate">
                      {dec.indicator} ({dec.owner})
                    </div>
                  </div>

                  <div className="hidden sm:flex flex-col gap-1 shrink-0" style={{ width: '170px' }}>
                    <div className="nx-eval-track">
                      <span
                        className="nx-eval-baseline"
                        style={{ width: `${Math.min(100, (basePct / maxScale) * 100)}%` }}
                      />
                      <span
                        className="nx-eval-current"
                        style={{
                          width: `${Math.min(100, (currPct / maxScale) * 100)}%`,
                          backgroundColor: dec.accentColor,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-caption text-fg-2 tabular-nums">
                      <span>Base {basePct.toFixed(0)}%</span>
                      <span className="font-medium text-fg">
                        Now {dec.currentDenom > 0 ? `${currPct.toFixed(1)}%` : 'Pending'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0" style={{ width: '68px' }}>
                    <div className="text-caption font-medium text-fg tabular-nums">{dec.reviewDate}</div>
                    <div className="text-caption text-fg-3">Review</div>
                  </div>
                </button>
              );
            })}
          </div>

          <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line-subtle text-caption text-fg-2">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span style={{ width: '10px', height: '6px', borderRadius: '99px', backgroundColor: 'var(--bg-track)', display: 'inline-block' }} />
                Baseline share
              </span>
              <span className="flex items-center gap-1.5">
                <span style={{ width: '10px', height: '6px', borderRadius: '99px', backgroundColor: 'var(--status-success)', display: 'inline-block' }} />
                Current window
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('decisions')}
              className="flex items-center gap-1 border-0 bg-transparent p-0 text-caption font-medium text-fg cursor-pointer"
            >
              <span>All decisions</span>
              <ArrowRight size={13} />
            </button>
          </footer>
        </section>

        {/* Response SLA & Streams (1:1 Walbox Team activity card structure) */}
        <section className="card flex flex-col gap-3" style={{ padding: '16px 18px' }}>
          <WalboxSectionHeader
            icon={ShieldCheck}
            title="Response SLA & streams"
            meta="7 days"
          />

          <div className="flex items-center gap-2">
            <p className="m-0 flex flex-1 items-baseline gap-1.5">
              <span className="text-kpi font-medium tracking-tight tabular-nums text-fg">
                {WORKSPACE_METRICS.responseMetrics.medianMinutes}m
              </span>
              <span className="text-small text-fg-2">median first reply</span>
            </p>
            <WalboxBadge tone="success" className="tabular-nums">
              {WORKSPACE_METRICS.responseMetrics.baselineDeltaPct}%
            </WalboxBadge>
          </div>

          <table className="w-full border-separate -mx-[5px]" style={{ borderSpacing: '5px 7px' }}>
            <thead>
              <tr className="text-caption text-fg-3">
                <th className="text-left font-normal" />
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                  <th key={i} className="font-normal text-center">
                    {d}
                  </th>
                ))}
                <th className="font-normal text-right">State</th>
              </tr>
            </thead>
            <tbody>
              {SOURCE_HEALTH_MATRIX.map((src) => (
                <tr key={src.name}>
                  <td className="pr-1">
                    <span className="text-caption font-medium text-fg truncate block" style={{ maxWidth: '88px' }}>
                      {src.name}
                    </span>
                  </td>
                  {src.days.map((level, idx) => (
                    <td key={idx} className="text-center">
                      <span
                        className="nx-heat-dot"
                        style={{
                          backgroundColor:
                            src.status === 'Expired' && level === 0
                              ? 'color-mix(in srgb, var(--status-danger) 24%, transparent)'
                              : HEAT_COLORS[Math.min(4, level)],
                        }}
                        title={`${src.name}: ${level === 0 ? 'No sync' : 'Verified sync'}`}
                      />
                    </td>
                  ))}
                  <td className="text-right text-caption font-medium tabular-nums">
                    <span
                      className={src.status === 'Expired' ? 'text-fg-danger' : 'text-fg-success'}
                    >
                      {src.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <footer className="mt-auto flex items-center justify-between pt-1 text-caption text-fg-2">
            <span className="tabular-nums">
              &gt;24h unanswered: <strong className="text-fg">{WORKSPACE_METRICS.responseMetrics.unansweredOver24hPct}%</strong>
            </span>
            <span className="flex items-center gap-1">
              <span>Low</span>
              {HEAT_COLORS.map((c, idx) => (
                <span key={idx} className="nx-heat-legend-dot" style={{ backgroundColor: c }} />
              ))}
              <span>High</span>
            </span>
          </footer>
        </section>
      </div>
    </div>
  );
};
