import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';

type Listing = components['schemas']['CatalogListing'];
type Variant = components['schemas']['CatalogNamedEntry'];
type Draft = components['schemas']['CatalogListingTarget'] & { external_listing_id: string };

const emptyDraft: Draft = { store_id: '', variant_id: '', sku: '', external_listing_id: '' };
const inputClass = 'h-10 rounded-md border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus';

export function CatalogListings({ workspaceId, productId, userId, variants, canManage }: {
  workspaceId: string;
  productId: string;
  userId: string;
  variants: Variant[];
  canManage: boolean;
}) {
  const cache = useQueryClient();
  const key = ['auth', 'catalog', userId, workspaceId, 'listings', productId];
  const [draft, setDraft] = useState(emptyDraft);
  const [editing, setEditing] = useState<Listing | null>(null);
  const [archiving, setArchiving] = useState<Listing | null>(null);
  const pending = useRef<{ id: string; payload: string } | null>(null);
  const path = { workspaceId, productId };
  const stores = useQuery({
    queryKey: ['auth', 'stores', userId, workspaceId],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/stores', { signal, params: { path: { workspaceId } } });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load stores.');
      return data;
    },
  });
  const listings = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/products/{productId}/listings', { signal, params: { path } });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load listings.');
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      const payload = { ...draft, sku: draft.sku.trim(), external_listing_id: draft.external_listing_id.trim() };
      let response: Response;
      if (editing) {
        response = (await apiClient.PATCH('/api/workspaces/{workspaceId}/products/{productId}/listings/{listingId}', {
          params: { path: { ...path, listingId: editing.id } }, body: { ...payload, revision: editing.revision },
        })).response;
      } else {
        const fingerprint = JSON.stringify(payload);
        if (pending.current?.payload !== fingerprint) pending.current = { id: crypto.randomUUID(), payload: fingerprint };
        response = (await apiClient.POST('/api/workspaces/{workspaceId}/products/{productId}/listings', {
          params: { path }, body: { ...payload, id: pending.current.id },
        })).response;
      }
      if (response.status === 409) throw new Error(editing
        ? 'This SKU is already mapped in the selected store, or the listing changed. Check and try again.'
        : 'This SKU is already mapped in the selected store.');
      if (!response.ok) throw new Error('Could not save the listing. Check the store and variant and try again.');
    },
    onSuccess: () => {
      pending.current = null;
      setEditing(null);
      setDraft(emptyDraft);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: key }),
  });
  const archive = useMutation({
    mutationFn: async (listing: Listing) => {
      const { response } = await apiClient.DELETE('/api/workspaces/{workspaceId}/products/{productId}/listings/{listingId}', {
        params: { path: { ...path, listingId: listing.id }, query: { revision: listing.revision } },
      });
      if (!response.ok) throw new Error('Could not archive the listing. Refresh and try again.');
    },
    onSuccess: (_, listing) => {
      setArchiving(null);
      if (editing?.id === listing.id) {
        setEditing(null);
        setDraft(emptyDraft);
      }
    },
    onSettled: () => cache.invalidateQueries({ queryKey: key }),
  });
  const busy = save.isPending || archive.isPending;

  return (
    <section className="space-y-3 border-t border-separator pt-4">
      <h3 className="text-lg font-semibold">Listings</h3>
      {(stores.isPending || listings.isPending) && <p role="status">Loading listings…</p>}
      {(stores.isError || listings.isError) && (
        <div className="space-y-2">
          <p role="alert">Could not load listing data.</p>
          <Button onClick={() => { void stores.refetch(); void listings.refetch(); }}>Retry</Button>
        </div>
      )}
      {canManage && !stores.isError && stores.data && (
        stores.data.length && variants.length ? (
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            if (!busy) save.mutate();
          }}>
            <label className="flex flex-col gap-2 text-sm font-medium">
              Listing store
              <select required className={inputClass} value={draft.store_id}
                onChange={(event) => setDraft({ ...draft, store_id: event.target.value })}>
                <option value="">Choose a store</option>
                {stores.data.map((store) => <option key={store.id} value={store.id}>{store.name}{store.status === 'paused' ? ' (paused)' : ''}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium">
              Listing variant
              <select required className={inputClass} value={draft.variant_id}
                onChange={(event) => setDraft({ ...draft, variant_id: event.target.value })}>
                <option value="">Choose a variant</option>
                {variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium">
              Store SKU
              <input required maxLength={100} className={inputClass} value={draft.sku}
                onChange={(event) => setDraft({ ...draft, sku: event.target.value })} />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium">
              Marketplace listing ID (optional)
              <input maxLength={100} className={inputClass} value={draft.external_listing_id}
                onChange={(event) => setDraft({ ...draft, external_listing_id: event.target.value })} />
            </label>
            <div className="flex gap-2">
              <Button type="submit" variant="primary" disabled={busy || !draft.store_id || !draft.variant_id || !draft.sku.trim()}>
                {editing ? 'Save listing' : 'Add listing'}
              </Button>
              {editing && <Button disabled={busy} onClick={() => { setEditing(null); setDraft(emptyDraft); save.reset(); }}>Cancel listing edit</Button>}
            </div>
          </form>
        ) : <p>Add a store and a product variant to create a listing.</p>
      )}
      {save.isError && <p role="alert">{save.error.message}</p>}
      {archive.isError && <p role="alert">{archive.error.message}</p>}
      {!listings.isError && listings.data?.length === 0 && <p>No listings yet.</p>}
      {!listings.isError && listings.data && (
        <ul aria-label="Product listings" className="divide-y divide-separator">
          {listings.data.map((listing) => {
            const store = stores.data?.find((item) => item.id === listing.store_id);
            const variant = variants.find((item) => item.id === listing.variant_id);
            return (
              <li key={listing.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{listing.sku}</p>
                  <p className="text-sm text-text-secondary">{store?.name ?? 'Store unavailable'} · {variant?.name ?? 'Variant unavailable'}</p>
                  {listing.external_listing_id && <p className="text-sm text-text-secondary">{listing.external_listing_id}</p>}
                </div>
                {canManage && (
                  archiving?.id === listing.id ? (
                    <div className="flex gap-2">
                      <Button disabled={busy} onClick={() => setArchiving(null)}>Keep listing</Button>
                      <Button variant="danger" disabled={busy} onClick={() => archive.mutate(archiving)}>Confirm listing archive</Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button disabled={busy} aria-label={`Edit listing ${listing.sku} at ${store?.name ?? 'store'}`} onClick={() => {
                        save.reset();
                        setEditing(listing);
                        setDraft({ store_id: listing.store_id, variant_id: listing.variant_id, sku: listing.sku, external_listing_id: listing.external_listing_id ?? '' });
                      }}>Edit</Button>
                      <Button disabled={busy} aria-label={`Archive listing ${listing.sku} at ${store?.name ?? 'store'}`} onClick={() => {
                        archive.reset();
                        setArchiving(listing);
                      }}>Archive</Button>
                    </div>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
