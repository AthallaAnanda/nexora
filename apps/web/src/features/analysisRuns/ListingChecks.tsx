import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

type ListingCheck = components['schemas']['AnalysisListingChecks']['records'][number];
const topicLabel = { size: 'ukuran', usage: 'cara pakai', composition: 'komposisi' } as const;
const platformLabel = { shopee: 'Shopee', tiktok_shop: 'TikTok Shop', tokopedia: 'Tokopedia' } as const;

function recommendation(row: ListingCheck) {
  if (row.recommendation === 'test_title') return `Uji pencantuman ukuran ${row.size_label} pada judul.`;
  if (row.recommendation === 'size_in_title') return `Judul sudah mencantumkan ukuran ${row.size_label}.`;
  if (row.recommendation === 'review_description') return `Periksa apakah deskripsi sudah menjelaskan ${topicLabel[row.topic]} dari atribut listing.`;
  if (row.recommendation === 'attribute_in_description') return `Deskripsi memuat teks ${topicLabel[row.topic]} dari atribut listing.`;
  if (!row.observed_at) return 'Snapshot listing belum tersedia. Periksa listing secara manual.';
  return 'Periksa judul, deskripsi, dan atribut secara manual.';
}

export function ListingChecks({ workspaceId, userId, runId, product, timezone }: {
  workspaceId: string;
  userId: string;
  runId: string;
  product?: string;
  timezone: string;
}) {
  const cache = useQueryClient();
  const section = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  const [cursors, setCursors] = useState<string[]>([]);
  const after = cursors.at(-1);
  const query = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, 'listing-checks', runId, product, after],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/listing-checks', {
        params: { path: { workspaceId, runId }, query: { product, after } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Run tidak tersedia atau izin sumber telah dicabut.' : 'Pemeriksaan listing belum dapat dimuat.');
      return data;
    },
    gcTime: 0,
    retry: false,
    refetchInterval: 15_000,
  });
  const date = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: timezone });
  useEffect(() => {
    if (hash === '#listing-checks') {
      section.current?.focus({ preventScroll: true });
      section.current?.scrollIntoView({ block: 'start' });
    }
  }, [hash]);

  return <section ref={section} id="listing-checks" tabIndex={-1} className="scroll-mt-4" aria-label="Pemeriksaan informasi listing">
    <Card>
      <CardHeader title="Pemeriksaan informasi listing" subtitle="Pertanyaan ukuran, cara pakai, dan komposisi dari ulasan marketplace yang terhubung ke listing dan toko." />
      <CardBody>
        {query.isPending && <p role="status" className="text-sm">Memuat pemeriksaan listing…</p>}
        {query.isError && <p role="alert" className="text-sm">{query.error.message}</p>}
        {!query.isError && query.data && <>
          {query.data.records.length === 0 && <p className="text-sm text-text-muted">Belum ada pemeriksaan listing pada cakupan ini.</p>}
          <ul className="divide-y divide-separator">
            {query.data.records.map((row) => <li key={row.id} className="space-y-2 py-3 text-sm first:pt-0">
              <p className="break-words font-medium">{row.product_name} · {row.store_name}</p>
              <p className="break-words text-xs text-text-muted">{platformLabel[row.platform ?? 'shopee']} · Listing {row.listing_reference} · {row.question_count} ulasan dengan pertanyaan {topicLabel[row.topic ?? 'size']}</p>
              <p>{recommendation(row)}</p>
              <details>
                <summary className="w-fit cursor-pointer font-medium">Lihat bukti {topicLabel[row.topic ?? 'size']} · Listing {row.listing_reference}</summary>
                <div className="mt-2 space-y-3 break-words">
                  {row.observed_at && <dl className="space-y-2 text-xs">
                    <div><dt className="font-medium">Judul listing</dt><dd>{row.title ?? '—'}</dd></div>
                    <div><dt className="font-medium">Deskripsi listing</dt><dd className="whitespace-pre-wrap">{row.description ?? '—'}</dd></div>
                    {row.attributes?.map(({ name, value }, index) => <div key={index}><dt className="font-medium">{name}</dt><dd>{value}</dd></div>)}
                    <div><dt className="font-medium">Snapshot listing</dt><dd>{date(row.observed_at)} · {row.content_profile} v{row.content_revision}</dd></div>
                  </dl>}
                  <div>
                    <p className="text-xs font-medium">Contoh ulasan ({row.samples.length} dari {row.question_count})</p>
                    <ul className="mt-1 space-y-2">
                      {row.samples.map((sample) => <li key={sample.reference}>
                        <blockquote className="whitespace-pre-wrap">{sample.body}</blockquote>
                        <p className="text-xs text-text-muted">Ulasan {sample.reference}{sample.published_at && ` · ${date(sample.published_at)}`}</p>
                      </li>)}
                    </ul>
                  </div>
                </div>
              </details>
            </li>)}
          </ul>
          {(after || query.data.next) && <div className="mt-3 flex gap-2">
            <Button size="sm" disabled={!after} onClick={() => setCursors((previous) => previous.slice(0, -1))}>Sebelumnya</Button>
            <Button size="sm" disabled={!query.data.next} onClick={() => {
              const next = query.data.next;
              if (next) setCursors((previous) => [...previous, next]);
            }}>Berikutnya</Button>
          </div>}
        </>}
      </CardBody>
    </Card>
  </section>;
}
