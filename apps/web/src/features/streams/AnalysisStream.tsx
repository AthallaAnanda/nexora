import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AnalysisRunSelection } from '@/features/analysisRuns/AnalysisRunSelection';
import { VoiceAspectBadges } from '@/features/analysisRuns/voiceAspects';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ContributionList, type ContributionGroup } from './ContributionList';

type Kind = 'mention' | 'review';
type Filters = NonNullable<operations['listAnalysisEvidence']['parameters']['query']>;
const input = 'min-h-11 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const stars = [5, 4, 3, 2, 1];
const socialMetrics = [
  { key: 'likes', label: 'Suka' },
  { key: 'comments', label: 'Komentar / balasan' },
  { key: 'shares', label: 'Bagikan / repost' },
  { key: 'views', label: 'Tayangan' },
  { key: 'followers', label: 'Pengikut akun' },
] as const;
const metricFormat = new Intl.NumberFormat('id-ID');
const breakdowns = {
  thread: { label: 'Utas', empty: 'Konsentrasi belum terukur. Sampel ini belum memiliki ID utas.' },
  creator: { label: 'Kreator', empty: 'Belum ada mention dengan atribusi kreator dari sumber.' },
  campaign: { label: 'Kampanye', empty: 'Belum ada mention dengan atribusi kampanye dari sumber.' },
} as const;
type Breakdown = keyof typeof breakdowns;

