import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';

type Rule = components['schemas']['MonitoringRuleWithTargets'];
type Target = components['schemas']['MonitoringCompetitorTarget'];
const fieldClass = 'h-10 rounded-md border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus';

function targetKey(target: Target) {
  return `${target.competitor_id}/${target.competitor_product_id ?? ''}`;
}

export function MonitoringCompetitorTargets({ workspaceId, userId, rule, onClose }: {
  workspaceId: string;
  userId: string;
  rule: Rule;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [initialRevision] = useState(rule.revision);
  const [targets, setTargets] = useState(rule.competitor_targets);
  const [competitorId, setCompetitorId] = useState('');
  const [productId, setProductId] = useState('');
  const competitors = useQuery({
    queryKey: ['auth', 'catalog', userId, workspaceId, 'competitors'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET('/api/workspaces/{workspaceId}/competitors', { signal, params: { path: { workspaceId } } });
      if (!data) throw new Error('Could not load competitors.');
      return data;
    },
  });
  const selected = competitors.data?.find((item) => item.id === competitorId);
  const product = selected?.products.find((item) => item.id === productId);
  const candidate = selected ? {
    competitor_id: selected.id, competitor_product_id: product?.id ?? null,
    competitor_name: selected.name, product_name: product?.name ?? '', available: true,
  } : null;
  const allAvailable = targets.every((target) => target.available);
  const alreadyAdded = candidate && targets.some((target) => targetKey(target) === targetKey(candidate));

  const save = useMutation({
    mutationFn: async () => {
      const { response } = await apiClient.PUT('/api/workspaces/{workspaceId}/monitoring-rules/{ruleId}/competitor-targets', {
        params: { path: { workspaceId, ruleId: rule.id } },
        body: {
          revision: initialRevision,
          targets: targets.map(({ competitor_id, competitor_product_id }) => ({ competitor_id, competitor_product_id })),
        },
      });
      if (response.status === 409) throw new Error('The rule changed. Close this editor and reopen it to see the latest targets.');
      if (!response.ok) throw new Error('Could not save competitor targets. Check that the selected products are active.');
    },
    onSuccess: onClose,
    onSettled: () => cache.invalidateQueries({ queryKey: ['auth', 'monitoring', userId, workspaceId] }),
  });

  return (
    <form className="w-full space-y-3 border-t border-separator pt-3" onSubmit={(event) => {
      event.preventDefault();
      if (allAvailable && !save.isPending) save.mutate();
    }}>
      <h4 className="text-sm font-semibold">Competitor targets for {rule.term}</h4>
      {competitors.isError && <p role="alert">{competitors.error.message}</p>}
      {competitors.data?.length === 0 && <p>Add a profile in Manage competitors before adding targets.</p>}
      {targets.length > 0 && (
        <ul aria-label="Selected competitor targets" className="space-y-2">
          {targets.map((target) => (
            <li key={targetKey(target)} className="flex flex-wrap items-center justify-between gap-2">
              <span>{target.competitor_name}{target.product_name ? ` · ${target.product_name}` : ' · Entire profile'}{!target.available && ' · Archived'}</span>
              <Button disabled={save.isPending} onClick={() => setTargets(targets.filter((item) => targetKey(item) !== targetKey(target)))}>
                Remove target
              </Button>
            </li>
          ))}
        </ul>
      )}
      {!allAvailable && <p role="status">Remove archived targets before saving.</p>}
      {!!competitors.data?.length && <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm">Competitor target
          <select className={fieldClass} value={competitorId}
            onChange={(event) => { setCompetitorId(event.target.value); setProductId(''); }}>
            <option value="">Choose a competitor</option>
            {competitors.data.map((item) => <option value={item.id} key={item.id}>{item.name} · {item.kind}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-sm">Competitor product target
          <select className={fieldClass} value={productId} disabled={!selected} onChange={(event) => setProductId(event.target.value)}>
            <option value="">Entire profile</option>
            {selected?.products.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
      </div>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!candidate || !!alreadyAdded || targets.length >= 25 || save.isPending}
          onClick={() => { if (candidate) setTargets([...targets, candidate]); }}>Add target</Button>
        <Button type="submit" variant="primary" disabled={!allAvailable || save.isPending}>Save competitor targets</Button>
        <Button disabled={save.isPending} onClick={onClose}>Cancel target edit</Button>
      </div>
      {save.isError && <p role="alert">{save.error.message}</p>}
    </form>
  );
}
