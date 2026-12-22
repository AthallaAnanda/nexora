import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { WorkspaceResourcePanels } from '@/features/workspace/WorkspaceResourcePanels';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { catalogQuotaMessage } from '@/features/catalog/catalogQuota';

type Store = components['schemas']['CatalogStore'];
type Platform = components['schemas']['StorePlatform'];
type Draft = { name: string; platform: Platform };
type Action =
  | ({ kind: 'create'; id: string } & Draft)
  | { kind: 'edit'; store: Store; draft: Draft }
  | { kind: 'status'; store: Store; status: 'active' | 'paused' }
  | { kind: 'archive'; store: Store };

const platforms: Record<Platform, string> = {
  shopee: 'Shopee',
  tiktok_shop: 'TikTok Shop',
  tokopedia: 'Tokopedia',
  instagram: 'Instagram',
  website: 'Website',
};
const inputClass = 'h-10 rounded-md border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus';

export function CatalogStores({ workspaceId, userId, canManage }: { workspaceId: string; userId: string; canManage: boolean }) {
  const queryClient = useQueryClient();
  const key = ['auth', 'stores', userId, workspaceId];
  const [draft, setDraft] = useState<Draft>({ name: '', platform: 'shopee' });
  const [editing, setEditing] = useState<Store | null>(null);
  const [archiving, setArchiving] = useState<Store | null>(null);
  const pendingCreate = useRef<Extract<Action, { kind: 'create' }> | null>(null);

  const stores = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/stores', {
        params: { path: { workspaceId } }, signal,
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load stores.');
      return data;
    },
  });

  const change = useMutation({
    mutationFn: async (action: Action) => {
      let response: Response;
      let error: components['schemas']['CatalogMutationConflict'] | undefined;
      if (action.kind === 'create') {
        ({ response, error } = await apiClient.POST('/api/workspaces/{workspaceId}/stores', {
          params: { path: { workspaceId } },
          body: { id: action.id, name: action.name, platform: action.platform },
        }));
      } else {
        const path = { workspaceId, storeId: action.store.id };
        const revision = action.store.revision;
        if (action.kind === 'archive') {
          ({ response, error } = await apiClient.DELETE('/api/workspaces/{workspaceId}/stores/{storeId}', {
            params: { path, query: { revision } },
          }));
        } else {
          ({ response, error } = await apiClient.PATCH('/api/workspaces/{workspaceId}/stores/{storeId}', {
            params: { path },
            body: action.kind === 'edit' ? { ...action.draft, revision } : { status: action.status, revision },
          }));
        }
      }
      const quota = catalogQuotaMessage(error);
      if (quota) throw new Error(quota);
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 409) throw new Error('The store changed. Reopen it and apply your changes again.');
      if (!response.ok) throw new Error('Could not save the store. Check your access and try again.');
    },
    onSuccess: (_, action) => {
      if (action.kind === 'create' || action.kind === 'edit' || (action.kind === 'archive' && editing?.id === action.store.id)) {
        setDraft({ name: '', platform: 'shopee' });
        setEditing(null);
        pendingCreate.current = null;
      }
      if (action.kind === 'archive') setArchiving(null);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  function submit() {
    const name = draft.name.trim();
    if (!name || change.isPending) return;
    if (editing) {
      change.mutate({ kind: 'edit', store: editing, draft: { ...draft, name } });
    } else {
      if (pendingCreate.current?.name !== name || pendingCreate.current.platform !== draft.platform) {
        pendingCreate.current = { kind: 'create', id: crypto.randomUUID(), platform: draft.platform, name };
      }
      change.mutate(pendingCreate.current);
    }
  }

  return (
    <WorkspaceResourcePanels
      title="Store directory"
      editor={canManage && (
        <Card>
          <CardHeader title="Store details" />
          <CardBody className="space-y-4">
            <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); submit(); }}>
              <label className="flex flex-col gap-2 text-sm font-medium">
                Store name
                <input required maxLength={100} className={inputClass} value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
              </label>
              <label className="flex flex-col gap-2 text-sm font-medium">
                Platform
                <select className={inputClass} value={draft.platform}
                  onChange={(event) => setDraft({ ...draft, platform: event.target.value as Platform })}>
                  {Object.entries(platforms).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <div className="flex gap-2">
                <Button type="submit" variant="primary" disabled={!draft.name.trim() || change.isPending}>
                  {editing ? 'Save changes' : 'Add store'}
                </Button>
                {editing && <Button disabled={change.isPending} onClick={() => {
                  setEditing(null);
                  setDraft({ name: '', platform: 'shopee' });
                  change.reset();
                }}>Cancel edit</Button>}
              </div>
            </form>
          </CardBody>
        </Card>
      )}
    >
      {change.isError && <p role="alert">{change.error.message}</p>}
      {stores.isPending && <p role="status">Loading stores…</p>}
      {stores.isError && <div className="space-y-2">
        <p role="alert">{stores.error.message}</p>
        <Button onClick={() => void stores.refetch()}>Retry</Button>
      </div>}
      {!stores.isError && stores.data?.length === 0 && <p>No stores yet.</p>}
      {!stores.isError && stores.data && (
        <ul aria-label="Stores" className="divide-y divide-separator">
          {stores.data.map((store) => (
            <li key={store.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{store.name}</p>
                <p className="text-sm text-text-secondary">{platforms[store.platform]} · {store.status}</p>
              </div>
              {canManage && (
                archiving?.id === store.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm">Archive this store?</span>
                    <Button disabled={change.isPending} onClick={() => setArchiving(null)}>Keep store</Button>
                    <Button variant="danger" disabled={change.isPending}
                      onClick={() => change.mutate({ kind: 'archive', store: archiving })}>Confirm archive</Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button aria-label={`Edit ${store.name}`} disabled={change.isPending} onClick={() => {
                      change.reset();
                      setEditing(store);
                      setDraft({ name: store.name, platform: store.platform });
                    }}>Edit</Button>
                    <Button aria-label={`${store.status === 'active' ? 'Pause' : 'Resume'} ${store.name}`}
                      disabled={change.isPending} onClick={() => change.mutate({
                        kind: 'status', store, status: store.status === 'active' ? 'paused' : 'active',
                      })}>{store.status === 'active' ? 'Pause' : 'Resume'}</Button>
                    <Button aria-label={`Archive ${store.name}`} disabled={change.isPending} onClick={() => {
                      change.reset();
                      setArchiving(store);
                    }}>Archive</Button>
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </WorkspaceResourcePanels>
  );
}