function sourceURL(raw: string | null | undefined) {
  try {
    const url = new URL(raw ?? '');
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function AnalysisStream({ workspaceId, userId, kind }: { workspaceId: string; userId: string; kind: Kind }) {
  return <AnalysisRunSelection workspaceId={workspaceId} userId={userId}>
    {(runId, product) => <StreamRecords key={`${kind}/${runId}/${product}`} {...{ kind, runId, workspaceId, userId, product }} />}
  </AnalysisRunSelection>;
}

function StreamRecords({ workspaceId, userId, kind, runId, product }: {
  workspaceId: string; userId: string; kind: Kind; runId: string; product?: string;
}) {
  const cache = useQueryClient();
  const [filters, setFilters] = useState<Filters>({ sort: 'latest' });
  const [cursors, setCursors] = useState<string[]>([]);
  const [breakdown, setBreakdown] = useState<Breakdown>('thread');
  const [selectedGroup, setSelectedGroup] = useState<ContributionGroup>();
  const [groupPage, setGroupPage] = useState(1);
  const after = cursors.at(-1);
  const review = kind === 'review';
  const scopeKey = ['auth', 'analysis', userId, workspaceId, 'stream', runId, kind, product, filters, breakdown] as const;
  const thread = breakdown === 'thread';
  const stream = useQuery<components['schemas']['AnalysisEvidencePage']>({
    queryKey: [...scopeKey, after, selectedGroup?.platform, selectedGroup?.reference, selectedGroup?.source, groupPage],
    placeholderData: (data, previous) => scopeKey.every((part, index) => previous?.queryKey[index] === part) ? data : undefined,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/evidence', {
        params: {
          path: { workspaceId, runId },
          query: {
            ...filters, kind, product, after,
            ...(!review && (thread ? {
              thread: selectedGroup?.reference, thread_platform: selectedGroup?.platform, thread_page: groupPage,
            } : {
              contribution_kind: breakdown, contribution_ref: selectedGroup?.reference,
              contribution_platform: selectedGroup?.platform, contribution_source: selectedGroup?.source, contribution_page: groupPage,
            })),
          },
        }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Run tidak tersedia atau izin sumber telah dicabut.' : 'Rekaman belum dapat dimuat.');
      return data;
    },
    gcTime: 0,
    retry: false,
    refetchInterval: 15_000,
  });

  function setFilter<Key extends keyof Filters>(name: Key, value: Filters[Key]) {
    if (name === 'sort') setCursors([]);
    else clearGroup();
    setFilters((previous) => ({ ...previous, [name]: value }));
  }

  function selectGroup(group?: ContributionGroup) {
    setSelectedGroup(group);
    setCursors([]);
  }

  function clearGroup() {
    selectGroup(undefined);
    setGroupPage(1);
  }

  const result = stream.isError ? undefined : stream.data;
  const summary = thread ? result?.threads && {
    ...result.threads, items: result.threads.items.map(({ thread_reference, ...item }) => ({ ...item, reference: thread_reference })),
  } : result?.contributions;
  const run = result?.run;
  const ratingTotal = Object.values(result?.rating_distribution ?? {}).reduce((total, count) => total + count, 0);
  const averageRating = ratingTotal ? stars.reduce((sum, star) => sum + star * (result?.rating_distribution[star] ?? 0), 0) / ratingTotal : null;
  const overview = run && `/overview?${new URLSearchParams({ workspace: workspaceId, run: runId, mode: run.scope })}`;
  return <Card>
    {run && <div className="flex flex-wrap items-center gap-2 border-b border-separator p-3 text-xs text-text-muted">
      <Badge tone={run.dataset_mode === 'simulated' ? 'simulated' : 'neutral'}>{run.dataset_mode === 'simulated' ? 'Simulated' : 'Actual'}</Badge>
      <span>{run.from_date} – {run.through_date} · {run.timezone} · {run.model_version}</span>
      {run.completed_at && <span>· {new Date(run.completed_at).toLocaleString('id-ID', { timeZone: run.timezone })}</span>}
      {overview && <Link className="nexora-link" to={overview}>Overview run ini</Link>}
      {review && overview && run.scope !== 'market' && <Link className="nexora-link" to={`/voice?${new URLSearchParams({
        workspace: workspaceId, run: runId, mode: run.scope, ...(product ? { product } : {}),
      })}#listing-checks`}>Periksa informasi listing</Link>}
    </div>}
    <div className="flex flex-wrap items-end gap-3 p-3 text-xs">
      <label className="grid gap-1">Cari teks
        <input className={input} value={filters.include ?? ''} maxLength={200} onChange={(event) => setFilter('include', event.target.value)} />
      </label>
      <label className="grid gap-1">Platform
        <select className={input} value={filters.platform ?? ''} onChange={(event) => setFilter('platform', event.target.value)}>
          <option value="">Semua platform</option>
          {(review ? [['shopee', 'Shopee'], ['tiktok_shop', 'TikTok Shop'], ['tokopedia', 'Tokopedia']] : [['x', 'X'], ['tiktok', 'TikTok'], ['instagram', 'Instagram'], ['youtube', 'YouTube']]).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      {review ? <label className="grid gap-1">Rating
        <select className={input} value={filters.rating ?? ''} onChange={(event) => setFilter('rating', event.target.value)}>
          <option value="">Semua rating</option>
          {stars.map((star) => <option key={star} value={star}>{star} bintang</option>)}
        </select>
      </label> : <label className="grid gap-1">Tipe konten
        <select className={input} value={filters.content_type ?? ''} onChange={(event) => setFilter('content_type', (event.target.value || undefined) as Filters['content_type'])}>
          <option value="">Semua tipe</option><option value="post">Post</option><option value="comment">Komentar</option><option value="reply">Balasan</option>
        </select>
      </label>}
      <label className="grid gap-1">Urutan
        <select className={input} value={filters.sort} onChange={(event) => setFilter('sort', event.target.value as Filters['sort'])}>
          <option value="latest">Terbaru</option><option value="oldest">Terlama</option>
          {review ? <><option value="rating-high">Rating tertinggi</option><option value="rating-low">Rating terendah</option></> :
            socialMetrics.map(({ key, label }) => <option key={key} value={key}>{label} terbanyak</option>)}
        </select>
      </label>
      {!review && <label className="grid gap-1">Periode rekaman
        <select className={input} value={filters.period ?? ''} onChange={(event) => setFilter('period', event.target.value)}>
          <option value="">Periode run</option>
          <option value="previous">Periode pembanding</option>
          <option value="all">Kedua periode</option>
        </select>
      </label>}
      <Button onClick={() => { setFilters({ sort: 'latest' }); clearGroup(); }}>Reset filter</Button>
    </div>
    {!review && <div role="group" aria-label="Kelompok kontribusi" className="flex flex-wrap gap-2 px-3 pb-3">
      {(Object.keys(breakdowns) as Breakdown[]).map((choice) => <Button key={choice} size="sm" aria-pressed={choice === breakdown}
        variant={choice === breakdown ? 'primary' : 'secondary'} onClick={() => {
          if (choice === breakdown) return;
          clearGroup();
          setBreakdown(choice);
        }}>{breakdowns[choice].label}</Button>)}
    </div>}
    {(stream.isPending || stream.isPlaceholderData) && <p role="status" className="p-3 text-sm">Memuat rekaman…</p>}
    {stream.isError && <p role="alert" className="p-3 text-sm">{stream.error.message} <Button onClick={() => void stream.refetch()}>Coba lagi</Button></p>}
    {result && run && <>
      {review && <div className="border-y border-separator p-3 text-xs">
        <p className="font-medium">Distribusi rating · {ratingTotal} ulasan dengan rating</p>
        {averageRating !== null && <p className="mt-1 text-text-muted">Rata-rata {averageRating.toLocaleString('id-ID', { maximumFractionDigits: 1 })}/5</p>}
        {ratingTotal > 0 && <dl className="mt-2 flex flex-wrap gap-4">
          {stars.map((star) => <div key={star} className="flex gap-1">
            <dt>{star} ★</dt><dd className="tabular-nums">{result.rating_distribution[star] ?? 0}</dd>
          </div>)}
        </dl>}
      </div>}
      {!review && summary && <ContributionList summary={summary} page={groupPage} {...breakdowns[breakdown]}
        selected={selectedGroup} busy={stream.isPlaceholderData} onPageChange={setGroupPage} onSelect={selectGroup} />}
      {!review && !thread && <p className="px-3 pt-2 text-xs text-text-muted">Status afiliasi memerlukan bukti terpisah.</p>}
      {!stream.isPlaceholderData && <><p role="status" className="p-3 text-sm"><span className="tabular-nums">{result.total}</span> rekaman
        {selectedGroup && <span className="break-all"> · {breakdowns[breakdown].label} {selectedGroup.platform} · {selectedGroup.reference}</span>}
      </p>
      {result.records.length === 0 ? <p className="px-3 pb-3 text-sm text-text-muted">Tidak ada rekaman untuk filter ini.</p> :
        <div className="overflow-x-auto">
          <DataTable className={`w-full text-left text-sm ${review ? "min-w-[520px]" : "min-w-[880px]"}`}>
            <thead><tr><th scope="col">Sumber</th><th scope="col">{review ? 'Produk / SKU' : 'Aturan terpantau'}</th><th scope="col">{review ? 'Ulasan' : 'Konten'}</th>
              {!review && socialMetrics.map(({ key, label }) => <th key={key} scope="col" className="text-right"
                aria-sort={filters.sort === key ? 'descending' : undefined}>{label}</th>)}
            </tr></thead>
            <tbody>{result.records.map((record) => {
              const url = sourceURL(record.source_url);
              return <tr key={record.id}>
                <td>
                  <p>{record.platform}{record.content_type && ` · ${record.content_type}`}</p>
                  <p className="text-xs text-text-muted">{record.published_at ? new Date(record.published_at).toLocaleString('id-ID', { timeZone: run.timezone }) : record.happened_on}</p>
                  {record.source_account && <p className="text-xs break-all">Akun sumber · {record.source_account}</p>}
                  {record.public_profile && <div className="mt-1 text-xs">
                    {record.public_profile.display_name && <p className="break-words font-medium">{record.public_profile.display_name}</p>}
                    {record.public_profile.username && <p className="break-all">@{record.public_profile.username}</p>}
                    <p className="text-text-muted">Profil diperbarui {new Date(record.public_profile.observed_at).toLocaleString('id-ID', { timeZone: run.timezone })}</p>
                  </div>}
                </td>
                <td>{review ? <>
                  <p>{record.product_name ?? 'Belum dipetakan'}</p>
                  {record.source_listing_reference && <p className="break-all text-xs text-text-muted">ID listing · {record.source_listing_reference}</p>}
                  {record.sku && <p className="break-all text-xs text-text-muted">SKU listing · {record.sku}</p>}
                  {record.source_variant_reference && <p className="break-all text-xs text-text-muted">ID varian · {record.source_variant_reference}</p>}
                </> : record.matched_rules?.map((rule) => rule.term ?? rule.id).join(', ') || '—'}</td>
                <td className="break-words">
                  {review ? <p>{record.rating == null ? 'Rating —' : `${record.rating}/5`}{record.reviewer_visibility === 'anonymous' ? ' · Pembeli anonim' : record.reviewer_visibility === 'masked' ? ' · Pembeli tersamarkan' : ''}</p> : (!record.voice_aspects?.length && <p className="text-xs text-text-muted">Belum terklasifikasi</p>)}
                  {record.body && <p className="whitespace-pre-wrap">{record.body}</p>}
                  <VoiceAspectBadges aspects={record.voice_aspects} />
                  <p className="break-all text-xs text-text-muted">{url ? <a className="nexora-link" href={url} target="_blank" rel="noreferrer">{record.reference}</a> : record.reference}</p>
                  {record.thread_reference && <p className="break-all text-xs text-text-muted">
                    {record.thread_reference === record.reference ? 'Konten utama utas' : `ID utas · ${record.thread_reference}`}
                  </p>}
                  {record.parent_reference && <p className="break-all text-xs text-text-muted">ID konten induk · {record.parent_reference}</p>}
                  {record.creator_reference && <p className="break-all text-xs text-text-muted">Kreator · {record.creator_reference}</p>}
                  {record.campaign_reference && <p className="break-all text-xs text-text-muted">Kampanye · {record.campaign_reference}</p>}
                  {record.attribution_source && <p className="break-all text-xs text-text-muted">Sumber atribusi · {record.attribution_source}</p>}
                </td>
                {!review && socialMetrics.map(({ key }) => {
                  const value = record.social_metrics?.[key];
                  return <td key={key} className="text-right tabular-nums">{value === undefined
                    ? <span aria-label="Data tidak tersedia" className="text-text-muted">—</span>
                    : metricFormat.format(value)}</td>;
                })}
              </tr>;
            })}</tbody>
          </DataTable>
        </div>}
      <div className="flex items-center gap-2 p-3">
        <Button disabled={!after} onClick={() => setCursors((previous) => previous.slice(0, -1))}>Sebelumnya</Button>
        <span aria-label="Halaman" className="text-xs tabular-nums">{cursors.length + 1}</span>
        <Button disabled={result.next === null} onClick={() => { if (result.next !== null) setCursors([...cursors, String(result.next)]); }}>Berikutnya</Button>
      </div></>}
    </>}
  </Card>;
}
