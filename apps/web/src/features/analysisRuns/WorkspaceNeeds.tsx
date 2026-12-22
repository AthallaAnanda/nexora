import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { AnalysisEvidence } from './AnalysisEvidence';
import { AnalysisRunSelection } from './AnalysisRunSelection';
import { OpportunityCatalog } from './OpportunityCatalog';
import { WorkspacePurchaseCohorts } from './WorkspacePurchaseCohorts';

type Needs = components['schemas']['AnalysisNeeds'];
type Filters = NonNullable<operations['getAnalysisNeeds']['parameters']['query']>;
type Evidence = { kind: 'mention' | 'review'; title: string; aspect?: string };
const social = { x: 'X', tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' } as const;
const marketplace = { shopee: 'Shopee', tiktok_shop: 'TikTok Shop', tokopedia: 'Tokopedia' } as const;
const names = {
  'need-trial': 'Mencoba sebelum membeli ukuran besar',
  'need-travel': 'Kepraktisan saat bepergian',
  'need-budget': 'Menyesuaikan anggaran',
  'need-gift': 'Mencari hadiah',
};
const field = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const numeric = new Intl.NumberFormat('id-ID');
const percent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });

export function WorkspaceNeeds({ workspaceId, userId, opportunity, canManage = false, canViewCustomers = false }: {
  workspaceId: string; userId: string; opportunity: boolean; canManage?: boolean; canViewCustomers?: boolean;
}) {
  const [params] = useSearchParams();
  const customers = !opportunity && params.get('view') === 'customers';
  function viewParams(next: boolean) {
    const destination = new URLSearchParams(params);
    if (next) destination.set('view', 'customers');
    else destination.delete('view');
    if ((next && destination.get('mode') === 'market') || (!next && destination.get('mode') === 'business')) {
      destination.delete('run');
      destination.set('mode', 'combined');
    }
    return destination;
  }
  const needs = <AnalysisRunSelection workspaceId={workspaceId} userId={userId} allowedScopes={['combined', 'market']}>
    {(runId, product) => <NeedsRun key={`${runId}/${product ?? ''}`} {...{ workspaceId, userId, opportunity, runId, product, canManage }} />}
  </AnalysisRunSelection>;
  if (opportunity) return needs;
  return <div className="space-y-3">
    <nav aria-label="Tampilan Audience Insights" className="flex flex-wrap gap-3 text-sm">
      <Link to={`?${viewParams(false)}`} aria-current={!customers ? 'page' : undefined} className="nexora-link">Kebutuhan percakapan</Link>
      <Link to={`?${viewParams(true)}`} aria-current={customers ? 'page' : undefined} className="nexora-link">Segmen pelanggan</Link>
    </nav>
    {customers ? canViewCustomers ? <WorkspacePurchaseCohorts {...{ workspaceId, userId }} /> :
      <p role="status">Akses Owner diperlukan untuk membuka segmen transaksi.</p> : needs}
  </div>;
}

