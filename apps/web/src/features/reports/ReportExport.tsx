import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import type { ReportFilters, ReportScope } from './WorkspaceReports';

type Editors = operations['getReportExportPermissions']['responses'][200]['content']['application/json']['editors'];

export function useReportExportPermissions({ workspaceId, userId }: ReportScope) {
  const cache = useQueryClient();
  return useQuery({
    queryKey: ['auth', 'reports', userId, workspaceId, 'permissions'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/reports/export-permissions', {
        signal, params: { path: { workspaceId } },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Izin ekspor belum dapat diperiksa.');
      return data;
    },
    gcTime: 0, retry: false, refetchInterval: 15_000,
  });
}

export function ReportExportPermissions({ workspaceId, userId, editors }: ReportScope & { editors: Editors }) {
  const cache = useQueryClient();
  const update = useMutation({
    mutationFn: async ({ id, allowed }: Editors[number]) => {
      const { response } = await apiClient.PUT('/api/workspaces/{workspaceId}/reports/export-permissions/{userId}', {
        params: { path: { workspaceId, userId: id } }, body: { allowed: !allowed },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Izin ekspor belum dapat diperbarui.');
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['auth', 'reports', userId, workspaceId, 'permissions'] }),
  });
  return <Card>
    <CardHeader title="Izin ekspor Editor" />
    <CardBody>
      <ul className="space-y-2">{editors.map((editor) => <li key={editor.id} className="flex flex-wrap items-center gap-2 text-sm">
        <span>{editor.name || 'Editor'}</span>
        <Button disabled={update.isPending} onClick={() => update.mutate(editor)}>{editor.allowed ? 'Cabut izin ekspor' : 'Izinkan ekspor'}</Button>
      </li>)}</ul>
      {update.error && <p role="alert">{update.error.message}</p>}
    </CardBody>
  </Card>;
}

export function ReportExport({ workspaceId, userId, filters, hasRows }: ReportScope & { filters: ReportFilters; hasRows: boolean }) {
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const id = params.get('export') ?? '';
  const draft = useRef<string | undefined>(undefined);
  const status = useQuery({
    queryKey: ['auth', 'reports', userId, workspaceId, 'export', id, filters],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/exports/{exportId}', {
        params: { path: { workspaceId, exportId: id } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Ekspor tidak dapat dibuka. Periksa izin atau coba buat ekspor baru.');
      if (data.run_id && (data.run_id !== filters.run_id || (data.product_id ?? undefined) !== filters.product_id ||
          (data.store_id ?? undefined) !== filters.store_id)) throw new Error('Ekspor ini memakai snapshot atau filter lain.');
      return data;
    },
    gcTime: 0, retry: false,
    refetchInterval: (query) => query.state.data?.status === 'queued' ? 1000 : false,
  });
  const create = useMutation({
    mutationFn: async () => {
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/exports', {
        params: { path: { workspaceId } }, body: { id: draft.current ??= crypto.randomUUID(), ...filters },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Ekspor belum dapat dimulai. Periksa izin dan ketersediaan snapshot.');
      return data.id;
    },
    onSuccess: () => { draft.current = undefined; },
  });
  const exportId = create.data;
  useEffect(() => {
    if (!exportId || exportId === id) return;
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('run', filters.run_id);
      next.set('export', exportId);
      return next;
    }, { replace: true });
  }, [exportId, filters.run_id, id, setParams]);
  const download = useMutation({
    mutationFn: async () => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/exports/{exportId}/csv', {
        params: { path: { workspaceId, exportId: id } }, parseAs: 'blob',
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('CSV tidak tersedia. Periksa izin dan bukti sumber.');
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'nexora-store-comparison.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const pending = Boolean(id) && (status.isPending || status.data?.status === 'queued');
  return <div className="flex flex-wrap items-center gap-2 text-sm">
    <Button variant="primary" disabled={!hasRows || create.isPending || pending} onClick={() => create.mutate()}>Buat ekspor CSV</Button>
    {pending && <p role="status">CSV sedang disiapkan…</p>}
    {status.isSuccess && status.data.status === 'completed' &&
      <Button disabled={download.isPending} onClick={() => download.mutate()}>Unduh CSV</Button>}
    {status.isSuccess && status.data.status === 'unavailable' && <p role="status">Bukti sumber ekspor sudah tidak tersedia.</p>}
    {status.isSuccess && status.data.status === 'failed' && <p role="alert">Ekspor gagal. Buat ekspor baru untuk mencoba lagi.</p>}
    {(create.error || status.error || download.error) && <p role="alert">{(create.error || status.error || download.error)?.message}</p>}
  </div>;
}
