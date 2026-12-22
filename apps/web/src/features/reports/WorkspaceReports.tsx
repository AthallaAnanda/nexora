import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { AnalysisRunSelection } from '@/features/analysisRuns/AnalysisRunSelection';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ReportExport, ReportExportPermissions, useReportExportPermissions } from './ReportExport';
import { MonitorSchedules } from './MonitorSchedules';
import { MonitorInbox } from './MonitorInbox';

export type ReportScope = { workspaceId: string; userId: string };
export type ReportFilters = Omit<components['schemas']['ReportRequest'], 'id'>;
const scopes = ['business', 'combined'] as const;
const clear = ['report_product', 'report_store', 'export'];
const input = 'min-h-11 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const metric = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const columns = ['Toko', 'Kanal', 'Unit CSV', 'Rating rata-rata', 'Ulasan', 'Dengan rating', 'Positif', 'Netral', 'Negatif'];

export default function WorkspaceReports({ workspaceId, userId, role }: ReportScope & { role: components['schemas']['Workspace']['role'] }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab');
  const selected = tab === 'notifications' || (tab === 'monitoring' && role === 'owner') ? tab : 'comparison';
  const tabs = [{ id: 'comparison', label: 'Store comparison' },
    ...(role === 'owner' ? [{ id: 'monitoring', label: 'Pemantauan' }] : []), { id: 'notifications', label: 'Notifikasi' }];
  return <div className="space-y-3">
    <nav aria-label="Tampilan Reports" className="flex flex-wrap gap-2">
      {tabs.map(({ id, label }) => <Button key={id} size="sm" variant={id === selected ? 'secondary' : 'ghost'}
        aria-current={id === selected ? 'page' : undefined} onClick={() => setParams((previous) => {
          const next = new URLSearchParams(previous);
          if (id === 'comparison') next.delete('tab');
          else next.set('tab', id);
          return next;
        })}>{label}</Button>)}
    </nav>
    {selected === 'monitoring' ? <MonitorSchedules {...{ workspaceId, userId }} /> :
      selected === 'notifications' ? <MonitorInbox {...{ workspaceId, userId }} /> :
        <StoreReports {...{ workspaceId, userId, role }} />}
  </div>;
}

function StoreReports({ workspaceId, userId, role }: ReportScope & { role: components['schemas']['Workspace']['role'] }) {
  const permissions = useReportExportPermissions({ workspaceId, userId });
  const canEdit = role !== 'viewer';
  return <div className="space-y-4">
    <SavedReportViews {...{ workspaceId, userId, canEdit }} />
    <AnalysisRunSelection {...{ workspaceId, userId }} showProductFilter={false} allowedScopes={scopes} clearOnRunChange={clear}>
      {(runId) => <StoreReport key={runId} {...{ workspaceId, userId, runId, canEdit }} canExport={permissions.isSuccess && permissions.data.allowed} />}
    </AnalysisRunSelection>
    {role === 'owner' && permissions.isSuccess && permissions.data.editors.length > 0 &&
      <ReportExportPermissions {...{ workspaceId, userId }} editors={permissions.data.editors} />}
    {permissions.isError && <p role="alert">{permissions.error.message}</p>}
  </div>;
}

