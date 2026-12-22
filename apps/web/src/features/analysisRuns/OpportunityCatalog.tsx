import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { OpportunityPriorityLists, effortLabel, opportunityStatusLabel } from './OpportunityPriorityLists';

type Priority = components['schemas']['AnalysisOpportunityPriority'];
type Filters = operations['getAnalysisOpportunity']['parameters']['query'];
type Action = operations['recordAnalysisOpportunity']['requestBody']['content']['application/json']['action'];
const storeStatus = { manual: 'Katalog manual', ready: 'Impor tersedia', failed: 'Impor gagal', pending: 'Impor belum siap', unavailable: 'Sumber tidak tersedia' };
const actionLabel = {
  confirm_catalog: 'Katalog dikonfirmasi', monitor: 'Masuk Monitor List', resume_review: 'Kembali ke review',
  save_candidate: 'Estimasi upaya disimpan', prioritize: 'Dipindahkan ke urutan teratas', restore_priority: 'Kembali ke urutan otomatis',
};
const filterKeys = ['platform', 'review_platform', 'rule', 'exclude_thread', 'exclude_thread_platform'] as const;
const field = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const numeric = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const validSize = /^(?:0|[1-9][0-9]{0,6})(?:\.[0-9]{1,3})?$/;

export function OpportunityCatalog({ workspaceId, userId, runId, product, demand, timezone, canManage }: {
  workspaceId: string; userId: string; runId: string; product?: string;
  demand: number; timezone: string; canManage: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const cache = useQueryClient();
  const amount = params.get('amount_ml') ?? '';
  const filters: Filters = { product, amount_ml: amount || undefined };
  for (const key of filterKeys) filters[key] = params.get(key) || undefined;
  const queryKey = ['auth', 'analysis', userId, workspaceId, runId, 'opportunity', filters];
  const path = { workspaceId, runId };
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity', {
        params: { path, query: filters }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Run, produk, atau bukti sumber sudah tidak tersedia.' : 'Pemeriksaan katalog belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  const priorityKey = ['auth', 'analysis', userId, workspaceId, runId, 'opportunity-priorities'];
  const priorities = useQuery({
    queryKey: priorityKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity-priorities', {
        params: { path }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Daftar prioritas belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  const [sizeError, setSizeError] = useState('');
  const data = query.isError ? undefined : query.data;
  const current = data?.events.find((event) => event.action === 'monitor' || event.action === 'resume_review');
  const priority = priorities.isSuccess ? priorities.data.items.find((entry) =>
    entry.product_id === product && Number(entry.amount_ml) === Number(amount) && filterKeys.every((key) => (entry.filters[key] ?? '') === (filters[key] ?? '')),
  ) : undefined;
  const ready = demand > 0 && (data?.status === 'sku-matched' || data?.status === 'complete-no-match') &&
    current?.action !== 'monitor' && (!priority || priority.bucket === 'ready');
  const shortDate = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });

  function openCandidate(entry: Priority) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('product', entry.product_id);
      next.set('amount_ml', entry.amount_ml);
      for (const key of filterKeys) {
        const value = entry.filters[key];
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  }

  return <>
    <Card>
      <CardHeader title={ready ? 'Ready to test' : 'Pemeriksaan katalog'} />
      <CardBody className="space-y-3">
        {!product ? <p className="text-sm">Pilih produk untuk memeriksa pasangan SKU.</p> :
          <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
            event.preventDefault();
            const value = String(new FormData(event.currentTarget).get('amount') ?? '').trim().replace(',', '.');
            if (!validSize.test(value) || Number(value) <= 0) {
              setSizeError('Isi ukuran positif dengan maksimal tiga angka desimal.');
              return;
            }
            setSizeError('');
            setParams((previous) => {
              const next = new URLSearchParams(previous);
              next.set('amount_ml', String(Number(value)));
              return next;
            });
          }}>
            <label className="grid gap-1 text-sm">Ukuran target satuan (ml)
              <input key={amount} name="amount" defaultValue={amount} required inputMode="decimal" maxLength={11} className={`${field} w-40`} />
            </label>
            <Button type="submit" size="sm">Periksa SKU</Button>
          </form>}
        {sizeError && <p role="alert" className="text-sm">{sizeError}</p>}
        {query.isPending && <p role="status" className="text-sm">Memuat pemeriksaan katalog…</p>}
        {query.isError && <p role="alert" className="text-sm">{query.error.message}</p>}
        {data && !data.version && <p role="status" className="text-sm">Buat run baru untuk memeriksa snapshot katalog.</p>}
        {data?.version && !data.status && data.stores.length === 0 && <p role="status" className="text-sm">Katalog belum terhubung pada run ini.</p>}
        {data?.status && <>
          <p role="status" className="text-sm font-medium">{opportunityStatusLabel[data.status]}</p>
          {priority?.concentrated && <p className="text-sm">Terkonsentrasi pada satu utas. Periksa bukti tambahan sebelum melanjutkan uji.</p>}
          {ready && <p className="text-sm">{data.status === 'sku-matched' ?
            'Periksa judul dan deskripsi listing SKU yang cocok. Uji apakah penjelasan ukuran mengurangi pertanyaan pelanggan.' :
            'Uji minat pada varian ukuran ini. Pemeriksaan mencakup katalog aktif pada run dan produk terpilih.'}</p>}
          {data.status === 'ambiguous-pair' && <p className="text-sm">Periksa pemetaan varian dan kemasan. Bundel dan tester memerlukan peninjauan.</p>}
          {data.status === 'partial-import' && <p className="text-sm">{data.unverified_listings
            ? 'Ada pemetaan SKU yang belum terverifikasi dalam impor toko.'
            : data.can_confirm ? 'Konfirmasikan cakupan jika semua listing produk di toko aktif sudah diperiksa.'
              : 'Pemeriksaan terbatas pada toko dengan bukti katalog yang tersedia.'}</p>}
          {data.stores.length > 0 && <ul className="space-y-1 text-sm">
            {data.stores.map((store) => <li key={store.store_id}>
              {store.store_name} · {storeStatus[store.status]}{store.synced_at && ` · ${shortDate.format(new Date(store.synced_at))}`}
            </li>)}
          </ul>}
          {data.listings.length > 0 && <ul className="space-y-2 text-sm">
            {data.listings.map((listing) => <li key={listing.listing_id} className="break-words rounded-md border border-separator p-2">
              <p>{listing.store_name} · SKU {listing.sku} · {listing.variant_name} · {listing.match === 'exact' ? 'Satuan cocok' : 'Perlu verifikasi'}</p>
              <p className="text-xs text-text-muted">
                {listing.packaging ? `${listing.packaging.units_per_pack} × ${numeric.format(Number(listing.packaging.amount_per_unit))} ${listing.packaging.unit}${listing.packaging.tester ? ' · Tester' : ''}` : 'Ukuran belum diketahui'}
                {listing.listing_reference && ` · Listing ${listing.listing_reference}`} · Listing v{listing.listing_revision} · Varian v{listing.variant_revision}
                {listing.source_revision !== null && ` · Impor v${listing.source_revision}`}
              </p>
            </li>)}
          </ul>}
          {canManage && priority && priority.demand_count > 0 && <Link className="nexora-link text-sm"
            to={`/insights?${new URLSearchParams({ workspace: workspaceId, tab: 'decisions', source_kind: 'opportunity',
              source_id: priority.id, source_run: runId })}`}>Buat usulan keputusan</Link>}
          {canManage && <OpportunityReview key={JSON.stringify(filters)} {...{ filters, path, queryKey, priorityKey, priority }}
            canConfirm={data.can_confirm && data.status === 'partial-import'} monitored={current?.action === 'monitor'} />}
          {data.events.length > 0 && <details className="text-sm">
            <summary className="cursor-pointer">Riwayat review</summary>
            <ul className="mt-2 space-y-2">{data.events.map((event) => <li key={event.id}>
              <p>{actionLabel[event.action]}{event.effort && ` · ${effortLabel[event.effort]}`} · {shortDate.format(new Date(event.created_at))}</p><p className="break-words text-text-muted">{event.reason}</p>
            </li>)}</ul>
          </details>}
        </>}
      </CardBody>
    </Card>
    {priorities.isError && <p role="alert" className="text-sm">{priorities.error.message}</p>}
    {data?.version && priorities.isSuccess && <OpportunityPriorityLists items={priorities.data.items} timezone={timezone} open={openCandidate} />}
  </>;
}

