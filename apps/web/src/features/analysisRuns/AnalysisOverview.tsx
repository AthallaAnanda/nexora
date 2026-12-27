import { useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { AnalysisCommerce } from './AnalysisCommerce';
import { WorkspaceOverviewSummary } from './WorkspaceOverviewSummary';
import { AnalysisEvidence } from './AnalysisEvidence';
import { AnalysisRunQuota, explainAnalysisRunError } from './analysisRunQuota';

type Request = components['schemas']['AnalysisRequest'];
type Run = components['schemas']['AnalysisRun'];
const input = 'min-h-9 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm';
const iso = (value: Date) => value.toISOString().slice(0, 10);
const pending = (status?: string) => status === 'queued' || status === 'running';

const scopeNames = { combined: 'Both', business: 'My Business Data', market: 'Market Data' } satisfies Record<Run['scope'], string>;

export function AnalysisOverview({ workspaceId, userId, canManage, canViewCommerce, timezone }: {
  workspaceId: string; userId: string; canManage: boolean; canViewCommerce: boolean; timezone: string;
}) {
  const [params, setParams] = useSearchParams();
  const { productId } = useParams();
  const cache = useQueryClient();
  const key = ['auth', 'analysis', userId, workspaceId];
  const request = useRef<Request | null>(null);
  const lastDay = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const date = params.get('period');
  const range = date === '7d' ? 7 : date === '90d' ? 90 : 28;
  const through = params.get('through') ?? lastDay;
  const end = Date.parse(through + 'T00:00:00Z');
  const from = params.get('from') ?? iso(new Date((Number.isFinite(end) ? end : Date.parse(lastDay)) - (range - 1) * 86400000));
  const store = params.get('store') ?? undefined;
  const evidenceKind = params.get('evidence');
  const directory = useQuery({
    queryKey: [...key, 'directory'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs', { params: { path: { workspaceId } }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Daftar run belum dapat dimuat.');
      return data;
    },
    refetchInterval: (query) => query.state.data?.runs.some((run) => pending(run.status)) ? 1000 : 15000,
  });
  const explicitMode = params.get('mode');
  const pinnedRun = (evidenceKind ? params.get('evidenceRun') : null) ?? params.get('run');
  const active = directory.data?.active;
  const availableRun = directory.data?.runs.find((entry) => active?.[entry.scope] === entry.id);
  const pinnedScope = directory.data?.runs.find(({ id }) => id === pinnedRun)?.scope;
  const defaultScope = active?.combined ? 'combined' : availableRun?.scope
    ?? (active?.market ? 'market' : active?.business ? 'business' : 'combined');
  const mode = explicitMode === 'market' || explicitMode === 'business' || explicitMode === 'combined' ? explicitMode : undefined;
  const preferredScope = pinnedScope ?? mode ?? defaultScope;
  const requestedRun = pinnedRun ?? active?.[preferredScope];
  const run = useQuery({
    queryKey: [...key, 'run', requestedRun],
    enabled: Boolean(requestedRun),
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}', {
        params: { path: { workspaceId, runId: requestedRun! } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Run ini tidak tersedia.');
      return data;
    },
    refetchInterval: (query) => pending(query.state.data?.status) ? 1000 : 15000,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const scope = pinnedRun && run.data ? run.data.scope : preferredScope;
  const latest = directory.data?.runs.find((item) => item.scope === scope);

  function patch(values: Record<string, string | undefined>, replace = true) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      Object.entries(values).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
      return next;
    }, { replace });
  }

  const start = useMutation({
    mutationFn: async () => {
      const previous = request.current;
      if (!previous || previous.scope !== scope || previous.from_date !== from || previous.through_date !== through) {
        request.current = { id: crypto.randomUUID(), scope, from_date: from, through_date: through };
      }
      const { data, error, response } = await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs', {
        params: { path: { workspaceId } }, body: request.current!,
      });
      if (!data) {
        if (response.status === 409) void cache.invalidateQueries({ queryKey: key });
        throw new Error(explainAnalysisRunError(error, response.status === 422 ? 'Data terlalu banyak. Perpendek periode.' : 'Run gagal diajukan. Periksa tanggal dan coba lagi.'));
      }
      return data;
    },
    onSuccess: () => {
      request.current = null;
      patch({ mode: scope, run: undefined, evidence: undefined, evidenceRun: undefined });
      void cache.invalidateQueries({ queryKey: key });
    },
  });
  const cancel = useMutation({
    mutationFn: async (item: components['schemas']['AnalysisRunSummary']) => {
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs/{runId}/cancel', {
        params: { path: { workspaceId, runId: item.id }, query: { execution: item.execution } },
      });
      if (response.status === 409) void cache.invalidateQueries({ queryKey: key });
      if (!data) throw new Error('Run gagal dibatalkan.');
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: key }),
  });

  const result = !run.isError && run.data?.status === 'completed' && !run.data.access_revoked ? run.data.result : null;
  const totals = result?.totals;
  const hasSales = Boolean(totals?.sales_rows);
  const byStore = params.get('view') === 'stores';
  const products = hasSales ? result?.products ?? [] : [...(result?.products ?? [])].sort((left, right) => (
    right.mentions + right.reviews - left.mentions - left.reviews
  ));
  const stores = hasSales ? result?.stores ?? [] : [...(result?.stores ?? [])].sort((left, right) => right.reviews - left.reviews);
  const product = result?.products.find(({ id }) => id === productId);
  const storeResult = result?.stores.find(({ id }) => id === store);
  const openEvidence = (kind: string) => patch({ evidence: kind, evidenceRun: requestedRun }, false);
  const resultScope = new URLSearchParams({ workspace: workspaceId, mode: run.data?.scope ?? scope });
  if (requestedRun) resultScope.set('run', requestedRun);
  const feedbackScope = new URLSearchParams(resultScope);
  if (productId) feedbackScope.set('product', productId);
  const commerce = canViewCommerce && run.data && run.data.scope !== 'market' && (
    <AnalysisCommerce key={`${run.data.id}/${productId}/${store}`} workspaceId={workspaceId} userId={userId}
      runId={run.data.id} timezone={run.data.timezone} scope={run.data.scope} product={productId} store={store} />
  );
  const productURL = (id: string) => {
    const query = new URLSearchParams(params);
    query.delete('evidence');
    query.delete('evidenceRun');
    query.delete('store');
    resultScope.forEach((value, key) => query.set(key, value));
    return `/products/${id}?${query}`;
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Hasil analisis" subtitle={`Zona waktu workspace · ${timezone}`} />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-xs">Data scope
              <select className={input} value={scope} onChange={(event) => patch({ mode: event.target.value, run: undefined, evidence: undefined, evidenceRun: undefined, store: undefined })}>
                <option value="combined">Both</option><option value="business">My Business Data</option><option value="market">Market Data</option>
              </select>
            </label>
            {directory.data && directory.data.runs.length > 0 && (
              <label className="grid gap-1 text-xs">Hasil yang ditampilkan
                <select className={input} value={params.get('run') ?? ''} onChange={(event) => patch({ run: event.target.value, evidence: undefined, evidenceRun: undefined })}>
                  <option value="">Hasil valid terbaru</option>
                  {params.get('run') && !directory.data.runs.some((entry) => entry.id === params.get('run')) && <option value={params.get('run')!}>Run dari tautan</option>}
                  {directory.data.runs.filter((entry) => entry.scope === scope || entry.id === params.get('run')).map((item) =>
                    <option key={item.id} value={item.id}>{item.from_date} – {item.through_date} · {item.status}</option>)}
                </select>
              </label>
            )}
            {latest && <p role="status" className="py-2 text-xs text-text-secondary">Run terbaru · {latest.status}</p>}
            {canManage && latest && pending(latest.status) && <Button onClick={() => cancel.mutate(latest)} disabled={cancel.isPending}>Batalkan run</Button>}
          </div>
          {directory.isPending && <p role="status" className="text-sm">Memuat riwayat run…</p>}
          {directory.isError && <p role="alert" className="text-sm">{directory.error.message}</p>}
          {(start.isError || cancel.isError) && <p role="alert" className="text-sm">{start.error?.message ?? cancel.error?.message}</p>}
          {canManage && (
            <details className="border-t border-separator pt-2" open={!result}>
              <summary className="w-fit cursor-pointer rounded-[var(--radius-control)] text-sm font-medium focus-visible:outline-2 focus-visible:outline-border-focus">Jalankan analisis baru</summary>
              {directory.data?.quota && <div className="mt-2"><AnalysisRunQuota quota={directory.data.quota} /></div>}
              <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); start.mutate(); }}>
                <label className="grid gap-1 text-xs">Periode
                  <select className={input} value={params.has('from') || params.has('through') ? 'custom' : `${range}d`} onChange={(event) => patch(event.target.value === 'custom' ? { from, through } : { period: event.target.value, from: undefined, through: undefined })}>
                    <option value="7d">7 hari</option><option value="28d">28 hari</option><option value="90d">90 hari</option><option value="custom">Kustom</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs">Dari tanggal<input className={input} type="date" required value={from} onChange={(event) => patch({ from: event.target.value, through })} /></label>
                <label className="grid gap-1 text-xs">Sampai tanggal<input className={input} type="date" required min={from} value={through} onChange={(event) => patch({ through: event.target.value, from })} /></label>
                <Button type="submit" variant="primary" disabled={start.isPending || directory.isPending || !from || !through || through < from}>Run analysis</Button>
              </form>
            </details>
          )}
        </CardBody>
      </Card>
      {requestedRun && run.isPending && <p role="status">Memuat hasil analisis…</p>}
      {run.isError && <p role="alert">{run.error.message}</p>}
      {run.data && !run.data.access_revoked && !result && <p role="status" className="text-sm text-text-secondary">
        {pending(run.data.status) ? 'Analisis sedang diproses.' : 'Run ini tidak memiliki hasil yang dapat ditampilkan.'}
      </p>}
      {run.data?.access_revoked && <p role="alert">Izin sumber untuk run ini sudah dicabut. Jalankan analisis baru untuk sumber yang masih diizinkan.</p>}
      {!requestedRun && directory.isSuccess && <Card>
        <CardHeader title={`Belum ada hasil untuk ${scopeNames[scope]}`} />
        <CardBody className="space-y-2 text-sm text-text-secondary">
          {pending(latest?.status) ? <p role="status">Analisis sedang diproses. Hasil akan tampil setelah selesai.</p> :
            <p>{canManage
              ? 'Pilih periode yang memiliki data, lalu jalankan analisis.'
              : 'Pilih cakupan lain yang sudah memiliki hasil, atau minta Owner atau Editor menjalankan analisis.'}</p>}
          {canManage && !pending(latest?.status) && <div className="flex flex-wrap gap-x-4 gap-y-2">
            {scope !== 'business' && <Link className="nexora-link" to={`/monitoring?workspace=${workspaceId}`}>Periksa sumber pemantauan</Link>}
            {scope !== 'market' && <Link className="nexora-link" to={`/integrations?workspace=${workspaceId}`}>Periksa sumber bisnis</Link>}
          </div>}
        </CardBody>
      </Card>}
      {totals && result && run.data && <>
        <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
          <Badge tone={run.data.dataset_mode === 'simulated' ? 'simulated' : 'neutral'}>{run.data.dataset_mode === 'simulated' ? 'Simulated' : 'Actual'}</Badge>
          {run.data.from_date} – {run.data.through_date} · {run.data.timezone} · {run.data.model_version}
          {run.data.completed_at && <span>· {new Date(run.data.completed_at).toLocaleString('id-ID', { timeZone: run.data.timezone })}</span>}
          {run.data.stale && <Badge tone="warning">Data sumber sudah berubah</Badge>}
          {totals.unmapped_rows > 0 && <Badge tone="warning">{totals.unmapped_rows} baris tanpa mapping</Badge>}
        </div>
        <p className="text-xs text-text-muted">{scopeNames[run.data.scope]} · Cakupan run · {result.coverage.map((source) => `${source.platform} (${source.records})`).join(', ') || 'tidak ada rekaman pada periode ini'}</p>
        {result.coverage.length === 0 && <p role="status">Tidak ada data CSV, ulasan, atau mention pada periode ini.</p>}
        {(productId || store) ? <><Card>
          <CardHeader title={product?.name ?? storeResult?.name ?? 'Rincian hasil'} actions={<Button onClick={() => openEvidence('all')}>Lihat bukti</Button>} />
          <CardBody>
            {product ? <p>{product.units} unit CSV terpetakan · {product.reviews} ulasan · Rating {product.average_rating ?? '—'} · {product.mentions} mention</p>
              : storeResult ? <p>{storeResult.units} unit CSV · {storeResult.sales_rows} baris · {storeResult.unmapped_rows} tanpa mapping · {storeResult.reviews} ulasan · Rating {storeResult.average_rating ?? '—'}</p>
                : <p>Belum ada unit CSV, ulasan, atau mention terpetakan pada run ini.</p>}
            {productId && requestedRun && <div className="mt-2 flex flex-wrap gap-3 text-sm">
              <Link className="nexora-link" to={`/streams/reviews?${feedbackScope}`}>Lihat ulasan produk</Link>
              <Link className="nexora-link" to={`/voice?${feedbackScope}`}>Lihat tema produk</Link>
              <Link className="nexora-link" to={`/insights?${feedbackScope}`}>Buka Analysis Library</Link>
              {run.data.scope !== 'business' && <Link className="nexora-link" to={`/products/${productId}/benchmark?${feedbackScope}`}>Buka benchmark</Link>}
              {run.data.scope !== 'market' && <Link className="nexora-link" to={`/voice?${feedbackScope}#listing-checks`}>Periksa informasi listing</Link>}
            </div>}
          </CardBody>
        </Card>{commerce}</> : <>
          <WorkspaceOverviewSummary result={result} resultScope={resultScope} openEvidence={openEvidence} />
          {commerce}
          {(products.length > 0 || stores.length > 0 || byStore) && <Card>
            <CardHeader title="Produk dan toko" actions={<div className="flex gap-2">
              <Button aria-pressed={!byStore} onClick={() => patch({ view: undefined })}>By product</Button>
              <Button aria-pressed={byStore} onClick={() => patch({ view: 'stores' })}>By store</Button>
            </div>} />
            {(byStore ? stores : products).length ? <div className="overflow-x-auto">
              <DataTable className="min-w-[18rem] text-left">
                <thead><tr>
                  <th scope="col">{byStore ? 'Toko' : 'Produk'}</th>
                  {hasSales && <th scope="col" className="text-right">Unit CSV</th>}
                  <th scope="col">Rekaman</th>
                </tr></thead>
                <tbody>{byStore ? stores.map((item) => <tr key={item.id}>
                  <td><button className="nexora-link cursor-pointer" onClick={() => patch({ store: item.id }, false)}>{item.name}</button></td>
                  {hasSales && <td className="text-right tabular-nums">{item.sales_rows ? item.units : '—'}</td>}
                  <td>{item.reviews} ulasan{hasSales && ` · ${item.unmapped_rows} baris tanpa mapping`}</td>
                </tr>) : products.map((item) => <tr key={item.id}>
                  <td><Link className="nexora-link" to={productURL(item.id)}>{item.name}</Link></td>
                  {hasSales && <td className="text-right tabular-nums">{item.units}</td>}
                  <td>{item.reviews} ulasan · {item.mentions} mention</td>
                </tr>)}</tbody>
              </DataTable>
            </div> : <p className="p-3 text-sm text-text-muted">Belum ada rincian terpetakan.</p>}
          </Card>}
        </>}
        {totals.sales_rows > 0 && <p className="text-xs text-text-muted">Total order tidak tersedia pada data CSV ini. Unit CSV berasal dari kolom units_sold.</p>}
        {store && <Button onClick={() => patch({ store: undefined })}>Kembali ke daftar toko</Button>}
      </>}
      {evidenceKind && result && requestedRun && <AnalysisEvidence key={`${requestedRun}/${evidenceKind}/${productId}/${store}`} workspaceId={workspaceId}
        userId={userId} runId={requestedRun} timezone={run.data?.timezone ?? timezone} kind={evidenceKind} product={productId} store={store} close={() => patch({ evidence: undefined, evidenceRun: undefined })} />}
    </div>
  );
}
