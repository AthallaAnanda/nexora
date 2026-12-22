import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

const endpoint = '/api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/index';
const numeric = new Intl.NumberFormat('id-ID');

export function DiscoverySemanticIndex({ workspaceId, userId, runId, isOwner }: {
  workspaceId: string; userId: string; runId: string; isOwner: boolean;
}) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [acknowledge, setAcknowledge] = useState(false);
  const path = { workspaceId, runId };
  const searchKey = ['auth', 'analysis', userId, workspaceId, runId];
  const indexKey = [...searchKey, 'discovery-index'];
  const index = useQuery({
    queryKey: indexKey, enabled: open,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET(endpoint, { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Status indeks semantik belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: ({ state }) =>
      ['queued', 'running'].includes(state.data?.job?.status ?? '') ? 2500 : 15_000,
  });
  const start = useMutation({
    mutationFn: async (execution: number) => {
      const { response, data } = await apiClient.POST(endpoint, { params: { path }, body: { acknowledge: true, execution } });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 409 ? 'Status atau model indeks sudah berubah.' : 'Pengindeksan belum dapat dimulai.');
    },
    onSuccess: () => setAcknowledge(false),
    onSettled: () => cache.invalidateQueries({ queryKey: indexKey }),
  });
  if (!open) return <Button aria-expanded={false} onClick={() => setOpen(true)}>Indeks semantik</Button>;
  const job = index.data?.job;
  const canStart = isOwner && index.data?.configured && index.data.pgvector &&
    (!job || job.status === 'failed' && index.data.compatible);

  return <Card>
    <CardHeader title="Indeks semantik"
      actions={<Button aria-expanded={true} onClick={() => setOpen(false)}>Tutup pengaturan indeks</Button>} />
    <CardBody className="space-y-2 text-sm">
      {index.isPending && <p role="status">Memuat status indeks…</p>}
      {index.isError && <p role="alert">{index.error.message}</p>}
      {index.isSuccess && <>
        {!index.data.pgvector && <p>pgvector belum tersedia pada database.</p>}
        {!index.data.configured && <p>Provider embedding belum dikonfigurasi.</p>}
        {job && <p className="text-xs text-text-muted">{job.model} · {job.version}</p>}
        {job?.status === 'queued' && <p role="status">Pengindeksan dalam antrean.</p>}
        {job?.status === 'running' && <p role="status">Mengindeks {numeric.format(job.processed)} dari {numeric.format(job.eligible)} percakapan.</p>}
        {job?.status === 'completed' && <p>
          {numeric.format(job.processed)} dari {numeric.format(job.candidates)} percakapan terindeks.
          {job.eligible < job.candidates && ' Teks kosong atau lebih dari 2.000 karakter dilewati.'}
        </p>}
        {job?.status === 'failed' && <p role="status">Pembuatan indeks gagal. {index.data.compatible && 'Owner dapat melanjutkan dari batch terakhir.'}</p>}
        {job && !index.data.compatible && index.data.configured && <p>Model job berbeda dari konfigurasi yang aktif.</p>}
        {!job && index.data.configured && index.data.pgvector && !isOwner && <p>Owner dapat memulai pengindeksan untuk snapshot ini.</p>}
      </>}
      {canStart && <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        if (acknowledge && !start.isPending) start.mutate(job?.execution ?? 0);
      }}>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={acknowledge} onChange={(event) => setAcknowledge(event.target.checked)} className="mt-1" />
          <span>Saya berwenang mengirim teks percakapan pada snapshot ini ke OpenAI untuk membuat indeks semantik.</span>
        </label>
        <Button type="submit" size="sm" disabled={!acknowledge || start.isPending}>{job ? 'Lanjutkan pengindeksan' : 'Mulai pengindeksan'}</Button>
      </form>}
      {start.isError && <p role="alert">{start.error.message}</p>}
    </CardBody>
  </Card>;
}
