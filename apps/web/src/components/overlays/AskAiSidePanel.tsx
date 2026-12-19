import { useState } from 'react';
import { AtSign, CheckCircle2, Send, Sparkles, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { GlobalScope } from '@/lib/scope';
import { formatModeLabel, formatPeriodLabel } from '@/lib/scope';

export interface AskAiSidePanelProps {
  open: boolean;
  onClose: () => void;
  scope: GlobalScope;
  runId: string;
}

export function AskAiSidePanel({ open, onClose, scope, runId }: AskAiSidePanelProps) {
  const [prompt, setPrompt] = useState('');
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!open) return null;

  return (
    <aside
      aria-label="Ask AI contextual panel"
      className="fixed inset-y-0 right-0 z-30 flex w-full sm:w-[380px] shrink-0 flex-col border-l border-separator bg-bg-page shadow-[var(--shadow-overlay)] lg:static lg:shadow-none"
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-separator px-4">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-text-primary" strokeWidth={1.5} />
          <h2 className="text-[14px] font-semibold text-text-primary">Ask AI</h2>
          <Badge tone="neutral">Read-only</Badge>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Ask AI panel"
          className="inline-flex size-7 items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken hover:text-text-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
        >
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* Inherited scope chips (never mutates parent URL/filter — AI-13) */}
      <div className="shrink-0 border-b border-separator bg-bg-surface px-4 py-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
          Inherited context
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Badge tone="neutral">{formatModeLabel(scope.mode)}</Badge>
          <Badge tone="neutral">{formatPeriodLabel(scope.period)}</Badge>
          <Badge tone="neutral" className="font-mono text-[11px]">
            {runId}
          </Badge>
        </div>
      </div>

      {/* Structured AI output (Observation / Hypothesis / Suggested Test) */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
        <div className="rounded-[var(--radius-card)] border border-separator bg-bg-surface p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
            Observation
          </p>
          <p className="mt-1 text-[13px] leading-[1.5] text-text-primary text-pretty">
            Pada Serum A 30 ml, mention bertema <span className="font-medium">tutup bocor</span>{' '}
            naik dari <span className="tabular-nums font-medium">1/20 (5%)</span> ke{' '}
            <span className="tabular-nums font-medium">4/20 (20%)</span>. Volume terjual tercatat{' '}
            <span className="tabular-nums font-medium">70 unit</span> (pembagi terpisah).
          </p>
        </div>

        <div className="rounded-[var(--radius-card)] border border-separator bg-bg-page p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
            Hypothesis
          </p>
          <p className="mt-1 text-[13px] leading-[1.5] text-text-secondary text-pretty">
            Keluhan dapat berasal dari satu batch tutup botol atau pengemasan pengiriman pada salah satu toko, bukan seluruh katalog.
          </p>
        </div>

        <div className="rounded-[var(--radius-card)] border border-separator bg-bg-page p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-text-muted">
            Suggested Test
          </p>
          <p className="mt-1 text-[13px] leading-[1.5] text-text-secondary text-pretty">
            Tinjau bukti ulasan per toko selama 14 hari sebelum mengubah desain botol. Simpan sebagai tindakan di Decisions hanya bila pemilik dan tanggal evaluasi sudah ditetapkan.
          </p>

          {savedNotice ? (
            <div className="mt-3 flex items-center gap-1.5 rounded-[var(--radius-control)] border border-positive-border bg-positive-subtle px-2.5 py-2 text-[12px] font-medium text-positive-text">
              <CheckCircle2 className="size-4 shrink-0" strokeWidth={1.5} />
              <span>Draft tindakan tersimpan ke Decisions (simulasi).</span>
            </div>
          ) : confirmSaveOpen ? (
            <div className="mt-3 rounded-[var(--radius-control)] border border-border-default bg-bg-surface p-2.5">
              <p className="text-[12px] font-medium text-text-primary">
                Konfirmasi simpan ke Decisions?
              </p>
              <p className="mt-0.5 text-[11px] text-text-muted">
                AI tidak menulis ke toko. Tindakan ini terikat ke{' '}
                <span className="font-mono">{runId}</span>.
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setConfirmSaveOpen(false);
                    setSavedNotice(true);
                  }}
                >
                  Confirm &amp; Save
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmSaveOpen(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => setConfirmSaveOpen(true)}
            >
              Save action to Decisions
            </Button>
          )}
        </div>
      </div>

      {/* Braintrust-style @context composer */}
      <div className="shrink-0 border-t border-separator bg-bg-surface p-3">
        <div className="rounded-[var(--radius-card)] border border-border-input bg-bg-page p-2">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask follow-up question, use @ to tag product or store..."
            aria-label="Ask AI follow-up question"
            className="w-full resize-none bg-transparent text-base sm:text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-text-muted">
              <AtSign className="size-3.5" strokeWidth={1.5} />
              <span>Filter halaman asal tidak diubah</span>
            </span>
            <Button
              variant="primary"
              size="sm"
              disabled={!prompt.trim()}
              onClick={() => setPrompt('')}
            >
              <Send className="size-3.5" strokeWidth={1.5} />
              <span>Send</span>
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}
