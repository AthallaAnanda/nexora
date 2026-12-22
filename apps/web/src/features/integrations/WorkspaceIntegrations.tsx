import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SalesImportDetail, salesImportStatus } from './SalesImportDetail';
import { SourceConnections } from './SourceConnections';
import { SocialCSV } from './SocialCSV';
import { SocialReferences } from './SocialReferences';

type Role = components['schemas']['Workspace']['role'];
const fieldClass = 'min-h-10 min-w-0 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-3 text-sm focus-visible:outline-2 focus-visible:outline-border-focus';
const maxFileSize = 2 * 1024 * 1024;

const sections = [
  { id: 'connections', title: 'API connections' },
  { id: 'sales', title: 'Sales CSV' },
  { id: 'social', title: 'Social CSV' },
  { id: 'references', title: 'Curated references' },
] as const;

export function WorkspaceIntegrations({ workspaceId, userId, role }: { workspaceId: string; userId: string; role: Role }) {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const importId = params.get('import') ?? '';
  const requestedSection = params.get('section');
  const canImport = role === 'owner' || role === 'editor';
  const visibleSections = sections.filter(({ id }) => id !== 'social' || canImport);
  const section = visibleSections.find(({ id }) => id === requestedSection)?.id ?? (importId ? 'sales' : 'connections');
  const [selectedStore, setSelectedStore] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [throughDate, setThroughDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [confirmRevocation, setConfirmRevocation] = useState(false);
  const key = ['auth', 'integrations', userId, workspaceId];
  const stores = useQuery({
    queryKey: ['auth', 'stores', userId, workspaceId],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/stores', { params: { path: { workspaceId } }, signal });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load stores.');
      return data;
    },
  });
  const availableStores = stores.isError ? [] : (stores.data ?? []).filter((store) => store.status === 'active');
  const storeId = availableStores.some((store) => store.id === selectedStore) ? selectedStore : availableStores[0]?.id ?? '';
  const sourceKey = [...key, 'source', storeId];
  const source = useQuery({
    queryKey: sourceKey,
    enabled: Boolean(storeId),
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/stores/{storeId}/sales-csv-source', {
        params: { path: { workspaceId, storeId } }, signal,
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not check CSV permission.');
      return data;
    },
  });
  const recent = useQuery({
    queryKey: [...key, 'recent'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/imports', { params: { path: { workspaceId } }, signal });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load recent imports.');
      return data;
    },
  });

  function openImport(id: string) {
    const next = new URLSearchParams(params);
    next.set('section', 'sales');
    next.set('import', id);
    setParams(next);
  }

  const saveSource = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { data, response } = await apiClient.PUT('/api/workspaces/{workspaceId}/stores/{storeId}/sales-csv-source', {
        params: { path: { workspaceId, storeId: id } }, body: { active },
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not change CSV permission.');
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData([...key, 'source', data.store_id], data);
      setConfirmRevocation(false);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: key }),
  });

  const upload = useMutation({
    mutationFn: async (draft: { file: File; storeId: string; fromDate: string; throughDate: string }) => {
      if (draft.file.size < 1 || draft.file.size > maxFileSize) throw new Error('Choose a CSV file between 1 byte and 2 MiB.');
      const bytes = await crypto.subtle.digest('SHA-256', await draft.file.arrayBuffer());
      const sha256 = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/imports', {
        params: { path: { workspaceId } },
        body: { store_id: draft.storeId, from_date: draft.fromDate, through_date: draft.throughDate, sha256, byte_size: draft.file.size },
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 409) throw new Error('This file already has an import with a different date range. Open it from Recent imports.');
      if (response.status === 404) throw new Error('CSV permission for this store is unavailable.');
      if (!data) throw new Error('Could not prepare the import. Try again.');
      if (!data.upload) return data.id;

      const form = new FormData();
      for (const [name, value] of Object.entries(data.upload.fields)) form.append(name, value);
      form.append('file', draft.file);
      const stored = await fetch(data.upload.url, { method: 'POST', body: form, credentials: 'omit', redirect: 'error' }).catch(() => null);
      if (!stored?.ok) throw new Error('Could not upload the CSV. Check the connection and try again.');
      const queued = await apiClient.POST('/api/workspaces/{workspaceId}/imports/{importId}/validation', {
        params: { path: { workspaceId, importId: data.id } },
      });
      if (queued.response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!queued.data) throw new Error('The file was uploaded. Open the import below and retry validation.');
      return data.id;
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: key }),
  });

  return (
    <div className="space-y-5">
      <nav aria-label="Integration sections" className="grid max-w-full grid-cols-2 gap-x-3 border-b border-separator pb-px sm:flex sm:items-center sm:gap-6">
        {visibleSections.map(({ id, title }) => {
          const next = new URLSearchParams(params);
          if (id === 'connections') next.delete('section');
          else next.set('section', id);
          if (id !== 'sales') next.delete('import');
          return (
            <Link key={id} to={`?${next}`} aria-current={section === id ? 'page' : undefined}
              className="-mb-px flex min-h-10 shrink-0 items-center border-b-2 border-transparent px-0.5 text-sm font-medium text-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus aria-[current=page]:border-accent-solid aria-[current=page]:font-semibold aria-[current=page]:text-text-primary">
              {title}
            </Link>
          );
        })}
      </nav>
      <div hidden={section !== 'connections'}>
        <SourceConnections workspaceId={workspaceId} userId={userId} role={role} />
      </div>
      <div hidden={section !== 'sales'} className="space-y-4">
        <Card>
          <CardHeader title="Sales CSV" />
          <CardBody className="space-y-4">
            {stores.isPending && <p role="status">Loading stores…</p>}
            {stores.isError && <div className="flex items-center gap-3"><p role="alert">{stores.error.message}</p><Button onClick={() => void stores.refetch()}>Retry</Button></div>}
            {stores.data && availableStores.length === 0 && !stores.isError && (
              <p className="text-sm text-text-secondary">No active stores. <Link className="nexora-link" to={`/monitoring/stores?workspace=${workspaceId}`}>Manage stores</Link></p>
            )}
            {storeId && (
              <>
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  Store
                  <select value={storeId} className={fieldClass} disabled={saveSource.isPending || upload.isPending} onChange={(event) => {
                    setSelectedStore(event.target.value);
                    setConfirmRevocation(false);
                    saveSource.reset();
                    upload.reset();
                  }}>
                    {availableStores.map((store) => <option value={store.id} key={store.id}>{store.name}</option>)}
                  </select>
                </label>
                {source.isPending && <p role="status">Checking CSV permission…</p>}
                {source.isError && <div className="flex items-center gap-3"><p role="alert">{source.error.message}</p><Button onClick={() => void source.refetch()}>Retry</Button></div>}
                {!source.isError && source.data && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={source.data.active ? 'positive' : 'warning'}>{source.data.active ? 'CSV access enabled' : 'CSV access required'}</Badge>
                    {role === 'owner' && (confirmRevocation ? (
                      <>
                        <span className="text-sm text-text-secondary">Remove access to this store’s imports?</span>
                        <Button onClick={() => setConfirmRevocation(false)} disabled={saveSource.isPending}>Keep access</Button>
                        <Button variant="danger" disabled={saveSource.isPending} onClick={() => saveSource.mutate({ id: storeId, active: false })}>Confirm revocation</Button>
                      </>
                    ) : (
                      <Button disabled={saveSource.isPending || upload.isPending} onClick={() => {
                        if (source.data.active) setConfirmRevocation(true);
                        else saveSource.mutate({ id: storeId, active: true });
                      }}>{source.data.active ? 'Revoke CSV access' : 'Allow CSV access'}</Button>
                    ))}
                    {role === 'editor' && !source.data.active && <span className="text-sm text-text-secondary">Ask a workspace Owner to allow CSV access.</span>}
                  </div>
                )}
              </>
            )}
            {saveSource.isError && <p role="alert" className="text-sm text-danger-text">{saveSource.error.message}</p>}
            {storeId && canImport && source.data?.active && !source.isError && (
              <form className="space-y-4 border-t border-separator pt-4" onSubmit={(event) => {
                event.preventDefault();
                if (file && fromDate && throughDate && throughDate >= fromDate && !upload.isPending) {
                  upload.mutate({ file, storeId, fromDate, throughDate }, { onSuccess: openImport });
                }
              }}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    From date
                    <input className={fieldClass} type="date" value={fromDate} max={throughDate || undefined} required disabled={upload.isPending} onChange={(event) => setFromDate(event.target.value)} />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Through date
                    <input className={fieldClass} type="date" value={throughDate} min={fromDate || undefined} required disabled={upload.isPending} onChange={(event) => setThroughDate(event.target.value)} />
                  </label>
                </div>
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  CSV file
                  <input className="max-w-full text-sm" type="file" accept=".csv,text/csv" required disabled={upload.isPending} onChange={(event) => setFile(event.target.files?.[0] ?? null)} aria-describedby="csv-format" />
                </label>
                <p id="csv-format" className="break-words text-xs text-text-secondary">UTF-8 CSV, up to 2 MiB, with source_row_id, business_date, sku, and units_sold columns.</p>
                <Button type="submit" variant="primary" disabled={!file || !fromDate || !throughDate || throughDate < fromDate || upload.isPending || saveSource.isPending}>
                  {upload.isPending ? 'Uploading…' : 'Upload and validate'}
                </Button>
                {upload.isError && <p role="alert" className="text-sm text-danger-text">{upload.error.message}</p>}
              </form>
            )}
          </CardBody>
        </Card>
        {importId && <SalesImportDetail key={importId} workspaceId={workspaceId} importId={importId} userId={userId} canImport={canImport} />}
        <Card>
          <CardHeader title="Recent imports" />
          {recent.isPending && <CardBody><p role="status">Loading imports…</p></CardBody>}
          {recent.isError && <CardBody><p role="alert">{recent.error.message}</p><Button onClick={() => void recent.refetch()}>Retry</Button></CardBody>}
          {!recent.isError && recent.data?.length === 0 && <CardBody><p className="text-sm text-text-secondary">No imports yet.</p></CardBody>}
          {!recent.isError && recent.data && recent.data.length > 0 && (
            <ul className="divide-y divide-separator" aria-label="Recent imports">
              {recent.data.map((item) => (
                <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" key={item.id}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{availableStores.find((store) => store.id === item.store_id)?.name ?? item.platform}</p>
                    <p className="text-xs text-text-secondary">{item.from_date} to {item.through_date} ({salesImportStatus[item.status]})</p>
                  </div>
                  <Button aria-label={`Open import ${item.from_date} through ${item.through_date}`} onClick={() => openImport(item.id)} disabled={item.id === importId}>Open</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {canImport && <div hidden={section !== 'social'}><SocialCSV key={workspaceId} workspaceId={workspaceId} owner={role === 'owner'} /></div>}
      <div hidden={section !== 'references'}><SocialReferences workspaceId={workspaceId} userId={userId} editable={canImport} /></div>
    </div>
  );
}
