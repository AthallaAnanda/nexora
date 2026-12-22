import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';

const fieldClass = 'min-h-9 min-w-0 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-sm focus-visible:outline-2 focus-visible:outline-border-focus';

export function SalesSKUMapping({ workspaceId, importId, userId, storeId, sku, onSelectSKU, canEdit }: {
  workspaceId: string; importId: string; userId: string; storeId: string; sku: string; onSelectSKU: (sku: string) => void; canEdit: boolean;
}) {
  const [draftSKU, setDraftSKU] = useState('');
  return (
    <section className="space-y-3 border-t border-separator pt-3">
      <h3 className="text-sm font-semibold">SKU mapping</h3>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (draftSKU.trim()) onSelectSKU(draftSKU.trim());
      }}>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium">
          Source SKU
          <input className={fieldClass} maxLength={200} value={draftSKU} onChange={(event) => setDraftSKU(event.target.value)} />
        </label>
        <Button type="submit" disabled={!draftSKU.trim()}>Find SKU</Button>
      </form>
      {sku && <MappingForm key={sku} {...{ workspaceId, importId, userId, storeId, sku, canEdit }} />}
    </section>
  );
}

function MappingForm({ workspaceId, importId, userId, storeId, sku, canEdit }: {
  workspaceId: string; importId: string; userId: string; storeId: string; sku: string; canEdit: boolean;
}) {
  const [productId, setProductId] = useState('');
  const [listingId, setListingId] = useState('');
  const queryClient = useQueryClient();
  const prefix = ['auth', 'integrations', userId, workspaceId, 'import', importId];
  const params = { path: { workspaceId, importId }, query: { sku } };
  const history = useQuery({
    queryKey: [...prefix, 'mapping', sku],
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/imports/{importId}/sku-mapping', { params, signal });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 404) return null;
      if (!data) throw new Error('Could not load the SKU mapping.');
      return data;
    },
  });
  const products = useQuery({
    queryKey: [...prefix, 'mapping-products'],
    enabled: canEdit && Boolean(history.data),
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/products', { params: { path: { workspaceId } }, signal });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load catalog products.');
      return data;
    },
  });
  const listings = useQuery({
    queryKey: [...prefix, 'mapping-listings', productId],
    enabled: canEdit && Boolean(history.data && productId),
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/products/{productId}/listings', {
        params: { path: { workspaceId, productId } }, signal,
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load product listings.');
      return data.filter((listing) => listing.store_id === storeId);
    },
  });
  const save = useMutation({
    mutationFn: async (target: { listing_id: string } | { restore_revision: number }) => {
      if (!history.data) throw new Error('Load the latest correction before editing.');
      const { data, response } = await apiClient.PUT('/api/workspaces/{workspaceId}/imports/{importId}/sku-mapping', {
        params, body: { expected_revision: history.data.revision, ...target },
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 409) throw new Error('The mapping changed. Review the current revision and try again.');
      if (response.status === 404) throw new Error('The import or listing is unavailable.');
      if (!data) throw new Error('Could not save the mapping.');
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: prefix }),
  });
  return (
    <div className="space-y-3 rounded-[var(--radius-control)] border border-separator p-3">
      <p className="break-words text-sm font-medium">{sku}</p>
      {history.isPending && <p role="status">Loading mapping…</p>}
      {history.data === null && <p role="alert" className="text-sm">This SKU is unavailable in the import.</p>}
      {history.isError && <p role="alert" className="text-sm">{history.error.message}</p>}
      {!history.isError && history.data && (
        <>
          <p className="text-xs text-text-secondary">{history.data.revision ? `Correction revision ${history.data.revision}` : 'Using catalog SKU matching'}</p>
          {canEdit && (
            <div className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex min-w-0 flex-col gap-1 text-xs font-medium">Catalog product
                  <select className={fieldClass} value={productId} disabled={save.isPending || products.isPending || products.isError}
                    onChange={(event) => { setProductId(event.target.value); setListingId(''); }}>
                    <option value="">Choose a product</option>
                    {products.data?.map((product) => <option value={product.id} key={product.id}>{product.name}</option>)}
                  </select>
                </label>
                <label className="flex min-w-0 flex-col gap-1 text-xs font-medium">Store listing
                  <select className={fieldClass} value={listingId} disabled={save.isPending || !productId || listings.isPending || listings.isError}
                    onChange={(event) => setListingId(event.target.value)}>
                    <option value="">{productId && listings.data?.length === 0 ? 'No listings in this store' : 'Choose a listing'}</option>
                    {listings.data?.map((listing) => <option value={listing.id} key={listing.id}>{listing.sku}</option>)}
                  </select>
                </label>
              </div>
              {(products.isError || listings.isError) && <p role="alert" className="text-sm">{(products.error ?? listings.error)?.message}</p>}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={!listingId || save.isPending} onClick={() => save.mutate({ listing_id: listingId })}>Save mapping</Button>
                {history.data.history[0]?.listing_id && (
                  <Button disabled={save.isPending} onClick={() => save.mutate({ restore_revision: 0 })}>Restore catalog mapping</Button>
                )}
              </div>
            </div>
          )}
          {history.data.history.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer font-medium">Correction history</summary>
              <ul className="mt-2 divide-y divide-separator">
                {history.data.history.map((item) => (
                  <li key={item.revision} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="break-all">Revision {item.revision} ({new Date(item.corrected_at).toLocaleString()})<br />{item.listing_id ?? 'Catalog default'}</span>
                    {canEdit && item.revision !== history.data?.revision && (
                      <Button disabled={save.isPending} onClick={() => save.mutate({ restore_revision: item.revision })}>Restore revision {item.revision}</Button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {save.isError && <p role="alert" className="text-sm text-danger-text">{save.error.message}</p>}
    </div>
  );
}
