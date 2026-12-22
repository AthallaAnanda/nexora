import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';

const input = 'min-h-11 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
type Scope = components['schemas']['AnalysisRunSummary']['scope'];
const scopes: readonly Scope[] = ['combined', 'business', 'market'];
const scopeLabel = { combined: 'Both', business: 'My Business Data', market: 'Market Data' };

export function AnalysisRunSelection({ workspaceId, userId, children, allowedScopes = scopes, showProductFilter = true, clearOnRunChange, runControls }: {
  workspaceId: string;
  userId: string;
  children: (runId: string, product?: string) => ReactNode;
  allowedScopes?: readonly Scope[];
  showProductFilter?: boolean;
  clearOnRunChange?: readonly string[];
  runControls?: (scope: Scope, directory: components['schemas']['AnalysisDirectory'] | undefined) => ReactNode;
}) {
  const [params, setParams] = useSearchParams();
  const cache = useQueryClient();
  const scope = allowedScopes.find((value) => value === params.get('mode')) ?? allowedScopes[0];
  const selected = params.get('run') ?? '';
  const product = showProductFilter ? params.get('product') || undefined : undefined;
  const directory = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, 'directory'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs', {
        params: { path: { workspaceId } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Daftar run belum dapat dimuat.');
      return data;
    },
    refetchInterval: (query) => query.state.data?.runs.some(({ status }) => status === 'queued' || status === 'running') ? 1000 : 15_000,
  });
  const runId = selected || directory.data?.active[scope];
  const options = directory.data?.runs.filter((item) => item.status === 'completed' && item.scope === scope) ?? [];

  function change(name: string, value: string) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(name, value);
      else next.delete(name);
      if (name === 'mode') next.delete('run');
      if (name === 'mode' || name === 'run') clearOnRunChange?.forEach((key) => next.delete(key));
      return next;
    });
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-xs">Cakupan run
        <select className={input} value={scope} onChange={(event) => change('mode', event.target.value)}>
          {allowedScopes.map((value) => <option key={value} value={value}>{scopeLabel[value]}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs">Analysis run
        <select className={input} value={selected} onChange={(event) => change('run', event.target.value)}>
          <option value="">Hasil valid terbaru</option>
          {selected && !options.some((item) => item.id === selected) && <option value={selected}>Run dari tautan</option>}
          {options.map((item) => <option key={item.id} value={item.id}>{item.from_date} – {item.through_date}</option>)}
        </select>
      </label>
      {product && <Button onClick={() => change('product', '')}>Hapus filter produk</Button>}
    </div>
    {runControls?.(scope, directory.data)}
    {directory.isPending && !selected && <p role="status">Memuat daftar run…</p>}
    {directory.isError && <p role="alert">{directory.error.message}</p>}
    {!runId && directory.isSuccess && <p className="text-sm text-text-muted">
      Belum ada hasil valid untuk cakupan ini.{!runControls && <> Jalankan analisis dari <Link className="nexora-link" to={`/overview?${new URLSearchParams({ workspace: workspaceId, mode: scope })}`}>Overview</Link>.</>}
    </p>}
    {runId && (selected || !directory.isError) && children(runId, product)}
  </div>;
}
