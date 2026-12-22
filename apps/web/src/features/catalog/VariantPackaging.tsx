import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';

type Variant = components['schemas']['CatalogVariant'];
type Packaging = components['schemas']['VariantPackaging'];

const field = 'h-10 rounded-md border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus';
const unitLabels: Record<Packaging['unit'], string> = { ml: 'Millilitres (ml)', g: 'Grams (g)', unit: 'Units' };
const differences = {
  amount_per_unit: 'Amount per unit',
  unit: 'Measurement unit',
  units_per_pack: 'Units per pack',
  concentration: 'Concentration',
  tester: 'Tester status',
};

export function VariantPackagingEditor({ variant, workspaceId, productId, userId, onClose }: {
  variant: Variant;
  workspaceId: string;
  productId: string;
  userId: string;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [name, setName] = useState(variant.name);
  const [known, setKnown] = useState(!!variant.packaging);
  const [draft, setDraft] = useState<Packaging>(variant.packaging ?? {
    amount_per_unit: '', unit: 'ml', units_per_pack: 1, concentration: '', tester: false,
  });
  const save = useMutation({
    mutationFn: async () => {
      const { data, response } = await apiClient.PATCH('/api/workspaces/{workspaceId}/products/{productId}/variants/{variantId}', {
        params: { path: { workspaceId, productId, variantId: variant.id } },
        body: { name: name.trim(), revision: variant.revision, packaging: known ? draft : null },
      });
      if (response.status === 409) throw new Error('The variant name is already in use or the variant changed. Reopen it and try again.');
      if (!data) throw new Error('Could not save packaging. Check the amount, unit count, and concentration.');
    },
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['auth', 'catalog', userId, workspaceId, 'variants', productId] });
      onClose();
    },
  });

  return (
    <form className="space-y-3 border-t border-separator pt-4" onSubmit={(event) => {
      event.preventDefault();
      if (!save.isPending) save.mutate();
    }}>
      <h4 className="font-semibold">Edit variant packaging</h4>
      <label className="flex flex-col gap-2 text-sm">
        Variant name
        <input required maxLength={100} className={field} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={known} onChange={(event) => setKnown(event.target.checked)} />
        Packaging details are known
      </label>
      {known && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-2 text-sm">
            Amount per unit
            <input required inputMode="decimal" className={field} value={draft.amount_per_unit}
              onChange={(event) => setDraft({ ...draft, amount_per_unit: event.target.value })} />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            Measurement unit
            <select className={field} value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value as Packaging['unit'] })}>
              {Object.entries(unitLabels).map(([unit, label]) => <option key={unit} value={unit}>{label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm">
            Units per pack
            <input required type="number" min={1} max={10000} className={field} value={draft.units_per_pack || ''}
              onChange={(event) => setDraft({ ...draft, units_per_pack: Number(event.target.value) })} />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            Concentration
            <input required maxLength={100} placeholder="Enter Not applicable if none" className={field} value={draft.concentration}
              onChange={(event) => setDraft({ ...draft, concentration: event.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={draft.tester} onChange={(event) => setDraft({ ...draft, tester: event.target.checked })} />
            Tester
          </label>
        </div>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={save.isPending || !name.trim()}>Save packaging</Button>
        <Button disabled={save.isPending} onClick={onClose}>Cancel packaging edit</Button>
      </div>
      {save.isError && <p role="alert">{save.error.message}</p>}
    </form>
  );
}

export function VariantPackagingComparison({ variants, workspaceId, productId, userId }: {
  variants: Variant[];
  workspaceId: string;
  productId: string;
  userId: string;
}) {
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const comparison = useQuery({
    queryKey: ['auth', 'catalog', userId, workspaceId, 'variants', productId, 'compare', left, right],
    enabled: Boolean(left && right && left !== right),
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET('/api/workspaces/{workspaceId}/products/{productId}/variants/compare', {
        signal, params: { path: { workspaceId, productId }, query: { left, right } },
      });
      if (!data) throw new Error('Could not compare the selected variants.');
      return data;
    },
  });
  return (
    <section className="space-y-3 border-t border-separator pt-4">
      <h4 className="font-semibold">Compare packaging</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm">
          First variant
          <select className={field} value={left} onChange={(event) => setLeft(event.target.value)}>
            <option value="">Choose variant</option>
            {variants.map((variant) => <option key={variant.id} value={variant.id} disabled={variant.id === right}>{variant.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-sm">
          Second variant
          <select className={field} value={right} onChange={(event) => setRight(event.target.value)}>
            <option value="">Choose variant</option>
            {variants.map((variant) => <option key={variant.id} value={variant.id} disabled={variant.id === left}>{variant.name}</option>)}
          </select>
        </label>
      </div>
      {comparison.isFetching && <p role="status">Comparing packaging…</p>}
      {comparison.isError && <p role="alert">{comparison.error.message}</p>}
      {comparison.data && !comparison.isFetching && !comparison.isError && (
        <p role="status">
          {comparison.data.status === 'equivalent' ? 'Equivalent packaging' :
            comparison.data.status === 'insufficient_data' ? 'Insufficient packaging data' :
            `Different packaging · ${comparison.data.differences.map((field) => differences[field]).join(', ')}`}
        </p>
      )}
    </section>
  );
}
