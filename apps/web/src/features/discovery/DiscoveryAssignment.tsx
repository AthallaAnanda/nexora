import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';

type Assignment = components['schemas']['DiscoveryAssignment'];
const statuses = { assigned: 'Ditugaskan', needs_reassignment: 'Perlu dialihkan', closed: 'Selesai' };
const input = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';

export function DiscoveryAssignment({ workspaceId, userId, runId, evidenceId, evidenceStoreId, assignment, canManage }: {
  workspaceId: string; userId: string; runId: string; evidenceId: number;
  evidenceStoreId: string | null; assignment: Assignment | null; canManage: boolean;
}) {
  const cache = useQueryClient();
  const [choice, setChoice] = useState<{ key: string; revision: number }>();
  const revision = assignment?.revision ?? 0;
  const changed = choice && choice.revision !== revision;
  const canAssign = canManage && assignment?.status !== 'closed';
  const options = useQuery({
    enabled: canAssign,
    queryKey: ['auth', 'analysis', userId, workspaceId, 'assignment-options'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/discovery/assignment-options', {
        params: { path: { workspaceId } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Daftar petugas belum dapat dimuat.');
      return data;
    },
    retry: false, refetchInterval: 15_000, gcTime: 0,
  });
  const eligible = (options.data ?? []).filter((item) => !evidenceStoreId || item.store_id === evidenceStoreId);
  const keyFor = (item: (typeof eligible)[number]) => `${item.store_id}/${item.assignee_id}`;
  const selected = eligible.find((item) => keyFor(item) === choice?.key);
  const save = useMutation({
    mutationFn: async (option: (typeof eligible)[number]) => {
      const { data, response } = await apiClient.PUT('/api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/{evidenceId}/assignment', {
        params: { path: { workspaceId, runId, evidenceId } },
        body: { store_id: option.store_id, assignee_id: option.assignee_id, revision: choice?.revision ?? revision },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 409 ? 'Penugasan berubah. Periksa penugasan terbaru.' :
        'Penugasan belum dapat disimpan. Periksa akses petugas pada toko.');
    },
    onSuccess: () => setChoice(undefined),
    onSettled: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'discovery'] }),
        cache.invalidateQueries({ queryKey: ['auth', 'analysis', userId, workspaceId, 'assignment-options'] }),
      ]);
    },
  });
  return <section className="space-y-2 border-t border-separator pt-3" aria-label="Assignment Status">
    <h3 className="text-sm font-medium">Assignment Status</h3>
    <p className="text-sm">{assignment ? statuses[assignment.status] : 'Belum ditugaskan'}</p>
    {assignment && <p className="text-sm text-text-secondary">{assignment.assignee_name || 'Sales Admin'} · {assignment.store_name || 'Toko tidak tersedia'}</p>}
    {canAssign && options.isError && <p role="alert" className="text-sm">{options.error.message}</p>}
    {canAssign && options.isSuccess && eligible.length === 0 && <p className="text-sm text-text-secondary">Belum ada Sales Admin dengan akses toko yang sesuai.</p>}
    {canAssign && eligible.length > 0 && <form className="space-y-2" onSubmit={(event) => {
      event.preventDefault();
      if (selected && !changed) save.mutate(selected);
    }}>
      <label className="grid gap-1 text-xs">Petugas dan toko
        <select className={input} value={selected ? choice?.key : ''}
          onChange={(event) => setChoice(event.target.value ? { key: event.target.value, revision } : undefined)}>
          <option value="">Pilih Sales Admin</option>
          {eligible.map((item) => <option key={keyFor(item)} value={keyFor(item)}>
            {item.assignee_name || item.assignee_id} · {item.store_name}
          </option>)}
        </select>
      </label>
      <Button size="sm" type="submit" disabled={!selected || Boolean(changed) || save.isPending}>{assignment ? 'Alihkan tugas' : 'Tugaskan'}</Button>
    </form>}
    {save.isError && <p role="alert" className="text-sm">{save.error.message}</p>}
    {changed && <p role="status" className="text-sm">Pilih kembali petugas setelah meninjau status terbaru.</p>}
  </section>;
}
