import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { WorkspaceResourcePanels } from '@/features/workspace/WorkspaceResourcePanels';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { catalogQuotaMessage } from './catalogQuota';
import { CatalogListings } from './CatalogListings';
import { VariantPackagingComparison, VariantPackagingEditor } from './VariantPackaging';

type Product = components['schemas']['CatalogProduct'];
type Draft = { brand_id: string; name: string; category: string; aliases: string };
const inputClass = 'h-10 rounded-md border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus';
const blankDraft: Draft = { brand_id: '', name: '', category: '', aliases: '' };

function useNamedEntry() {
  const pending = useRef<{ id: string; name: string } | null>(null);
  return {
    request(name: string) {
      if (pending.current?.name !== name) pending.current = { id: crypto.randomUUID(), name };
      return pending.current;
    },
    reset() { pending.current = null; },
  };
}

export function CatalogProducts({ workspaceId, userId, canManage }: { workspaceId: string; userId: string; canManage: boolean }) {
  const cache = useQueryClient();
  const scope = ['auth', 'catalog', userId, workspaceId];
  const [brandName, setBrandName] = useState('');
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [editing, setEditing] = useState<Product | null>(null);
  const [selected, setSelected] = useState<Product | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);
  const brandEntry = useNamedEntry();
  const productID = useRef<{ id: string; savedDraft: string } | null>(null);
  const path = { workspaceId };

  const brands = useQuery({
    queryKey: [...scope, 'brands'],
    queryFn: async ({ signal }) => {
      const { response, data } = await apiClient.GET('/api/workspaces/{workspaceId}/brands', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load brands.');
      return data;
    },
  });
  const products = useQuery({
    queryKey: [...scope, 'products'],
    queryFn: async ({ signal }) => {
      const { response, data } = await apiClient.GET('/api/workspaces/{workspaceId}/products', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load products.');
      return data;
    },
  });
  const addBrand = useMutation({
    mutationFn: async (name: string) => {
      const { response, data, error } = await apiClient.POST('/api/workspaces/{workspaceId}/brands', {
        params: { path }, body: brandEntry.request(name),
      });
      const quota = catalogQuotaMessage(error);
      if (quota) throw new Error(quota);
      if (response.status === 409) throw new Error('That brand name is already in use.');
      if (!data) throw new Error('Could not add the brand.');
      return data;
    },
    onSuccess: async (brand) => {
      brandEntry.reset();
      setBrandName('');
      setDraft((previous) => editing ? previous : { ...previous, brand_id: brand.id });
      await cache.invalidateQueries({ queryKey: [...scope, 'brands'] });
    },
  });
  const saveProduct = useMutation({
    mutationFn: async () => {
      const changes = { name: draft.name.trim(), category: draft.category.trim(), aliases: draft.aliases.split(',').map((item) => item.trim()).filter(Boolean) };
      if (editing) {
        const { response, data } = await apiClient.PATCH('/api/workspaces/{workspaceId}/products/{productId}', {
          params: { path: { ...path, productId: editing.id } }, body: { ...changes, revision: editing.revision },
        });
        if (response.status === 409) throw new Error('The name is already in use or the product changed. Reopen it before trying again.');
        if (!data) throw new Error('Could not update the product.');
        return data;
      }
      const body = { ...changes, brand_id: draft.brand_id };
      const savedDraft = JSON.stringify(body);
      if (productID.current?.savedDraft !== savedDraft) productID.current = { id: crypto.randomUUID(), savedDraft };
      const { response, data, error } = await apiClient.POST('/api/workspaces/{workspaceId}/products', {
        params: { path }, body: { ...body, id: productID.current.id },
      });
      const quota = catalogQuotaMessage(error);
      if (quota) throw new Error(quota);
      if (response.status === 409) throw new Error('That product name is already in use for this brand.');
      if (!data) throw new Error('Could not add the product.');
      return data;
    },
    onSuccess: (product) => {
      productID.current = null;
      setEditing(null);
      setDraft({ ...blankDraft, brand_id: product.brand_id });
      setSelected(product);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: [...scope, 'products'] }),
  });
  const archive = useMutation({
    mutationFn: async (product: Product) => {
      const { response } = await apiClient.DELETE('/api/workspaces/{workspaceId}/products/{productId}', {
        params: { path: { ...path, productId: product.id }, query: { revision: product.revision } },
      });
      if (!response.ok) throw new Error('Could not archive the product. Refresh the catalog and try again.');
    },
    onSuccess: (_, product) => {
      if (selected?.id === product.id) setSelected(null);
      if (editing?.id === product.id) {
        setEditing(null);
        setDraft(blankDraft);
      }
      setArchiveTarget(null);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: [...scope, 'products'] }),
  });

  return (
    <WorkspaceResourcePanels
      title="Product catalog"
      editor={canManage && !brands.isError && (
        <Card>
          <CardHeader title="Catalog setup" />
          <CardBody className="space-y-4">
            <form className="space-y-2" onSubmit={(event) => {
                event.preventDefault();
                if (!addBrand.isPending && brandName.trim()) addBrand.mutate(brandName.trim());
              }}>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Brand name
                  <input className={inputClass} required maxLength={100} value={brandName} onChange={(event) => setBrandName(event.target.value)} />
                </label>
                <Button type="submit" disabled={addBrand.isPending || !brandName.trim()}>Add brand</Button>
                {addBrand.isError && <p role="alert">{addBrand.error.message}</p>}
              </form>

            {!!brands.data?.length && (
              <form className="space-y-3 border-t border-separator pt-4" onSubmit={(event) => {
                event.preventDefault();
                if (!saveProduct.isPending) saveProduct.mutate();
              }}>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Brand
                  <select className={inputClass} required disabled={!!editing} value={draft.brand_id}
                    onChange={(event) => setDraft({ ...draft, brand_id: event.target.value })}>
                    <option value="">Choose a brand</option>
                    {brands.data.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Product name
                  <input className={inputClass} required maxLength={100} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Category
                  <input className={inputClass} required maxLength={100} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Aliases, separated by commas
                  <input className={inputClass} value={draft.aliases} onChange={(event) => setDraft({ ...draft, aliases: event.target.value })} />
                </label>
                <div className="flex gap-2">
                  <Button type="submit" variant="primary" disabled={saveProduct.isPending || !draft.brand_id || !draft.name.trim() || !draft.category.trim()}>
                    {editing ? 'Save product' : 'Add product'}
                  </Button>
                  {editing && <Button disabled={saveProduct.isPending} onClick={() => { setEditing(null); setDraft(blankDraft); saveProduct.reset(); }}>Cancel edit</Button>}
                </div>
                {saveProduct.isError && <p role="alert">{saveProduct.error.message}</p>}
              </form>
            )}
          </CardBody>
        </Card>
      )}
    >
      {(brands.isError || products.isError) && <div className="space-y-2">
        <p role="alert">Could not load the product catalog.</p>
        <Button onClick={() => { void brands.refetch(); void products.refetch(); }}>Retry</Button>
      </div>}
      {(brands.isPending || products.isPending) && <p role="status">Loading product catalog…</p>}
      {archive.isError && <p role="alert">{archive.error.message}</p>}
      {!products.isError && products.data?.length === 0 && <p>No products yet.</p>}
      {!products.isError && products.data && (
        <ul aria-label="Catalog products" className="divide-y divide-separator">
          {products.data.map((product) => (
            <li key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{product.name}</p>
                <p className="text-sm text-text-secondary">{brands.data?.find((brand) => brand.id === product.brand_id)?.name} · {product.category}</p>
                {product.aliases.length > 0 && <p className="text-sm text-text-secondary">{product.aliases.join(', ')}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button aria-label={`Variants for ${product.name}`} onClick={() => setSelected(product)}>Variants</Button>
                {canManage && (archiveTarget?.id === product.id ? <>
                  <Button disabled={archive.isPending} onClick={() => setArchiveTarget(null)}>Keep product</Button>
                  <Button variant="danger" disabled={archive.isPending} onClick={() => archive.mutate(archiveTarget)}>Confirm archive</Button>
                </> : <>
                  <Button aria-label={`Edit ${product.name}`} disabled={saveProduct.isPending} onClick={() => {
                    saveProduct.reset();
                    setEditing(product);
                    setDraft({ brand_id: product.brand_id, name: product.name, category: product.category, aliases: product.aliases.join(', ') });
                  }}>Edit</Button>
                  <Button aria-label={`Archive ${product.name}`} onClick={() => { archive.reset(); setArchiveTarget(product); }}>Archive</Button>
                </>)}
              </div>
            </li>
          ))}
        </ul>
      )}
      {selected && !products.isError && products.data?.some(({ id }) => id === selected.id) && (
        <CatalogVariants key={selected.id} workspaceId={workspaceId} userId={userId} product={selected} canManage={canManage} />
      )}
    </WorkspaceResourcePanels>
  );
}

function CatalogVariants({ workspaceId, userId, product, canManage }: { workspaceId: string; userId: string; product: Product; canManage: boolean }) {
  const cache = useQueryClient();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<components['schemas']['CatalogVariant'] | null>(null);
  const entry = useNamedEntry();
  const scope = ['auth', 'catalog', userId, workspaceId, 'variants', product.id];
  const route = '/api/workspaces/{workspaceId}/products/{productId}/variants';
  const params = { path: { workspaceId, productId: product.id } };
  const variants = useQuery({
    queryKey: scope,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET(route, { params, signal });
      if (!data) throw new Error('Could not load variants.');
      return data;
    },
  });
  const add = useMutation({
    mutationFn: async (variantName: string) => {
      const { data, response } = await apiClient.POST(route, { params, body: entry.request(variantName) });
      if (response.status === 409) throw new Error('That variant name is already in use for this product.');
      if (!data) throw new Error('Could not add the variant.');
    },
    onSuccess: () => {
      entry.reset();
      setName('');
      return cache.invalidateQueries({ queryKey: scope });
    },
  });
  return (
    <section className="space-y-3 border-t border-separator pt-4">
      <h3 className="text-lg font-semibold">Variants for {product.name}</h3>
      {variants.isPending && <p role="status">Loading variants…</p>}
      {variants.isError && <div className="space-y-2">
        <p role="alert">{variants.error.message}</p>
        <Button onClick={() => void variants.refetch()}>Retry</Button>
      </div>}
      {!variants.isError && variants.data?.length === 0 && <p>No variants yet.</p>}
      {!variants.isError && variants.data && <ul aria-label="Product variants" className="divide-y divide-separator">
        {variants.data.map((variant) => (
          <li key={variant.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <p>{variant.name}</p>
              <p className="text-sm text-text-secondary">
                {variant.packaging
                  ? `${variant.packaging.units_per_pack} × ${variant.packaging.amount_per_unit} ${variant.packaging.unit}${variant.packaging.tester ? ' · Tester' : ''}`
                  : 'Packaging unknown'}
              </p>
            </div>
            {canManage && (
              <Button aria-label={`Edit packaging for ${variant.name}`} onClick={() => setEditing(variant)}>Edit packaging</Button>
            )}
          </li>
        ))}
      </ul>}
      {canManage && <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        if (!add.isPending && name.trim()) add.mutate(name.trim());
      }}>
        <label className="flex flex-col gap-2 text-sm font-medium">
          Variant name
          <input required maxLength={100} className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <Button type="submit" disabled={add.isPending || !name.trim()}>Add variant</Button>
      </form>}
      {add.isError && <p role="alert">{add.error.message}</p>}
      {editing && <VariantPackagingEditor key={`${editing.id}:${editing.revision}`} variant={editing} workspaceId={workspaceId} productId={product.id} userId={userId} onClose={() => setEditing(null)} />}
      {!variants.isError && variants.data && variants.data.length > 1 && (
        <VariantPackagingComparison variants={variants.data} workspaceId={workspaceId} productId={product.id} userId={userId} />
      )}
      {!variants.isError && variants.data && (
        <CatalogListings workspaceId={workspaceId} productId={product.id} userId={userId} variants={variants.data} canManage={canManage} />
      )}
    </section>
  );
}
