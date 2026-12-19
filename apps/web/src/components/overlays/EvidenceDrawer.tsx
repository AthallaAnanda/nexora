import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';

export type EvidenceSentiment = 'all' | 'positive' | 'neutral' | 'negative';

export interface EvidenceRecord {
  id: string;
  source: 'TikTok' | 'Instagram' | 'Shopee' | 'TikTok Shop';
  authorLabel: string;
  productName: string;
  timestamp: string;
  sentiment: Exclude<EvidenceSentiment, 'all'>;
  theme: string;
  quote: string;
  highlightedPhrase?: string;
  isSimulated: boolean;
  sourceUrlLabel: string;
}

export interface EvidenceContext {
  cardId: string;
  title: string;
  originPage: string;
  runId: string;
  denominatorLabel: string;
  records: EvidenceRecord[];
}

export interface EvidenceDrawerProps {
  context: EvidenceContext | null;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
}

const SENTIMENT_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'positive', label: 'Positive' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'negative', label: 'Negative' },
] as const;

export function EvidenceDrawer({ context, onClose, triggerRef }: EvidenceDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const [includeTerm, setIncludeTerm] = useState('');
  const [excludeTerm, setExcludeTerm] = useState('');
  const [sentimentFilter, setSentimentFilter] = useState<EvidenceSentiment>('all');

  // Reset local Conversation Explorer filters whenever a different card is opened (PRD §5.3 / Hierarchy)
  useEffect(() => {
    setIncludeTerm('');
    setExcludeTerm('');
    setSentimentFilter('all');
  }, [context?.cardId]);

  useEffect(() => {
    if (!context) return;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [context, onClose, triggerRef]);

  const filteredRecords = useMemo(() => {
    if (!context) return [];
    const inc = includeTerm.trim().toLowerCase();
    const exc = excludeTerm.trim().toLowerCase();

    return context.records.filter((record) => {
      if (sentimentFilter !== 'all' && record.sentiment !== sentimentFilter) return false;
      const haystack = `${record.quote} ${record.theme} ${record.productName} ${record.source}`.toLowerCase();
      if (inc && !haystack.includes(inc)) return false;
      if (exc && haystack.includes(exc)) return false;
      return true;
    });
  }, [context, includeTerm, excludeTerm, sentimentFilter]);

  if (!context) return null;

  const handleClose = () => {
    onClose();
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="evidence-drawer-title">
      <div
        className="fixed inset-0 bg-[var(--color-bg-overlay)]"
        aria-hidden="true"
        onClick={handleClose}
      />

      <section className="relative z-10 flex h-full w-full md:w-[560px] flex-col bg-bg-raised border-l border-separator shadow-[var(--shadow-overlay)]">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-separator px-4 py-3.5 md:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex md:hidden items-center gap-1 rounded-[var(--radius-control)] border border-border-default px-2 py-1 text-[12px] font-medium text-text-primary cursor-pointer"
              >
                <ArrowLeft className="size-3.5" strokeWidth={1.5} />
                <span>Back</span>
              </button>
              <span className="text-[12px] font-medium text-text-muted">
                {context.originPage} &rsaquo; View Evidence
              </span>
            </div>
            <h2
              id="evidence-drawer-title"
              className="mt-1 text-[18px] font-semibold leading-[1.3] tracking-[-0.015em] text-text-primary text-balance"
            >
              {context.title}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-text-secondary">
              <span className="tabular-nums">{context.denominatorLabel}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="font-mono text-[11px] font-medium text-text-muted">
                {context.runId}
              </span>
              <Badge tone="simulated">Simulated</Badge>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            aria-label="Close evidence drawer"
            className="hidden md:inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken hover:text-text-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Local Conversation Explorer filters */}
        <div className="shrink-0 space-y-2.5 border-b border-separator bg-bg-surface px-4 py-3 md:px-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-muted"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={includeTerm}
                onChange={(e) => setIncludeTerm(e.target.value)}
                placeholder="Include term..."
                aria-label="Include term"
                className="h-8 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page pl-8 pr-2.5 text-base sm:text-[13px] text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
              />
            </div>
            <input
              type="text"
              value={excludeTerm}
              onChange={(e) => setExcludeTerm(e.target.value)}
              placeholder="Exclude term (e.g. giveaway)..."
              aria-label="Exclude term"
              className="h-8 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl<EvidenceSentiment>
              ariaLabel="Filter evidence by sentiment"
              value={sentimentFilter}
              options={SENTIMENT_OPTIONS}
              onChange={setSentimentFilter}
              size="xs"
            />
            <span className="tabular-nums text-[12px] text-text-muted">
              Showing {filteredRecords.length} of {context.records.length} records
            </span>
          </div>
        </div>

        {/* Evidence list */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-5 space-y-3">
          {filteredRecords.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-separator bg-bg-surface p-6 text-center">
              <p className="text-[13px] font-medium text-text-primary">No matching evidence</p>
              <p className="mt-1 text-[12px] text-text-muted">
                Filter lokal tidak menemukan rekaman dalam cakupan kartu ini. Hapus filter untuk melihat kembali {context.records.length} bukti awal.
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => {
                  setIncludeTerm('');
                  setExcludeTerm('');
                  setSentimentFilter('all');
                }}
              >
                Reset local filters
              </Button>
            </div>
          ) : (
            filteredRecords.map((record) => (
              <article
                key={record.id}
                className="rounded-[var(--radius-card)] border border-separator bg-bg-page p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="neutral">{record.source}</Badge>
                    <Badge
                      tone={
                        record.sentiment === 'positive'
                          ? 'positive'
                          : record.sentiment === 'negative'
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      {record.sentiment}
                    </Badge>
                    <span className="text-[12px] font-medium text-text-secondary">
                      {record.theme}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] text-text-muted">{record.timestamp}</span>
                </div>

                <p className="mt-2.5 text-[14px] leading-[1.5] text-text-primary text-pretty">
                  {renderHighlightedQuote(record.quote, record.highlightedPhrase, record.sentiment)}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-separator pt-2 text-[12px] text-text-muted">
                  <span>
                    <span className="font-medium text-text-secondary">{record.productName}</span>
                    {' · '}
                    <span>{record.authorLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                    <span>{record.id}</span>
                    <ExternalLink className="size-3" strokeWidth={1.5} aria-hidden="true" />
                  </span>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function renderHighlightedQuote(
  quote: string,
  phrase: string | undefined,
  sentiment: Exclude<EvidenceSentiment, 'all'>,
) {
  if (!phrase) return quote;
  const idx = quote.toLowerCase().indexOf(phrase.toLowerCase());
  if (idx === -1) return quote;

  const before = quote.slice(0, idx);
  const match = quote.slice(idx, idx + phrase.length);
  const after = quote.slice(idx + phrase.length);

  const highlightClass =
    sentiment === 'positive'
      ? 'bg-positive-subtle text-positive-text rounded px-1 py-0.5 font-medium'
      : sentiment === 'negative'
        ? 'bg-danger-subtle text-danger-text rounded px-1 py-0.5 font-medium'
        : 'bg-bg-sunken text-text-primary rounded px-1 py-0.5 font-medium';

  return (
    <>
      {before}
      <mark className={highlightClass}>{match}</mark>
      {after}
    </>
  );
}