function StoreReport({ workspaceId, userId, runId, canEdit, canExport }: ReportScope & {
  runId: string; canEdit: boolean; canExport: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const cache = useQueryClient();
  const product = params.get('report_product') ?? '';
  const store = params.get('report_store') ?? '';
  const filters = { run_id: runId, product_id: product || undefined, store_id: store || undefined };
  const report = useQuery({
    queryKey: ['auth', 'reports', userId, workspaceId, 'comparison', filters],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/reports/store-comparison', {
        params: { path: { workspaceId }, query: filters }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 400 ? 'Filter tidak tersedia pada snapshot ini.' :
        response.status === 404 ? 'Snapshot atau bukti laporan sudah tidak tersedia.' : 'Laporan belum dapat dimuat.');
      return data;
    },
    gcTime: 0, retry: false, refetchInterval: 15_000,
  });
  function filter(values: Partial<Record<'report_product' | 'report_store', string>>) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [name, value] of Object.entries(values)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      next.delete('export');
      return next;
    });
  }
  const data = report.isSuccess ? report.data : undefined;
  return <Card>
    <CardHeader title="Store comparison" subtitle={data ? `${data.run.from_date} – ${data.run.through_date} · ${data.run.timezone} · ${data.run.dataset_mode}` : undefined} />
    <CardBody className="space-y-3">
      {report.isPending && <p role="status">Memuat laporan…</p>}
      {report.isError && <p role="alert">{report.error.message}</p>}
      {(product || store) && <Button onClick={() => filter({ report_product: '', report_store: '' })}>Reset filter laporan</Button>}
      {data && <>
        <div className="flex flex-wrap gap-2">
          <label className="grid gap-1 text-sm">Produk laporan
            <select className={input} value={product} onChange={(event) => filter({ report_product: event.target.value })}>
              <option value="">Semua produk</option>
              {data.products.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Toko laporan
            <select className={input} value={store} onChange={(event) => filter({ report_store: event.target.value })}>
              <option value="">Semua toko</option>
              {data.stores.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </div>
        {data.rows.length === 0 ? <p className="text-sm">Belum ada penjualan CSV atau ulasan untuk filter ini.</p> : <>
          <div className="overflow-x-auto">
            <DataTable className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b border-separator">
                {columns.map((column, index) => <th key={column} scope="col"
                  className={`px-2 py-2 font-medium ${index < 2 ? 'text-start' : 'text-end'}`}>{column}</th>)}
              </tr></thead>
              <tbody>{data.rows.map((row) => <tr key={row.id} className="border-b border-separator last:border-0">
                <th scope="row" className="px-2 py-2 text-start font-medium">{row.name}</th>
                <td className="px-2 py-2">{row.platform}</td>
                {[row.units, row.average_rating, row.reviews, row.rated_reviews, row.positive, row.neutral, row.negative].map((value, index) =>
                  <td key={columns[index + 2]} className="px-2 py-2 text-end tabular-nums">{value === null ? '—' : metric.format(value)}</td>)}
              </tr>)}</tbody>
            </DataTable>
          </div>
          <p className="text-xs text-text-muted">Sentimen ulasan memakai bintang 1–2 untuk negatif, 3 untuk netral, dan 4–5 untuk positif.</p>
        </>}
        {canEdit && <SaveReportView key={JSON.stringify(filters)} {...{ workspaceId, userId, filters }} />}
        {canExport && <ReportExport key={JSON.stringify(filters)} {...{ workspaceId, userId, filters }} hasRows={data.rows.length > 0} />}
      </>}
    </CardBody>
  </Card>;
}

function SavedReportViews({ workspaceId, userId, canEdit }: ReportScope & { canEdit: boolean }) {
  const [, setParams] = useSearchParams();
  const cache = useQueryClient();
  const path = { workspaceId };
  const queryKey = ['auth', 'reports', userId, workspaceId, 'views'];
  const saved = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/reports/views', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Tampilan tersimpan belum dapat dimuat.');
      return data;
    },
    gcTime: 0, refetchInterval: 15_000, retry: false,
  });
  const remove = useMutation({
    mutationFn: async (viewId: string) => {
      const { response } = await apiClient.DELETE('/api/workspaces/{workspaceId}/reports/views/{viewId}', {
        params: { path: { ...path, viewId } },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Tampilan belum dapat dihapus.');
    },
    onSuccess: () => cache.invalidateQueries({ queryKey }),
  });
  if (saved.isError) return <p role="alert">{saved.error.message}</p>;
  if (!saved.data?.length) return null;
  return <Card>
    <CardHeader title="Saved views" />
    <CardBody>
      <ul className="space-y-2">{saved.data.map((view) => <li className="flex flex-wrap items-center gap-2 text-sm" key={view.id}>
        {view.accessible ? <Button onClick={() => setParams((current) => {
          const next = new URLSearchParams(current);
          clear.forEach((key) => next.delete(key));
          next.set('run', view.run_id);
          next.set('mode', view.scope);
          if (view.product_id) next.set('report_product', view.product_id);
          if (view.store_id) next.set('report_store', view.store_id);
          return next;
        })}>{view.name}</Button> : <span>Bukti tampilan sudah tidak tersedia.</span>}
        {canEdit && <Button variant="ghost" disabled={remove.isPending}
          aria-label={view.accessible ? `Hapus tampilan ${view.name}` : 'Hapus tampilan yang tidak tersedia'}
          onClick={() => remove.mutate(view.id)}>Hapus</Button>}
      </li>)}</ul>
      {remove.error && <p role="alert">{remove.error.message}</p>}
    </CardBody>
  </Card>;
}

function SaveReportView({ workspaceId, userId, filters }: ReportScope & { filters: ReportFilters }) {
  const cache = useQueryClient();
  const [name, setName] = useState('');
  const pending = useRef<{ name: string; id: string } | undefined>(undefined);
  const save = useMutation({
    mutationFn: async (title: string) => {
      if (pending.current?.name !== title) pending.current = { name: title, id: crypto.randomUUID() };
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/reports/views', {
        params: { path: { workspaceId } }, body: { id: pending.current.id, name: title, ...filters },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Tampilan belum dapat disimpan. Periksa ketersediaan snapshot.');
    },
    onSuccess: async () => {
      pending.current = undefined;
      setName('');
      await cache.invalidateQueries({ queryKey: ['auth', 'reports', userId, workspaceId, 'views'] });
    },
  });
  return <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
    event.preventDefault();
    if (!save.isPending && name.trim()) save.mutate(name.trim());
  }}>
    <label className="grid gap-1 text-sm">Nama tampilan
      <input className={input} value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required />
    </label>
    <Button type="submit" disabled={save.isPending || !name.trim()}>Simpan tampilan</Button>
    {save.error && <p role="alert" className="w-full text-sm">{save.error.message}</p>}
  </form>;
}
