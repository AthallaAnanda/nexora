import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DiscoveryNoteMentions, DiscoveryTaskNotes } from './DiscoveryTaskNotes';
import { FirstResponseDetails, RecordFirstResponse } from './DiscoveryResponses';
import { PageTitle } from '@/components/layout/PageHeader';
import { ReminderInbox } from '@/features/reminders/ReminderInbox';

const input = 'min-h-11 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';

export function SalesInbox({ userId, signOut, signingOut, signOutError }: {
  userId: string; signOut: () => void; signingOut: boolean; signOutError: boolean;
}) {
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const workspaceParam = params.get('workspace');
  const taskId = params.get('task') ?? '';
  const workspaces = useQuery({
    queryKey: ['auth', 'sales-inbox', userId],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/sales-inbox', { signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Daftar workspace Sales Admin belum dapat dimuat.');
      return data;
    },
    retry: false, refetchInterval: 10_000, gcTime: 0,
  });
  const current = workspaces.isSuccess ? workspaceParam
    ? workspaces.data.find((item) => item.id === workspaceParam) : workspaces.data[0] : undefined;
  return <main className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-5">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-separator pb-3">
      <div className="flex items-center gap-2">
        <PageTitle>Sales Admin Inbox</PageTitle>
        {current?.dataset_mode === 'simulated' && <Badge tone="simulated">Simulated</Badge>}
      </div>
      <div className="flex gap-2">
        <Link className="nexora-link text-sm self-center" to="/">Workspaces</Link>
        <Button onClick={signOut} disabled={signingOut}>Sign out</Button>
      </div>
    </header>
    {signOutError && <p role="alert" className="text-sm">Sesi belum dapat ditutup.</p>}
    {workspaces.isPending && <p role="status">Memuat akses Sales Admin…</p>}
    {workspaces.isError && <p role="alert">{workspaces.error.message}</p>}
    {workspaces.isSuccess && workspaces.data.length === 0 && <p className="text-sm">Belum ada workspace dengan akses Sales Admin.</p>}
    {workspaces.isSuccess && workspaces.data.length > 0 && <label className="grid w-fit gap-1 text-xs">Workspace
      <select className={input} value={current?.id ?? ''} onChange={(event) => setParams({ workspace: event.target.value })}>
        {!current && <option value="" disabled>Pilih workspace</option>}
        {workspaces.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {workspaceParam && workspaces.isSuccess && !current && <p role="alert">Akses Sales Admin untuk workspace ini sudah tidak tersedia.</p>}
    {current && <ReminderInbox key={current.id} workspaceId={current.id} {...{ userId }} timezone={current.timezone} sales />}
    {current && <DiscoveryNoteMentions key={current.id} workspaceId={current.id} {...{ userId }} timezone={current.timezone} />}
    {current && <AssignedQueue key={current.id} workspaceId={current.id} userId={userId} timezone={current.timezone} selected={taskId}
      select={(task) => setParams({ workspace: current.id, task })} />}
  </main>;
}

function AssignedQueue({ workspaceId, userId, timezone, selected, select }: {
  workspaceId: string; userId: string; timezone: string; selected: string; select: (id: string) => void;
}) {
  const [page, setPage] = useState(1);
  const cache = useQueryClient();
  const list = useQuery({
    queryKey: ['auth', 'sales-inbox', userId, workspaceId, 'queue', page],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/assigned-tasks', {
        params: { path: { workspaceId }, query: { page } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Antrean sudah tidak tersedia atau akses workspace berubah.');
      return data;
    },
    retry: false, refetchInterval: 10_000, gcTime: 0,
  });
  const active = list.isSuccess ? selected || list.data.items[0]?.id || '' : '';
  const detail = useQuery({
    enabled: Boolean(active),
    queryKey: ['auth', 'sales-inbox', userId, workspaceId, 'task', active],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/assigned-tasks/{taskId}', {
        params: { path: { workspaceId, taskId: active } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Tugas sudah dialihkan atau izin sumber tidak tersedia.' : 'Tugas belum dapat dimuat.');
      return data;
    },
    retry: false, refetchInterval: 10_000, gcTime: 0,
  });

  const task = detail.isSuccess && active ? detail.data : undefined;
  const source = task?.source_url;
  const sourceLink = source && URL.canParse(source) && new URL(source).protocol === 'https:' ? source : undefined;
  return <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,.8fr)]">
    <Card>
      <CardHeader title="Assignment Status" subtitle={list.isSuccess ? `${list.data.total} tugas` : undefined} />
      {list.isPending && <CardBody><p role="status">Memuat tugas…</p></CardBody>}
      {list.isError && <CardBody><p role="alert">{list.error.message}</p></CardBody>}
      {list.isSuccess && !list.data.items.length && <CardBody><p className="text-sm">Belum ada tugas yang dapat dibuka.</p></CardBody>}
      {list.isSuccess && <ul className="divide-y divide-separator">
        {list.data.items.map((item) => <li key={item.id}>
          <button type="button" aria-pressed={item.id === active} onClick={() => select(item.id)}
            className="block w-full space-y-1 break-words px-3 py-2 text-left text-sm hover:bg-bg-sunken aria-pressed:bg-bg-nav-active">
            <span className="block font-medium">{item.product_name || item.platform || 'Tugas toko'}</span>
            <span className="block text-xs text-text-secondary">{item.store_name} · {item.status === 'closed' ? 'Selesai' : 'Ditugaskan'}{item.happened_on && ` · ${item.happened_on}`}</span>
          </button>
        </li>)}
      </ul>}
      {list.isSuccess && (list.data.total > 20 || page > 1) && <CardBody className="flex flex-wrap gap-2">
        <Button disabled={page <= 1} onClick={() => { select(''); setPage(page - 1); }}>Sebelumnya</Button>
        <Button disabled={page * 20 >= list.data.total || page >= 500} onClick={() => { select(''); setPage(page + 1); }}>Berikutnya</Button>
      </CardBody>}
    </Card>
    {active && <Card>
      <CardHeader title="Percakapan" subtitle={task ? `${task.store_name} · ${task.status === 'closed' ? 'Selesai' : 'Ditugaskan'}` : undefined} />
      <CardBody className="space-y-3 text-sm">
        {detail.isPending && <p role="status">Memuat percakapan…</p>}
        {detail.isError && <p role="alert">{detail.error.message}</p>}
        {task && (task.body ? <blockquote className="whitespace-pre-wrap break-words">{task.body}</blockquote> :
          <p>Tugas ini belum memiliki tautan percakapan.</p>)}
        {sourceLink && <a className="nexora-link" href={sourceLink} target="_blank" rel="noreferrer">Buka sumber asli</a>}
        {task?.first_response && <FirstResponseDetails value={task.first_response} timezone={timezone} />}
        {task?.body && <DiscoveryTaskNotes key={task.id} {...{ workspaceId, userId, timezone }} taskId={task.id} />}
        {task?.status === 'assigned' && task.body && <RecordFirstResponse key={`${task.id}/${task.revision}`}
          {...{ workspaceId, userId, timezone }} taskId={task.id} revision={task.revision} questionAt={task.published_at} onRecorded={() => select(task.id)} />}
      </CardBody>
    </Card>}
    {task && <Card>
      <CardHeader title="Kandidat SKU" subtitle={task.store_name} />
      <CardBody>
        {task.candidates.length > 0 ? <ul className="space-y-2 text-sm">
          {task.candidates.map(({ sku, variant_name }) => <li key={`${sku}/${variant_name}`}>
            <p className="break-words font-medium">{sku}</p>
            <p className="break-words text-xs text-text-muted">{variant_name}</p>
          </li>)}
        </ul> : <p className="text-sm text-text-secondary">Belum ada kandidat SKU untuk tugas ini.</p>}
      </CardBody>
    </Card>}
  </div>;
}
