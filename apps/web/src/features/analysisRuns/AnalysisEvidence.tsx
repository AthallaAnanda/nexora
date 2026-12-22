import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { modelLabel } from './modelLabels';
import { VoiceAspectBadges, voiceAspect } from './voiceAspects';

const input = 'min-w-0 rounded-md border border-border-input bg-bg-page px-2 py-1.5';
export type EvidenceContext = Pick<NonNullable<operations['listAnalysisEvidence']['parameters']['query']>,
  'rule' | 'topic' | 'platform' | 'period' | 'thread' | 'thread_platform' | 'exclude_thread' | 'exclude_thread_platform' |
  'benchmark_own' | 'competitor_product'> & { title: string };

function sourceLink(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function AnalysisEvidence({ workspaceId, userId, runId, kind, product, store, timezone, aspect, unmappedProduct, context, close }: {
  workspaceId: string;
  userId: string;
  runId: string;
  kind: string;
  product?: string;
  store?: string;
  timezone: string;
  aspect?: string;
  unmappedProduct?: boolean;
  context?: EvidenceContext;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [filters, setFilters] = useState({ include: '', exclude: '', period: '', rating: '', sentiment: '' as '' | 'unclassified' });
  const [cursors, setCursors] = useState<string[]>([]);
  const after = cursors.at(-1);
  const { title, ...scopeQuery } = context ?? {};
  const evidence = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, runId, kind, product, store, aspect, unmappedProduct, filters, scopeQuery, after],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/evidence', {
        params: { path: { workspaceId, runId }, query: { kind: kind === 'all' || kind === 'cap-leak' ? undefined : kind, signal: kind === 'cap-leak' ? 'cap-leak' : undefined, product, store, aspect, unmapped_product: unmappedProduct, ...filters, ...scopeQuery, sentiment: filters.sentiment || undefined, after } },
        signal,
      });
      if (!data) throw new Error(response.status === 404 ? 'Hasil tidak tersedia atau izin sumber telah dicabut.' : 'Bukti belum dapat dimuat.');
      return data;
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchInterval: 15_000,
  });
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);

  function update(field: keyof typeof filters, value: string) {
    setCursors([]);
    setFilters((previous) => field === 'sentiment' ? { ...previous, sentiment: value === 'unclassified' ? value : '' } : { ...previous, [field]: value });
  }

  return (
    <dialog ref={dialog} aria-labelledby="analysis-evidence-heading"
      onCancel={(event) => { event.preventDefault(); close(); }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl overflow-y-auto bg-bg-page p-4 text-text-primary backdrop:bg-bg-overlay">
      <header className="flex items-center justify-between gap-3 border-b border-separator pb-3">
        <h2 id="analysis-evidence-heading" className="text-lg font-semibold">Evidence · {title ?? (aspect ? voiceAspect(aspect).label : 'Conversation Explorer')}</h2>
        <Button onClick={close}>Tutup bukti</Button>
      </header>
      <div className="grid gap-2 py-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs">Include<input maxLength={200} className={input} value={filters.include} onChange={(event) => update('include', event.target.value)} /></label>
        <label className="grid gap-1 text-xs">Exclude<input maxLength={200} className={input} value={filters.exclude} onChange={(event) => update('exclude', event.target.value)} /></label>
        {!context && <label className="grid gap-1 text-xs">Periode bukti
          <select className={input} value={filters.period} onChange={(event) => update('period', event.target.value)}>
            <option value="">Periode run</option><option value="previous">Periode pembanding</option><option value="all">Keduanya</option>
          </select>
        </label>}
        {(kind === 'review' || kind === 'all') && <label className="grid gap-1 text-xs">Rating
          <select className={input} value={filters.rating} onChange={(event) => update('rating', event.target.value)}>
            <option value="">Semua rating</option>{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} bintang</option>)}
          </select>
        </label>}
        {!aspect && (kind === 'mention' || kind === 'all' || kind === 'cap-leak') && <label className="grid gap-1 text-xs">Klasifikasi aspek
          <select className={input} value={filters.sentiment} onChange={(event) => update('sentiment', event.target.value)}>
            <option value="">Semua aspek</option><option value="unclassified">Belum terklasifikasi</option>
          </select>
        </label>}
        <Button className="self-end" onClick={() => { setFilters({ include: '', exclude: '', period: '', rating: '', sentiment: '' as '' | 'unclassified' }); setCursors([]); }}>Reset filter</Button>
      </div>
      {evidence.isPending && <p role="status">Memuat bukti…</p>}
      {evidence.isError && <p role="alert">{evidence.error.message}</p>}
      {evidence.data && !evidence.isError && (
        <>
          <p role="status" className="mb-2 text-sm">{evidence.data.total} bukti</p>
          {evidence.data.records.length > 0 ? <div className="overflow-x-auto">
            <DataTable className="min-w-[440px] text-left">
              <thead><tr><th scope="col">Sumber</th><th scope="col">Produk / SKU</th><th scope="col">Bukti</th></tr></thead>
              <tbody>{evidence.data.records.map((row) => {
                const url = sourceLink(row.source_url);
                return <tr key={row.id}>
                  <td>{row.platform}<small className="block">{row.published_at ? new Date(row.published_at).toLocaleString('id-ID', { timeZone: timezone }) : row.happened_on}</small></td>
                  <td>{row.product_name ?? 'Belum dipetakan'}<small className="block">{[row.store_name, row.sku, row.variant_name].filter(Boolean).join(' · ')}</small></td>
                  <td className="break-words">
                    {row.kind === 'review' && <p className="text-xs text-text-muted">Pembeli tersamarkan</p>}
                    {row.kind === 'sale' && <p>{row.units} unit · {row.listing_revision ? `mapping v${row.listing_revision}` : 'tanpa mapping'}</p>}
                    {row.rating !== null && row.rating !== undefined && <p>{row.rating}/5</p>}
                    {row.body && <p className="whitespace-pre-wrap">{row.body}</p>}
                    <VoiceAspectBadges aspects={row.voice_aspects} />
                    {row.model_labels && <p className="text-xs text-text-muted">
                      Label model · {[row.model_labels.sentiment, ...row.model_labels.topics, ...row.model_labels.aspects, ...row.model_labels.needs].map(modelLabel).join(' · ')}
                    </p>}
                    <small className="block break-all text-text-muted">{url ? <a className="nexora-link" href={url} target="_blank" rel="noreferrer">{row.reference}</a> : row.reference} · v{row.source_revision}</small>
                  </td>
                </tr>;
              })}</tbody>
            </DataTable>
          </div> : <p>Tidak ada bukti untuk filter ini.</p>}
          <div className="mt-3 flex gap-2">
            <Button disabled={!after} onClick={() => setCursors((previous) => previous.slice(0, -1))}>Sebelumnya</Button>
            <Button disabled={evidence.data.next === null} onClick={() => {
              const next = evidence.data.next;
              if (next !== null) setCursors((previous) => [...previous, String(next)]);
            }}>Berikutnya</Button>
          </div>
        </>
      )}
    </dialog>
  );
}