function OpportunityReview({ filters, path, queryKey, priorityKey, priority, canConfirm, monitored }: {
  filters: Filters; path: { workspaceId: string; runId: string }; queryKey: unknown[];
  priorityKey: unknown[]; priority?: Priority; canConfirm: boolean; monitored: boolean;
}) {
  const cache = useQueryClient();
  const [action, setAction] = useState<Action>();
  const [reason, setReason] = useState('');
  const [effort, setEffort] = useState<keyof typeof effortLabel>(priority?.effort ?? 'medium');
  const retry = useRef<{ value: string; id: string } | undefined>(undefined);
  const record = useMutation({
    mutationFn: async ({ action: selected, reason: note, effort: estimate }: { action: Action; reason: string; effort?: keyof typeof effortLabel }) => {
      const value = JSON.stringify({ selected, note, estimate });
      if (retry.current?.value !== value) retry.current = { value, id: crypto.randomUUID() };
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity', {
        params: { path, query: filters }, body: { action: selected, reason: note, effort: estimate, id: retry.current.id },
      });
      if (!data) throw new Error(response.status === 409 ? 'Katalog belum dapat dikonfirmasi. Periksa cakupan toko pada run.' : 'Keputusan review gagal disimpan.');
      return data;
    },
    onSuccess: async (data) => {
      cache.setQueryData(queryKey, data);
      await Promise.all([cache.invalidateQueries({ queryKey: queryKey.slice(0, -1) }), cache.invalidateQueries({ queryKey: priorityKey })]);
      retry.current = undefined;
      setReason('');
      setAction(undefined);
    },
  });
  if (!action) return <div className="flex flex-wrap gap-2">
    {canConfirm && <Button size="sm" onClick={() => setAction('confirm_catalog')}>Konfirmasi kelengkapan katalog</Button>}
    <Button size="sm" onClick={() => setAction(monitored ? 'resume_review' : 'monitor')}>
      {monitored ? 'Kembalikan ke review' : 'Simpan untuk dipantau'}
    </Button>
    <Button size="sm" onClick={() => { setEffort(priority?.effort ?? 'medium'); setAction('save_candidate'); }}>
      {priority?.effort ? 'Ubah estimasi upaya' : 'Simpan untuk prioritas'}
    </Button>
    {priority && <Button size="sm" onClick={() => setAction(priority.override_reason ? 'restore_priority' : 'prioritize')}>
      {priority.override_reason ? 'Gunakan urutan otomatis' : 'Pindahkan ke urutan teratas'}
    </Button>}
  </div>;
  return <form className="space-y-2" onSubmit={(event) => {
    event.preventDefault();
    if (reason.trim() && !record.isPending) record.mutate({ action, reason: reason.trim(), effort: action === 'save_candidate' ? effort : undefined });
  }}>
    {action === 'save_candidate' && <label className="grid gap-1 text-sm"><span>Estimasi upaya uji</span>
      <select className={`${field} max-w-xs`} value={effort} onChange={(event) => setEffort(event.target.value as keyof typeof effortLabel)}>
        {Object.entries(effortLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>}
    <label className="grid gap-1 text-sm">{action === 'confirm_catalog' ? 'Dasar konfirmasi seluruh toko aktif' :
      action === 'save_candidate' ? 'Alasan estimasi upaya' : 'Alasan keputusan'}
      <textarea className={`${field} py-2`} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
    </label>
    <div className="flex gap-2"><Button type="submit" size="sm" variant="primary" disabled={!reason.trim() || record.isPending}>Simpan keputusan</Button>
      <Button size="sm" disabled={record.isPending} onClick={() => { record.reset(); setAction(undefined); }}>Batal</Button></div>
    {record.isError && <p role="alert" className="text-sm">{record.error.message}</p>}
  </form>;
}
