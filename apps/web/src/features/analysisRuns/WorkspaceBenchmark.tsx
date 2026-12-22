import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { AnalysisEvidence } from './AnalysisEvidence';
import { AnalysisRunSelection } from './AnalysisRunSelection';
import { BenchmarkListings } from './BenchmarkListings';
import { voiceAspect } from './voiceAspects';

type Product = components['schemas']['AnalysisBenchmarkProduct'];
type Metrics = components['schemas']['AnalysisBenchmarkMetrics'];
type Platform = NonNullable<operations['getAnalysisBenchmark']['parameters']['query']>['platform'];
const platforms = { x: 'X', tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' } as const;
const input = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const platformName = (id: string) => platforms[id as keyof typeof platforms] ?? id;
const number = new Intl.NumberFormat('id-ID');

export function WorkspaceBenchmark({ workspaceId, userId, productId, canManage }: {
  workspaceId: string;
  userId: string;
  productId: string;
  canManage: boolean;
}) {
  return <AnalysisRunSelection workspaceId={workspaceId} userId={userId} allowedScopes={['combined', 'market']}>
    {(runId) => <BenchmarkRun key={runId} {...{ workspaceId, userId, runId, productId, canManage }} />}
  </AnalysisRunSelection>;
}

function BenchmarkRun({ workspaceId, userId, runId, productId, canManage }: {
  workspaceId: string;
  userId: string;
  runId: string;
  productId: string;
  canManage: boolean;
}) {
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [evidence, setEvidence] = useState<{ product: Product; own: boolean; aspect?: string }>();
  const selected = params.get('competitor_product') ?? '';
  const platform = Object.keys(platforms).find((key) => key === params.get('platform')) as Platform;
  const query = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'benchmark', productId, selected, platform],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/benchmark', {
        params: { path: { workspaceId, runId }, query: { product: productId, competitor_product: selected || undefined, platform } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Run tidak tersedia atau izin sumber telah dicabut.' : 'Benchmark belum dapat dimuat.');
      return data;
    },
    gcTime: 0,
    retry: false,
    refetchInterval: 15_000,
  });
  const data = query.isError ? undefined : query.data;
  function update(key: 'competitor_product' | 'platform', value: string) {
    setEvidence(undefined);
    setParams((prior) => {
      const next = new URLSearchParams(prior);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }
  const praise = data?.comparable && data.own_metrics?.themes.find(({ aspect }) => voiceAspect(aspect).sentiment === 'Positif');
  const complaint = data?.comparable && data.peer_metrics?.themes.find(({ aspect }) => voiceAspect(aspect).sentiment === 'Negatif');

  if (query.isPending) return <p role="status">Memuat benchmark…</p>;
  if (query.isError) return <p role="alert">{query.error.message}</p>;
  if (!data?.own) return <p className="text-sm text-text-muted">Katalog produk ini belum tersimpan dalam run. Jalankan analisis baru untuk membuka benchmark.</p>;
  const { own, peer } = data;

  return <div className="space-y-3">
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 gap-1 text-xs">Pembanding
        <select className={`${input} max-w-xs`} value={selected} onChange={(event) => update('competitor_product', event.target.value)}>
          <option value="">Default pada run</option>
          {selected && !data.peer_options.some(({ id }) => id === selected) && <option value={selected}>Pembanding dari tautan</option>}
          {data.peer_options.map(({ id, name, brand_name, category }) => <option key={id} value={id}>{name} · {brand_name} · {category}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs">Platform
        <select className={input} value={platform ?? ''} onChange={(event) => update('platform', event.target.value)}>
          <option value="">Semua platform</option>
          {Object.entries(platforms).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
    </div>
    <p className="text-xs text-text-muted">{data.run.from_date} – {data.run.through_date} · {data.run.timezone} · Sinyal sentimen berbasis aturan frasa</p>
    {!peer ? <p role="status" className="text-sm">
      {selected ? 'Pembanding ini belum tersimpan dalam run.' : own.default_status === 'archived' ?
        'Pembanding default sudah diarsipkan saat run dibuat. Pilih pembanding lain.' : 'Pilih produk pembanding dari snapshot run.'}
    </p> : <p role="status" className="text-sm">
      {data.comparable ? `Cakupan setara · ${number.format(data.shared_sources)} sumber bersama.` :
        !data.category_match ? 'Kategori produk berbeda. Perbandingan langsung belum tersedia.' :
          `Cakupan belum setara · ${number.format(data.own_sources)} sumber produk sendiri, ${number.format(data.peer_sources)} pembanding, ${number.format(data.shared_sources)} sumber bersama.`}
    </p>}
    <div className="grid min-w-0 gap-3 xl:grid-cols-2">
      <BenchmarkSide product={own} metrics={data.own_metrics} label="Produk sendiri"
        onEvidence={(aspect) => setEvidence({ product: own, own: true, aspect })} />
      {peer && <BenchmarkSide product={peer} metrics={data.peer_metrics} label="Pembanding"
        onEvidence={(aspect) => setEvidence({ product: peer, own: false, aspect })} />}
    </div>
    {praise && complaint && <p className="text-sm">
      Hipotesis uji · Apakah menonjolkan tema “{voiceAspect(praise.aspect).label.toLowerCase()}” membantu pelanggan yang melaporkan “{voiceAspect(complaint.aspect).label.toLowerCase()}” pada pembanding?
    </p>}
    <BenchmarkListings key={peer?.product_id ?? ''} {...{ workspaceId, canManage, own, peer }} timezone={data.run.timezone}
      ownListings={data.own_listings ?? []} peerListings={data.peer_listings ?? []} categoryMatch={data.category_match} />
    {evidence && <AnalysisEvidence {...{ workspaceId, userId, runId }} kind="mention" timezone={data.run.timezone} aspect={evidence.aspect}
      product={evidence.own ? productId : undefined}
      context={{ title: evidence.product.name, platform, period: '', benchmark_own: evidence.own || undefined,
        competitor_product: evidence.own ? undefined : evidence.product.product_id }}
      close={() => setEvidence(undefined)} />}
  </div>;
}

function BenchmarkSide({ product, metrics, label, onEvidence }: {
  product: Product;
  metrics: Metrics | null;
  label: string;
  onEvidence: (aspect?: string) => void;
}) {
  return <Card>
    <CardHeader title={product.name} subtitle={`${label} · ${product.brand_name} · ${product.category} · v${product.revision}`} />
    <CardBody className="space-y-3">
      {!metrics ? <p className="text-sm text-text-muted">Belum ada mention yang teratribusi dalam cakupan ini.</p> : <>
        <Button size="sm" variant="secondary" onClick={() => onEvidence()}>{number.format(metrics.mentions)} mention · Lihat bukti</Button>
        <p className="break-words text-xs text-text-muted">{metrics.coverage.map((item) =>
          `${platformName(item.platform)} (${number.format(item.mentions)} mention · ${number.format(item.sources)} sumber)`).join(', ')}</p>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {([['Positif', metrics.positive], ['Negatif', metrics.negative], ['Campuran', metrics.mixed], ['Belum terklasifikasi', metrics.unclassified]] as const)
            .map(([name, count]) => <div key={name}><dt className="text-xs text-text-muted">{name}</dt><dd>{number.format(count)}</dd></div>)}
        </dl>
        {metrics.themes.length > 0 && <DataTable className="text-left text-sm">
          <thead><tr><th scope="col">Tema</th><th scope="col">Mention</th></tr></thead>
          <tbody>{metrics.themes.map(({ aspect, mentions }) => <tr key={aspect}>
            <th scope="row">{voiceAspect(aspect).label}</th>
            <td><Button size="sm" variant="ghost" onClick={() => onEvidence(aspect)}>{number.format(mentions)} / {number.format(metrics.mentions)} · Bukti</Button></td>
          </tr>)}</tbody>
        </DataTable>}
      </>}
    </CardBody>
  </Card>;
}
