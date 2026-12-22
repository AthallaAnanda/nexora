import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { WorkspaceResourcePanels } from '@/features/workspace/WorkspaceResourcePanels';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { catalogQuotaMessage } from '@/features/catalog/catalogQuota';

type Profile = components['schemas']['CatalogCompetitor'];
type Peer = components['schemas']['CatalogCompetitorProduct'];
type OwnProduct = components['schemas']['CatalogProduct'];

const inputClass = 'h-10 rounded-md border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus';

export function CatalogCompetitors({ workspaceId, userId, canManage }: { workspaceId: string; userId: string; canManage: boolean }) {
  const cache = useQueryClient();
  const scope = ['auth', 'catalog', userId, workspaceId];
  const comparisonScope = [...scope, 'comparison'];
  const path = { workspaceId };
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Profile['kind']>('brand');
  const [competitorId, setCompetitorId] = useState('');
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState('');
  const [ownId, setOwnId] = useState('');
  const [confirm, setConfirm] = useState<Peer | null>(null);
  const profileRequest = useRef<{ id: string; key: string } | null>(null);
  const productRequest = useRef<{ id: string; key: string } | null>(null);

  const competitors = useQuery({
    queryKey: [...scope, 'competitors'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/competitors', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load competitors.');
      return data;
    },
  });
  const ownProducts = useQuery({
    queryKey: [...scope, 'products'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET('/api/workspaces/{workspaceId}/products', { params: { path }, signal });
      if (!data) throw new Error('Could not load your products.');
      return data;
    },
  });
  const addProfile = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim(), kind };
      const key = JSON.stringify(body);
      if (profileRequest.current?.key !== key) profileRequest.current = { id: crypto.randomUUID(), key };
      const { data, response, error } = await apiClient.POST('/api/workspaces/{workspaceId}/competitors', {
        params: { path }, body: { ...body, id: profileRequest.current.id },
      });
      const quota = catalogQuotaMessage(error);
      if (quota) throw new Error(quota);
      if (response.status === 409) throw new Error('That competitor name already exists.');
      if (!data) throw new Error('Could not add the competitor.');
      return data;
    },
    onSuccess: async (item) => {
      profileRequest.current = null;
      setName('');
      setCompetitorId(item.id);
      await cache.invalidateQueries({ queryKey: [...scope, 'competitors'] });
    },
  });
  const addProduct = useMutation({
    mutationFn: async () => {
      const body = { name: productName.trim(), category: category.trim() };
      const key = JSON.stringify({ ...body, competitorId });
      if (productRequest.current?.key !== key) productRequest.current = { id: crypto.randomUUID(), key };
      const { data, response, error } = await apiClient.POST('/api/workspaces/{workspaceId}/competitors/{competitorId}/products', {
        params: { path: { ...path, competitorId } }, body: { ...body, id: productRequest.current.id },
      });
      const quota = catalogQuotaMessage(error);
      if (quota) throw new Error(quota);
      if (response.status === 409) throw new Error('That product name already exists for this competitor.');
      if (!data) throw new Error('Could not add the competitor product.');
    },
    onSuccess: async () => {
      productRequest.current = null;
      setProductName('');
      setCategory('');
      await cache.invalidateQueries({ queryKey: [...scope, 'competitors'] });
    },
  });
  const archive = useMutation({
    mutationFn: async (peer: Peer) => {
      const { response } = await apiClient.DELETE('/api/workspaces/{workspaceId}/competitors/{competitorId}/products/{competitorProductId}', {
        params: { path: { ...path, competitorId: peer.competitor_id, competitorProductId: peer.id }, query: { revision: peer.revision } },
      });
      if (!response.ok) throw new Error('Could not archive the competitor product.');
    },
    onSuccess: async () => {
      setConfirm(null);
      await Promise.all([
        cache.invalidateQueries({ queryKey: [...scope, 'competitors'] }),
        cache.invalidateQueries({ queryKey: comparisonScope }),
      ]);
    },
  });
  const own = ownProducts.data?.find((item) => item.id === ownId);
  const profiles = competitors.data ?? [];

  return (
    <WorkspaceResourcePanels
      title="Competitor catalog"
      editor={canManage && !competitors.isError && (
        <Card>
          <CardHeader title="Competitor setup" />
          <CardBody className="space-y-4">
            <form className="space-y-3" onSubmit={(event) => {
              event.preventDefault();
              if (!addProfile.isPending && name.trim()) addProfile.mutate();
            }}>
              <label className="flex flex-col gap-2 text-sm">Competitor name
                <input required maxLength={100} className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="flex flex-col gap-2 text-sm">Competitor type
                <select className={inputClass} value={kind} onChange={(event) => setKind(event.target.value === 'store' ? 'store' : 'brand')}>
                  <option value="brand">Brand</option>
                  <option value="store">Store</option>
                </select>
              </label>
              <Button type="submit" disabled={addProfile.isPending || !name.trim()}>Add competitor</Button>
              {addProfile.isError && <p role="alert">{addProfile.error.message}</p>}
            </form>
            {profiles.length > 0 && (
              <form className="space-y-3 border-t border-separator pt-4" onSubmit={(event) => {
                event.preventDefault();
                if (!addProduct.isPending) addProduct.mutate();
              }}>
                <label className="flex flex-col gap-2 text-sm">Competitor profile
                  <select required className={inputClass} value={competitorId} onChange={(event) => setCompetitorId(event.target.value)}>
                    <option value="">Choose a competitor</option>
                    {profiles.map((item) => <option value={item.id} key={item.id}>{item.name} · {item.kind}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-2 text-sm">Competitor product name
                  <input required maxLength={100} className={inputClass} value={productName} onChange={(event) => setProductName(event.target.value)} />
                </label>
                <label className="flex flex-col gap-2 text-sm">Competitor category
                  <input required maxLength={100} className={inputClass} value={category} onChange={(event) => setCategory(event.target.value)} />
                </label>
                <Button type="submit" disabled={addProduct.isPending || !competitorId || !productName.trim() || !category.trim()}>Add competitor product</Button>
                {addProduct.isError && <p role="alert">{addProduct.error.message}</p>}
              </form>
            )}
          </CardBody>
        </Card>
      )}
    >
      {(competitors.isError || ownProducts.isError) && <div className="space-y-2">
        <p role="alert">Could not load the comparison catalog.</p>
        <Button onClick={() => { void competitors.refetch(); void ownProducts.refetch(); }}>Retry</Button>
      </div>}
      {competitors.isPending && <p role="status">Loading competitors…</p>}
      {!competitors.isError && competitors.data?.length === 0 && <p>No competitors yet.</p>}
      {!competitors.isError && competitors.data && (
        <ul aria-label="Competitor catalog" className="divide-y divide-separator">
          {profiles.map((profile) => (
            <li className="space-y-2 py-3" key={profile.id}>
              <h3 className="font-semibold">{profile.name} <span className="text-sm font-normal text-text-secondary">· {profile.kind}</span></h3>
              <ul className="space-y-2">
                {profile.products.map((peer) => (
                  <li key={peer.id} className="flex flex-wrap items-center justify-between gap-2">
                    <p>{peer.name} <span className="text-sm text-text-secondary">· {peer.category}</span></p>
                    {canManage && (confirm?.id === peer.id ? (
                      <div className="flex gap-2">
                        <Button disabled={archive.isPending} onClick={() => setConfirm(null)}>Keep comparator</Button>
                        <Button variant="danger" disabled={archive.isPending} onClick={() => archive.mutate(confirm)}>Confirm comparator archive</Button>
                      </div>
                    ) : (
                      <Button aria-label={`Archive comparator ${peer.name}`} disabled={archive.isPending} onClick={() => {
                        archive.reset();
                        setConfirm(peer);
                      }}>Archive</Button>
                    ))}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {archive.isError && <p role="alert">{archive.error.message}</p>}
      {!ownProducts.isError && !competitors.isError && ownProducts.data && (
        <section className="space-y-3 border-t border-separator pt-4">
          <h3 className="text-lg font-semibold">Product comparison</h3>
          <label className="flex flex-col gap-2 text-sm">Your product
            <select className={inputClass} value={ownId} onChange={(event) => setOwnId(event.target.value)}>
              <option value="">Choose a product</option>
              {ownProducts.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {own && <ComparisonSelection key={own.id} own={own} profiles={profiles} scope={comparisonScope}
            workspaceId={workspaceId} canManage={canManage} />}
        </section>
      )}
    </WorkspaceResourcePanels>
  );
}

function ComparisonSelection({ own, profiles, scope, workspaceId, canManage }: {
  own: OwnProduct; profiles: Profile[]; scope: string[]; workspaceId: string; canManage: boolean;
}) {
  const cache = useQueryClient();
  const [temporary, setTemporary] = useState('');
  const path = { workspaceId, productId: own.id };
  const route = '/api/workspaces/{workspaceId}/products/{productId}/comparison';
  const available = profiles.flatMap((profile) => profile.products);
  const temporaryId = available.some((item) => item.id === temporary) ? temporary : '';
  const comparison = useQuery({
    queryKey: [...scope, own.id, temporaryId],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET(route, {
        signal, params: { path, query: { competitor_product_id: temporaryId || undefined } },
      });
      if (!data) throw new Error('Could not load the comparator.');
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async ({ id, revision }: { id: string; revision: number }) => {
      const { response } = await apiClient.PUT(route, { params: { path }, body: { competitor_product_id: id, revision } });
      if (response.status === 409) throw new Error('The default changed. Review the current selection and try again.');
      if (!response.ok) throw new Error('Could not save the default comparator.');
    },
    onSuccess: () => setTemporary(''),
    onSettled: () => cache.invalidateQueries({ queryKey: [...scope, own.id] }),
  });
  const selected = comparison.data?.selected;
  const categoryDiffers = selected && own.category.toLowerCase() !== selected.category.toLowerCase();
  return (
    <div className="space-y-3">
      <label className="flex flex-col gap-2 text-sm">Comparator
        <select className={inputClass} value={temporaryId} onChange={(event) => setTemporary(event.target.value)}>
          <option value="">Use saved default</option>
          {profiles.filter((profile) => profile.products.length > 0).map((profile) => (
            <optgroup key={profile.id} label={profile.name}>
              {profile.products.map((product) => <option value={product.id} key={product.id}>{product.name} · {product.category}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {comparison.isPending && <p role="status">Loading comparator…</p>}
      {comparison.isError && <p role="alert">{comparison.error.message}</p>}
      {comparison.data?.default_status === 'archived' && <p role="status">The saved comparator is archived. Choose a replacement.</p>}
      {selected && <p>{temporaryId ? 'Temporary comparator' : 'Default comparator'} · {selected.name}</p>}
      {categoryDiffers && <p role="status">The product categories differ.</p>}
      <Link className="nexora-link text-sm" to={`/products/${own.id}/benchmark?${new URLSearchParams({
        workspace: workspaceId, ...(temporaryId ? { competitor_product: temporaryId } : {}),
      })}`}>Buka benchmark</Link>
      {canManage && temporaryId && selected?.id === temporaryId && comparison.data && (
        <Button variant="primary" disabled={save.isPending || temporaryId === comparison.data.default_competitor_product_id}
          onClick={() => save.mutate({ id: temporaryId, revision: comparison.data.revision })}>Save as default</Button>
      )}
      {save.isError && <p role="alert">{save.error.message}</p>}
    </div>
  );
}
