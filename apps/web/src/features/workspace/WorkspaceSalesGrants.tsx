import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';

type Member = components['schemas']['WorkspaceMember'];
const input = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const memberLabel = (member: Member | undefined, id: string) => member?.display_name || member?.email || id;

export function WorkspaceSalesGrants({ workspaceId, userId, members }: { workspaceId: string; userId: string; members: Member[] }) {
  const cache = useQueryClient();
  const [memberId, setMemberId] = useState('');
  const [storeId, setStoreId] = useState('');
  const viewers = members.filter((member) => member.role === 'viewer');
  const grants = useQuery({
    queryKey: ['auth', 'members', userId, workspaceId, 'store-grants'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/members/store-grants', {
        params: { path: { workspaceId } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Akses toko belum dapat dimuat.');
      return data;
    },
    retry: false,
  });
  const stores = useQuery({
    enabled: viewers.length > 0,
    queryKey: ['auth', 'stores', userId, workspaceId],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/stores', {
        params: { path: { workspaceId } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Daftar toko belum dapat dimuat.');
      return data;
    },
    retry: false,
  });
  const edit = useMutation({
    mutationFn: async ({ member, store, revoke }: { member: string; store: string; revoke?: boolean }) => {
      const params = { path: { workspaceId, userId: member, storeId: store } };
      const path = '/api/workspaces/{workspaceId}/members/{userId}/store-grants/{storeId}';
      const { response } = revoke ? await apiClient.DELETE(path, { params }) : await apiClient.PUT(path, { params });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Akses toko belum dapat diperbarui.');
    },
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['auth', 'members', userId, workspaceId] }),
        cache.invalidateQueries({ queryKey: ['auth', 'analysis', userId, workspaceId, 'assignment-options'] }),
      ]);
    },
  });
  const activeGrant = grants.data?.some((grant) => grant.store_id === storeId && grant.user_id === memberId);
  return <section className="space-y-3 border-t border-separator pt-3">
    <h3 className="text-sm font-medium">Akses toko Sales Admin</h3>
    {viewers.length > 0 && <form className="space-y-2" onSubmit={(event) => {
      event.preventDefault();
      if (memberId && storeId && !activeGrant) edit.mutate({ member: memberId, store: storeId });
    }}>
      <p className="text-sm text-text-secondary">Pemberian akses ini mengubah Viewer menjadi petugas yang hanya dapat membuka tugas yang ditugaskan.</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs">Anggota
          <select className={input} value={memberId} onChange={(event) => setMemberId(event.target.value)}>
            <option value="">Pilih Viewer</option>
            {viewers.map((member) => <option key={member.user_id} value={member.user_id}>{memberLabel(member, member.user_id)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs">Toko
          <select className={input} value={storeId} onChange={(event) => setStoreId(event.target.value)}>
            <option value="">Pilih toko</option>
            {stores.data?.filter((store) => store.status === 'active').map((store) =>
              <option key={store.id} value={store.id}>{store.name}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={!memberId || !storeId || activeGrant || edit.isPending}>Beri akses toko</Button>
      </div>
    </form>}
    {grants.data && grants.data.length > 0 && <ul className="space-y-1">
      {grants.data.map((grant) => <li key={`${grant.user_id}/${grant.store_id}`} className="flex flex-wrap items-center gap-2 text-sm">
        <span>{memberLabel(members.find((member) => member.user_id === grant.user_id), grant.user_id)} · {grant.store_name}</span>
        <Button aria-label={`Cabut akses ${grant.store_name} untuk ${memberLabel(members.find((member) => member.user_id === grant.user_id), grant.user_id)}`}
          disabled={edit.isPending} onClick={() => edit.mutate({ member: grant.user_id, store: grant.store_id, revoke: true })}>Cabut akses</Button>
      </li>)}
    </ul>}
    {(grants.error || stores.error || edit.error) && <p role="alert" className="text-sm">{(edit.error || grants.error || stores.error)?.message}</p>}
  </section>;
}