function NeedsRun({ workspaceId, userId, runId, product, opportunity, canManage }: {
  workspaceId: string; userId: string; runId: string; product?: string; opportunity: boolean; canManage: boolean;
}) {
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [evidence, setEvidence] = useState<Evidence>();
  const rule = params.get('rule') ?? '';
  const platform = Object.keys(social).find((key) => key === params.get('platform')) as Filters['platform'];
  const reviewPlatform = Object.keys(marketplace).find((key) => key === params.get('review_platform')) as Filters['review_platform'];
  const excludedPlatform = Object.keys(social).find((key) => key === params.get('exclude_thread_platform')) as Filters['exclude_thread_platform'];
  const excluded = excludedPlatform ? params.get('exclude_thread') || undefined : undefined;
  const filter = { product, platform, rule: rule || undefined, review_platform: reviewPlatform,
    exclude_thread: excluded, exclude_thread_platform: excluded ? excludedPlatform : undefined };
  const query = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'needs', filter],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/needs', {
        params: { path: { workspaceId, runId }, query: filter }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Run tidak tersedia atau izin sumber telah dicabut.' : 'Sampel kebutuhan belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  const data = query.isError ? undefined : query.data;
  const period = data ? `${data.run.from_date} – ${data.run.through_date} · ${data.run.timezone}` : '';

  function update(changes: Record<string, string>) {
    setEvidence(undefined);
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  }
  function open(kind: Evidence['kind'], title: string, aspect?: string) {
    setEvidence({ kind, title, aspect });
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 gap-1 text-xs"><span>Produk sampel</span>
        <select className={`${field} max-w-xs`} value={product ?? ''} onChange={(event) => update({ product: event.target.value, rule: '' })}>
          <option value="">Semua produk terpantau</option>
          {product && !data?.product_options.some((item) => item.product_id === product) && <option value={product}>Produk dari tautan</option>}
          {data?.product_options.map(({ product_id, name, category }) => <option key={product_id} value={product_id}>{name} · {category}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs"><span>Platform percakapan</span>
        <select className={field} value={platform ?? ''} onChange={(event) => update({ platform: event.target.value, rule: '' })}>
          <option value="">Semua platform sosial</option>
          {Object.entries(social).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs"><span>Aturan monitoring</span>
        <select className={`${field} max-w-xs`} value={rule} onChange={(event) => update({ rule: event.target.value })}>
          <option value="">Semua aturan dalam sampel</option>
          {rule && !data?.rules.some((item) => item.id === rule) && <option value={rule}>Aturan dari tautan</option>}
          {data?.rules.map(({ id, term, platform: name }) => <option key={id} value={id}>{term} · {social[name as keyof typeof social] ?? name}</option>)}
        </select>
      </label>
      {opportunity && data?.run.scope === 'combined' && <label className="grid min-w-0 gap-1 text-xs"><span>Marketplace ulasan</span>
        <select className={field} value={reviewPlatform ?? ''} onChange={(event) => update({ review_platform: event.target.value })}>
          <option value="">Semua marketplace</option>
          {Object.entries(marketplace).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>}
      {excluded && <Button size="sm" onClick={() => update({ exclude_thread: '', exclude_thread_platform: '' })}>Sertakan kembali utas dominan</Button>}
    </div>
    {query.isPending && <p role="status">Memuat sampel kebutuhan…</p>}
    {query.isError && <p role="alert">{query.error.message}</p>}
    {data && !data.rule_version && <p role="status">Run ini belum memiliki snapshot label kebutuhan. Buat run Market atau Combined baru.</p>}
    {data?.rule_version && <>
      <p className="text-xs text-text-muted">{period} · Label berbasis aturan frasa</p>
      {opportunity
        ? <>
          <OpportunityMatrix {...{ data, open }} />
          <OpportunityCatalog {...{ workspaceId, userId, runId, product, canManage }} demand={data.mentions.mini} timezone={data.run.timezone} />
        </>
        : <>
          <AudienceSegments {...{ data, open }} />
          <Link className="nexora-link text-sm" to={`/opportunities?${new URLSearchParams(params)}`}>Buka Opportunity Discovery</Link>
        </>}
      {evidence && <AnalysisEvidence {...{ workspaceId, userId, runId, product }} kind={evidence.kind} aspect={evidence.aspect}
        timezone={data.run.timezone} context={evidence.kind === 'mention' ? {
          title: evidence.title, period: '', platform, rule: filter.rule,
          exclude_thread: filter.exclude_thread, exclude_thread_platform: filter.exclude_thread_platform,
        } : { title: evidence.title, period: '', platform: reviewPlatform }} close={() => setEvidence(undefined)} />}
    </>}
  </div>;
}

function coverage(data: Needs, kind: Evidence['kind']) {
  const platforms: Record<string, string> = kind === 'mention' ? social : marketplace;
  return data.coverage.filter((source) => source.kind === kind)
    .map(({ platform, total }) => `${platforms[platform] ?? platform} (${numeric.format(total)})`).join(', ');
}

function AudienceSegments({ data, open }: { data: Needs; open: (kind: Evidence['kind'], title: string, aspect?: string) => void }) {
  const { labeled, total, overlap } = data.mentions;
  return <Card>
    <CardHeader title="Kebutuhan dari percakapan" />
    <CardBody className="space-y-3">
      <p className="text-sm">{numeric.format(labeled)} dari {numeric.format(total)} percakapan unik berlabel kebutuhan.</p>
      {overlap > 0 && <Button size="sm" onClick={() => open('mention', 'Kebutuhan tumpang tindih', 'need-overlap')}>
        {numeric.format(overlap)} percakapan masuk ke beberapa kelompok
      </Button>}
      {total > 0 && <p className="text-xs text-text-muted">Sampel · {coverage(data, 'mention')}</p>}
      {labeled === 0 ? <p role="status" className="text-sm">Belum ada kebutuhan dengan frasa yang dikenali dalam sampel ini.</p> :
        <div className="overflow-x-auto"><DataTable className="min-w-[440px] text-left text-sm">
          <thead><tr><th scope="col">Kebutuhan</th><th scope="col">Percakapan berlabel</th><th scope="col">Contoh</th></tr></thead>
          <tbody>{data.segments.filter(({ count }) => count > 0).map(({ id, count, quote }) => <tr key={id}>
            <th scope="row">{names[id]}</th>
            <td><Button size="sm" onClick={() => open('mention', names[id], id)}>{numeric.format(count)} / {numeric.format(labeled)} · Bukti</Button></td>
            <td className="break-words">{quote}</td>
          </tr>)}</tbody>
        </DataTable></div>}
    </CardBody>
  </Card>;
}

function OpportunityMatrix({ data, open }: { data: Needs; open: (kind: Evidence['kind'], title: string, aspect?: string) => void }) {
  const { mentions, reviews } = data;
  const insufficient = !mentions.total || !reviews?.classified;
  return <Card>
    <CardHeader title="Opportunity Matrix" subtitle="Ukuran mini · Permintaan eksplisit dan kepuasan aspek ukuran" />
    <CardBody className="space-y-3">
      <div className="overflow-x-auto"><DataTable className="min-w-[440px] text-left text-sm">
        <thead><tr><th scope="col">Sampel</th><th scope="col">Jumlah</th><th scope="col">Pangsa</th><th scope="col">Bukti</th></tr></thead>
        <tbody>
          <tr><th scope="row">Permintaan eksplisit <span className="block text-xs font-normal">{coverage(data, 'mention')}</span></th>
            <td>{numeric.format(mentions.mini)} / {numeric.format(mentions.total)} percakapan</td>
            <td>{mentions.total > 0 ? percent.format(mentions.mini / mentions.total) : '—'}</td>
            <td className="space-y-1">
              <Button size="sm" disabled={!mentions.mini} onClick={() => open('mention', 'Permintaan ukuran mini', 'demand-mini')}>Bukti permintaan</Button>
              <Button size="sm" disabled={!mentions.total} onClick={() => open('mention', 'Sampel percakapan')}>Sampel percakapan</Button>
            </td></tr>
          <tr><th scope="row">Kepuasan aspek ukuran <span className="block text-xs font-normal">{coverage(data, 'review')}</span></th>
            <td>{reviews ? `${numeric.format(reviews.positive)} / ${numeric.format(reviews.classified)} ulasan aspek` : '—'}</td>
            <td>{reviews?.classified ? percent.format(reviews.positive / reviews.classified) : '—'}</td>
            <td className="space-y-1">
              <Button size="sm" disabled={!reviews?.classified} onClick={() => open('review', 'Ulasan aspek ukuran', 'size-rated')}>Bukti aspek ukuran</Button>
              <Button size="sm" disabled={!reviews?.negative} onClick={() => open('review', 'Bukti penyanggah · Aspek ukuran', 'size-negative')}>
                Bukti penyanggah ({numeric.format(reviews?.negative ?? 0)})
              </Button>
            </td></tr>
        </tbody>
      </DataTable></div>
      {reviews && reviews.conflicting > 0 && <Button size="sm" onClick={() => open('review', 'Label aspek ukuran konflik', 'size-conflict')}>
        {numeric.format(reviews.conflicting)} ulasan berlabel konflik
      </Button>}
      {insufficient && <p role="status" className="text-sm">Insufficient Data · {!mentions.total ? 'Sampel percakapan kosong.' :
        data.run.scope === 'market' ? 'Pilih run Combined untuk mengakses sampel ulasan.' : !reviews ? 'Pilih produk untuk membuka sampel ulasan.' :
          'Belum ada ulasan aspek ukuran yang dapat dipakai sebagai pembagi.'}</p>}
    </CardBody>
  </Card>;
}
