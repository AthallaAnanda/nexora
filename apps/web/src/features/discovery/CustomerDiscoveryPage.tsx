import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ExternalLink,
  Lock,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import {
  INITIAL_DISCOVERY_THREADS,
  type AssignmentStatus,
  type ConversationIntent,
  type DiscoveryThread,
} from '@/features/discovery/mockDiscoveryData';

type RolePreview = 'owner' | 'sales-admin';

function computeMinutesDiff(startHm: string, endHm: string): number | null {
  const [sh, sm] = startHm.split(':').map(Number);
  const [eh, em] = endHm.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return null;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff >= 0 ? diff : null;
}

export function CustomerDiscoveryPage() {
  const { openEvidence, runId } = useShellOverlays();
  const [threads, setThreads] = useState<DiscoveryThread[]>(INITIAL_DISCOVERY_THREADS);
  const [rolePreview, setRolePreview] = useState<RolePreview>('owner');
  const [query, setQuery] = useState('mini minggu ini kecuali giveaway');
  const [excludeGiveaway, setExcludeGiveaway] = useState(true);
  const [excludeResolved, setExcludeResolved] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'All' | AssignmentStatus>('All');
  const [selectedId, setSelectedId] = useState<string>(INITIAL_DISCOVERY_THREADS[0].id);

  // Thread editors
  const [noteInput, setNoteInput] = useState('');
  const [replyTimeHm, setReplyTimeHm] = useState('09:18');
  const [replyRef, setReplyRef] = useState('');
  const [linkClickedNotice, setLinkClickedNotice] = useState(false);

  const visibleThreads = useMemo(() => {
    const q = query
      .toLowerCase()
      .replace('kecuali giveaway', '')
      .replace('minggu ini', '')
      .trim();

    return threads.filter((t) => {
      // CAT-12: Sales Admin restricted strictly to assigned store scope (Toko A only)
      if (rolePreview === 'sales-admin' && t.storeId !== 'toko-a') return false;
      if (excludeGiveaway && t.intent === 'Giveaway') return false;
      if (excludeResolved && t.intent === 'Resolved') return false;
      if (statusFilter !== 'All' && t.assignmentStatus !== statusFilter) return false;
      if (q) {
        const hay = `${t.originalQuote} ${t.candidateSku} ${t.platform} ${t.intent}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [threads, rolePreview, excludeGiveaway, excludeResolved, statusFilter, query]);

  const activeThread =
    visibleThreads.find((t) => t.id === selectedId) ?? visibleThreads[0] ?? null;

  const patchThread = (id: string, patch: Partial<DiscoveryThread>) => {
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !noteInput.trim()) return;
    patchThread(activeThread.id, {
      notes: [
        ...activeThread.notes,
        {
          id: `note-${Date.now()}`,
          author: rolePreview === 'sales-admin' ? 'Rina' : 'Owner',
          timestamp: 'Just now',
          text: noteInput.trim(),
        },
      ],
    });
    setNoteInput('');
  };

  const handleRecordResponse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const minutes = computeMinutesDiff(activeThread.questionTimeHm, replyTimeHm);
    patchThread(activeThread.id, {
      assignmentStatus: 'Resolved',
      responseTimeMinutes: minutes,
      responseOrigin: 'Manual unverified',
      responseLoggedAt: `Dicatat sekarang (dijawab ${replyTimeHm} WIB)`,
      responseReference: replyRef.trim() || 'MANUAL-LOG',
      overdue24h: false,
    });
    setReplyRef('');
  };

  const statusTone = (status: AssignmentStatus) => {
    if (status === 'Resolved') return 'positive' as const;
    if (status === 'Unresponded') return 'danger' as const;
    if (status === 'Transferred' || status === 'Unassigned') return 'warning' as const;
    return 'neutral' as const;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-text-primary">
            Customer Discovery
          </h1>
          <p className="mt-1 text-[13px] text-text-secondary">
            Antrean respons berdasarkan <span className="font-medium text-text-primary">Assignment Status</span>. Waktu jawaban dipisahkan dari waktu pencatatan (DISC-04).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="simulated">Simulated</Badge>
          <SegmentedControl<RolePreview>
            ariaLabel="Preview permission scope"
            value={rolePreview}
            options={[
              { value: 'owner', label: 'Owner / Editor' },
              { value: 'sales-admin', label: 'Sales Admin (Toko A)' },
            ]}
            onChange={(val) => {
              setRolePreview(val);
              setLinkClickedNotice(false);
            }}
            size="xs"
          />
        </div>
      </div>

      {/* Role restriction notice (CAT-12) */}
      {rolePreview === 'sales-admin' ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border border-border-default bg-bg-surface px-3.5 py-2 text-[12px] text-text-secondary">
          <Lock className="size-3.5 shrink-0 text-text-primary" strokeWidth={1.5} />
          <span>
            Mode <span className="font-semibold text-text-primary">Sales Admin</span> aktif (CAT-12): hanya menampilkan tugas Toko A. Akses ke toko lain, katalog internal, ekspor, dan billing ditolak di server.
          </span>
        </div>
      ) : null}

      {/* Natural language search & editable interpreted chips (SEARCH-01) */}
      <Card className="p-3 space-y-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pertanyaan, mis. sunscreen mini minggu ini kecuali giveaway"
            aria-label="Search customer questions"
            className="h-9 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page pl-9 pr-3 text-base sm:text-[13px] text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="text-text-muted">Interpreted filters:</span>
          <button
            type="button"
            onClick={() => setExcludeGiveaway((v) => !v)}
            className={[
              'rounded-full border px-2.5 py-0.5 font-medium cursor-pointer transition-colors',
              excludeGiveaway
                ? 'border-accent-solid bg-accent-solid text-text-on-accent'
                : 'border-border-default bg-bg-page text-text-secondary hover:bg-bg-sunken',
            ].join(' ')}
          >
            {excludeGiveaway ? '✓ ' : ''}Exclude: giveaway
          </button>
          <button
            type="button"
            onClick={() => setExcludeResolved((v) => !v)}
            className={[
              'rounded-full border px-2.5 py-0.5 font-medium cursor-pointer transition-colors',
              excludeResolved
                ? 'border-accent-solid bg-accent-solid text-text-on-accent'
                : 'border-border-default bg-bg-page text-text-secondary hover:bg-bg-sunken',
            ].join(' ')}
          >
            {excludeResolved ? '✓ ' : ''}Exclude: resolved
          </button>
          <span className="rounded-full border border-separator bg-bg-surface px-2.5 py-0.5 text-text-secondary">
            Window: This week
          </span>
          <span className="ml-auto tabular-nums text-text-muted">
            {visibleThreads.length} questions shown
          </span>
        </div>
      </Card>

      {/* Quo-inspired 3-pane workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left pane: Assignment Status Queue */}
        <Card className="lg:col-span-4 overflow-hidden">
          <div className="border-b border-separator bg-bg-surface p-2.5">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
              Assignment Status
            </p>
            <div className="flex flex-wrap gap-1">
              {(['All', 'Unassigned', 'Assigned', 'Unresponded', 'Transferred', 'Resolved'] as const).map(
                (st) => {
                  const active = st === statusFilter;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={[
                        'rounded-[var(--radius-control)] px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors',
                        active
                          ? 'bg-accent-solid text-text-on-accent'
                          : 'bg-bg-page border border-separator text-text-secondary hover:text-text-primary',
                      ].join(' ')}
                    >
                      {st}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          <div className="divide-y divide-separator max-h-[540px] overflow-y-auto overscroll-contain">
            {visibleThreads.length === 0 ? (
              <p className="p-4 text-[13px] text-text-muted">
                Tidak ada pertanyaan pada filter aktif.
              </p>
            ) : (
              visibleThreads.map((item) => {
                const selected = item.id === activeThread?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setLinkClickedNotice(false);
                    }}
                    className={[
                      'w-full p-3.5 text-start transition-colors cursor-pointer',
                      selected ? 'bg-accent-subtle' : 'bg-bg-page hover:bg-bg-surface',
                    ].join(' ')}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[12px] font-semibold text-text-primary">
                        {item.platform} · {item.authorHandle}
                      </span>
                      <Badge tone={statusTone(item.assignmentStatus)}>
                        {item.assignmentStatus}
                      </Badge>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.4] text-text-secondary">
                      &ldquo;{item.originalQuote}&rdquo;
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                      <span className="tabular-nums">{item.questionAt}</span>
                      {item.overdue24h ? (
                        <Badge tone="danger" icon={<AlertTriangle className="size-3" strokeWidth={1.5} />}>
                          &gt;24h SLA
                        </Badge>
                      ) : null}
                      {item.responseOrigin === 'Manual unverified' ? (
                        <Badge tone="warning">Unverified</Badge>
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Center pane: Original Quote (Immutable) + Internal Notes + Record Response */}
        <Card className="lg:col-span-5">
          {!activeThread ? (
            <div className="p-6 text-[13px] text-text-muted">Pilih satu pertanyaan dari antrean kiri.</div>
          ) : (
            <div className="divide-y divide-separator">
              <div className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-semibold text-text-primary">
                      {activeThread.authorHandle}
                    </p>
                    <p className="text-[12px] text-text-muted">
                      {activeThread.platform} · {activeThread.storeName} · {activeThread.questionAt}
                    </p>
                  </div>
                  <Badge tone={activeThread.intent === 'Order / Service Issue' ? 'warning' : 'neutral'}>
                    {activeThread.intent}
                  </Badge>
                </div>

                <div className="rounded-[var(--radius-card)] border border-separator bg-bg-surface p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                    Original source quote (read-only)
                  </p>
                  <p className="mt-1 text-[14px] leading-[1.5] text-text-primary text-pretty">
                    &ldquo;{activeThread.originalQuote}&rdquo;
                  </p>
                  <p className="mt-1.5 text-[11px] text-text-muted">{activeThread.intentReason}</p>
                </div>

                {/* Human intent correction without modifying original quote */}
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <label htmlFor="intent-override" className="text-text-muted">
                    Correct intent label:
                  </label>
                  <select
                    id="intent-override"
                    value={activeThread.intent}
                    onChange={(e) =>
                      patchThread(activeThread.id, {
                        intent: e.target.value as ConversationIntent,
                      })
                    }
                    className="h-7 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-base sm:text-[12px] text-text-primary"
                  >
                    <option value="Buying Intent">Buying Intent</option>
                    <option value="Order / Service Issue">Order / Service Issue</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Giveaway">Giveaway</option>
                  </select>
                </div>
              </div>

              {/* Internal @mention notes (prevents duplicate replies — SEARCH-02) */}
              <div className="p-4 space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                  Internal team notes
                </p>
                {activeThread.notes.length === 0 ? (
                  <p className="text-[12px] text-text-muted">Belum ada catatan internal.</p>
                ) : (
                  <div className="space-y-2">
                    {activeThread.notes.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-[var(--radius-control)] border border-separator bg-bg-surface px-3 py-2 text-[12px]"
                      >
                        <div className="flex items-center justify-between text-text-muted">
                          <span className="font-semibold text-text-primary">{n.author}</span>
                          <span className="tabular-nums text-[11px]">{n.timestamp}</span>
                        </div>
                        <p className="mt-0.5 text-text-secondary">{n.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddNote} className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add internal note (@mention teammate)..."
                    aria-label="Add internal note"
                    className="h-8 flex-1 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[12px] text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
                  />
                  <Button variant="secondary" size="sm" type="submit" disabled={!noteInput.trim()}>
                    <Send className="size-3.5" strokeWidth={1.5} />
                    <span>Note</span>
                  </Button>
                </form>
              </div>

              {/* Record human response form (DISC-04) */}
              <div className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                    First human response (DISC-04)
                  </p>
                  {activeThread.responseOrigin ? (
                    <Badge
                      tone={activeThread.responseOrigin === 'Verified from source' ? 'positive' : 'warning'}
                      icon={
                        activeThread.responseOrigin === 'Verified from source' ? (
                          <ShieldCheck className="size-3" strokeWidth={1.5} />
                        ) : (
                          <AlertTriangle className="size-3" strokeWidth={1.5} />
                        )
                      }
                    >
                      {activeThread.responseOrigin}
                    </Badge>
                  ) : null}
                </div>

                {activeThread.responseTimeMinutes !== null ? (
                  <div className="rounded-[var(--radius-control)] border border-positive-border bg-positive-subtle p-2.5 text-[12px] text-positive-text">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="size-3.5" strokeWidth={1.5} />
                      <span className="tabular-nums">
                        Response time: {activeThread.responseTimeMinutes} minutes
                      </span>
                    </div>
                    <p className="mt-0.5 text-text-secondary">
                      {activeThread.responseLoggedAt} · Ref:{' '}
                      <span className="font-mono text-[11px]">{activeThread.responseReference}</span>
                    </p>
                  </div>
                ) : null}

                <form onSubmit={handleRecordResponse} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="reply-time" className="mb-1 block text-[11px] text-text-muted">
                      Actual reply (WIB)
                    </label>
                    <input
                      id="reply-time"
                      type="text"
                      value={replyTimeHm}
                      onChange={(e) => setReplyTimeHm(e.target.value)}
                      placeholder="09:12"
                      className="h-8 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-base sm:text-[12px] tabular-nums text-text-primary"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="reply-ref" className="mb-1 block text-[11px] text-text-muted">
                      Reference ID
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="reply-ref"
                        type="text"
                        value={replyRef}
                        onChange={(e) => setReplyRef(e.target.value)}
                        placeholder="e.g. TT-REP-9012"
                        className="h-8 flex-1 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-base sm:text-[12px] font-mono text-text-primary"
                      />
                      <Button variant="primary" size="sm" type="submit">
                        Log reply
                      </Button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}
        </Card>

        {/* Right pane: Candidate SKU & Assignment Controls */}
        <Card className="lg:col-span-3">
          {!activeThread ? (
            <div className="p-4 text-[13px] text-text-muted">No thread selected.</div>
          ) : (
            <div className="divide-y divide-separator p-4 space-y-4">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
                  Candidate SKU
                </p>
                <p className="text-[13px] font-semibold text-text-primary">
                  {activeThread.candidateSku}
                </p>
                <p className="text-[12px] text-text-secondary">{activeThread.skuFitNote}</p>
              </div>

              <div className="pt-3 space-y-2">
                <label
                  htmlFor="assignment-select"
                  className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted"
                >
                  Assignment Status
                </label>
                <select
                  id="assignment-select"
                  value={activeThread.assignmentStatus}
                  onChange={(e) =>
                    patchThread(activeThread.id, {
                      assignmentStatus: e.target.value as AssignmentStatus,
                    })
                  }
                  className="h-8 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-base sm:text-[13px] text-text-primary"
                >
                  <option value="Unassigned">Unassigned</option>
                  <option value="Assigned">Assigned</option>
                  <option value="Unresponded">Unresponded</option>
                  <option value="Transferred">Transferred</option>
                  <option value="Resolved">Resolved</option>
                </select>
                <p className="text-[11px] text-text-muted">
                  Assignee: {activeThread.assignee ?? 'Not assigned'}
                </p>
              </div>

              <div className="pt-3 space-y-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() =>
                    patchThread(activeThread.id, {
                      assignmentStatus: 'Transferred',
                      intent: 'Order / Service Issue',
                      assignee: 'CS Queue',
                    })
                  }
                >
                  <ArrowRightLeft className="size-3.5" strokeWidth={1.5} />
                  <span>Transfer to service queue</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => setLinkClickedNotice(true)}
                >
                  <ExternalLink className="size-3.5" strokeWidth={1.5} />
                  <span>Open original thread</span>
                </Button>
                {linkClickedNotice ? (
                  <p className="text-[11px] text-warning-text">
                    Tautan dibuka tidak dihitung sebagai respons manusia pertama (SEARCH-02).
                  </p>
                ) : null}

                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={(event) =>
                    openEvidence(
                      {
                        cardId: `disc-ev-${activeThread.id}`,
                        title: `Discovery · ${activeThread.authorHandle}`,
                        originPage: 'Customer Discovery',
                        runId,
                        denominatorLabel: `${activeThread.platform} · ${activeThread.storeName}`,
                        records: getEvidenceByIds(activeThread.evidenceIds),
                      },
                      event.currentTarget,
                    )
                  }
                >
                  View Evidence
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
