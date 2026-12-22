import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { WorkspaceResourcePanels } from '@/features/workspace/WorkspaceResourcePanels';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { catalogQuotaMessage } from '@/features/catalog/catalogQuota';
import { MonitoringCompetitorTargets } from './MonitoringCompetitorTargets';

type Rule = components['schemas']['MonitoringRule'];
type Fields = components['schemas']['MonitoringRuleFields'];
type Action = { kind: 'create'; fields: Fields; id: string } |
  { kind: 'update'; fields: Fields; rule: Rule } |
  { kind: 'archive'; rule: Rule };

const kinds: Record<Fields['kind'], string> = { keyword: 'Keyword', hashtag: 'Hashtag', account: 'Social account' };
const platforms: Record<Fields['platform'], string> = { instagram: 'Instagram', tiktok: 'TikTok', x: 'X', youtube: 'YouTube' };
const fieldClass = 'h-10 rounded-md border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus';
const initial: Fields = { brand_id: '', product_id: null, kind: 'keyword', platform: 'instagram', term: '', active: true };

export function MonitoringRules({ workspaceId, userId, canManage }: { workspaceId: string; userId: string; canManage: boolean }) {
  const cache = useQueryClient();
  const ruleKey = ['auth', 'monitoring', userId, workspaceId];
  const catalogKey = ['auth', 'catalog', userId, workspaceId];
  const [form, setForm] = useState<Fields>(initial);
  const [editing, setEditing] = useState<Rule | null>(null);
  const [targetRuleId, setTargetRuleId] = useState<string | null>(null);
  const [archiving, setArchiving] = useState<Rule | null>(null);
  const [visibleKind, setVisibleKind] = useState<Fields['kind'] | 'all'>('all');
  const pending = useRef<{ id: string; payload: string } | null>(null);
  const path = { workspaceId };
  const rules = useQuery({
    queryKey: ruleKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/monitoring-rules', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load monitoring rules.');
      return data;
    },
  });
  const brands = useQuery({
    queryKey: [...catalogKey, 'brands'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET('/api/workspaces/{workspaceId}/brands', { params: { path }, signal });
      if (!data) throw new Error('Could not load brands.');
      return data;
    },
  });
  const products = useQuery({
    queryKey: [...catalogKey, 'products'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET('/api/workspaces/{workspaceId}/products', { params: { path }, signal });
      if (!data) throw new Error('Could not load products.');
      return data;
    },
  });

  const save = useMutation({
    mutationFn: async (action: Action) => {
      let response: Response;
      let error: components['schemas']['CatalogMutationConflict'] | undefined;
      if (action.kind === 'create') {
        ({ response, error } = await apiClient.POST('/api/workspaces/{workspaceId}/monitoring-rules', {
          params: { path }, body: { id: action.id, ...action.fields },
        }));
      } else {
        const rulePath = { ...path, ruleId: action.rule.id };
        ({ response, error } = action.kind === 'archive'
          ? await apiClient.DELETE('/api/workspaces/{workspaceId}/monitoring-rules/{ruleId}', {
              params: { path: rulePath, query: { revision: action.rule.revision } },
            })
          : await apiClient.PATCH('/api/workspaces/{workspaceId}/monitoring-rules/{ruleId}', {
              params: { path: rulePath }, body: { ...action.fields, revision: action.rule.revision },
            }));
      }
      const quota = catalogQuotaMessage(error);
      if (quota) throw new Error(quota);
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (response.status === 409) throw new Error('This rule already exists or changed. Check the list before trying again.');
      if (!response.ok) throw new Error('Could not save the rule. Check the target and term.');
    },
    onSuccess: (_, action) => {
      if (action.kind === 'create' || action.rule.id === editing?.id) {
        pending.current = null;
        setEditing(null);
        setForm(initial);
      }
      setArchiving(null);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: ruleKey }),
  });

  function fields(rule: Rule): Fields {
    return {
      brand_id: rule.brand_id, product_id: rule.product_id, kind: rule.kind,
      platform: rule.platform, term: rule.term, active: rule.active,
    };
  }

  function submit() {
    if (save.isPending || !form.brand_id || !form.term.trim()) return;
    if (editing) {
      save.mutate({ kind: 'update', fields: form, rule: editing });
    } else {
      const payload = JSON.stringify(form);
      if (pending.current?.payload !== payload) pending.current = { id: crypto.randomUUID(), payload };
      save.mutate({ kind: 'create', fields: form, id: pending.current.id });
    }
  }

  const shown = rules.data?.filter((rule) => visibleKind === 'all' || rule.kind === visibleKind);

  return (
    <WorkspaceResourcePanels
      title="Saved rules"
      editor={canManage && !brands.isError && !products.isError && brands.data && products.data && (
        <Card>
          <CardHeader title="Rule setup" />
          <CardBody className="space-y-4">
            {brands.data.length === 0 ? <p>Add a brand in Manage products before creating a rule.</p> : (
              <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); submit(); }}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-2 text-sm">Rule type
                    <select className={fieldClass} value={form.kind}
                      onChange={(event) => setForm({ ...form, kind: event.target.value as Fields['kind'] })}>
                      {Object.entries(kinds).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-2 text-sm">Social platform
                    <select className={fieldClass} value={form.platform}
                      onChange={(event) => setForm({ ...form, platform: event.target.value as Fields['platform'] })}>
                      {Object.entries(platforms).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-2 text-sm">Target brand
                    <select required className={fieldClass} value={form.brand_id}
                      onChange={(event) => setForm({ ...form, brand_id: event.target.value, product_id: null })}>
                      <option value="">Choose a brand</option>
                      {brands.data.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-2 text-sm">Target product
                    <select className={fieldClass} value={form.product_id ?? ''} disabled={!form.brand_id}
                      onChange={(event) => setForm({ ...form, product_id: event.target.value || null })}>
                      <option value="">Entire brand</option>
                      {products.data.filter((product) => product.brand_id === form.brand_id).map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                    </select>
                  </label>
                </div>
                <label className="flex flex-col gap-2 text-sm">{form.kind === 'account' ? 'Account handle' : 'Monitoring term'}
                  <input required className={fieldClass} maxLength={100} value={form.term} onChange={(event) => setForm({ ...form, term: event.target.value })} />
                </label>
                <div className="flex gap-2">
                  <Button type="submit" variant="primary" disabled={save.isPending || !form.brand_id || !form.term.trim()}>
                    {editing ? 'Save monitoring rule' : 'Add monitoring rule'}
                  </Button>
                  {editing && <Button disabled={save.isPending} onClick={() => { save.reset(); setEditing(null); setForm(initial); }}>Cancel edit</Button>}
                </div>
              </form>
            )}
          </CardBody>
        </Card>
      )}
    >
      <p className="text-sm text-text-secondary">Saved configuration · Awaiting analysis</p>
      {(brands.isError || products.isError || rules.isError) && (
        <div className="space-y-2">
          <p role="alert">Could not load monitoring configuration.</p>
          <Button onClick={() => { void brands.refetch(); void products.refetch(); void rules.refetch(); }}>Retry</Button>
        </div>
      )}
      {save.isError && <p role="alert">{save.error.message}</p>}
      {rules.isPending && <p role="status">Loading rules…</p>}
      {!rules.isError && rules.data && (
        <>
          <label className="flex flex-col gap-2 text-sm">Show rule type
            <select className={fieldClass} value={visibleKind}
              onChange={(event) => setVisibleKind(event.target.value as Fields['kind'] | 'all')}>
              <option value="all">All rules</option>
              {Object.entries(kinds).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            </select>
          </label>
          {shown?.length === 0 && <p>No rules in this view.</p>}
          <ul aria-label="Monitoring rules" className="divide-y divide-separator">
            {shown?.map((rule) => {
              const brand = brands.data?.find((item) => item.id === rule.brand_id);
              const product = products.data?.find((item) => item.id === rule.product_id);
              return (
                <li key={rule.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{rule.term}</p>
                    <p className="text-sm text-text-secondary">{kinds[rule.kind]} · {platforms[rule.platform]} · {rule.active ? 'Active' : 'Paused'}</p>
                    {brand && <p className="text-sm text-text-secondary">{brand.name}{product ? ` · ${product.name}` : ''}</p>}
                    {rule.competitor_targets.length > 0 && (
                      <p className="text-sm text-text-secondary">{rule.competitor_targets.map((target) =>
                        `${target.competitor_name}${target.product_name ? ` · ${target.product_name}` : ''}${!target.available ? ' (archived)' : ''}`,
                      ).join(', ')}</p>
                    )}
                  </div>
                  {canManage && (archiving?.id === rule.id ? (
                    <div className="flex gap-2">
                      <Button disabled={save.isPending} onClick={() => setArchiving(null)}>Keep rule</Button>
                      <Button variant="danger" disabled={save.isPending} onClick={() => save.mutate({ kind: 'archive', rule: archiving })}>Confirm rule archive</Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button aria-label={`Competitor targets for ${rule.term}`} disabled={save.isPending}
                        onClick={() => setTargetRuleId(targetRuleId === rule.id ? null : rule.id)}>Competitor targets</Button>
                      <Button aria-label={`Edit rule ${rule.term}`} disabled={save.isPending} onClick={() => { save.reset(); setEditing(rule); setForm(fields(rule)); }}>Edit</Button>
                      <Button aria-label={`${rule.active ? 'Pause' : 'Resume'} rule ${rule.term}`} disabled={save.isPending}
                        onClick={() => save.mutate({ kind: 'update', rule, fields: { ...fields(rule), active: !rule.active } })}>{rule.active ? 'Pause' : 'Resume'}</Button>
                      <Button aria-label={`Archive rule ${rule.term}`} disabled={save.isPending} onClick={() => { save.reset(); setArchiving(rule); }}>Archive</Button>
                    </div>
                  ))}
                  {canManage && targetRuleId === rule.id && (
                    <MonitoringCompetitorTargets key={rule.id} workspaceId={workspaceId} userId={userId} rule={rule} onClose={() => setTargetRuleId(null)} />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </WorkspaceResourcePanels>
  );
}
