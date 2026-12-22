import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { catalogQuotaLabels } from './catalogQuota';

export function CatalogUsage({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  const usage = useQuery({
    queryKey: ['auth', 'catalog', userId, workspaceId, 'usage'],
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET('/api/workspaces/{workspaceId}/catalog-usage', {
        params: { path: { workspaceId } }, signal,
      });
      if (!data) throw new Error('Could not load catalog usage.');
      return data;
    },
  });

  return (
    <section aria-label="Catalog usage" className="space-y-3 border-t border-separator pt-4">
      <h2 className="text-lg font-semibold">Catalog usage</h2>
      {usage.isPending && <p role="status">Loading catalog usage…</p>}
      {usage.isError && <div className="space-y-2">
        <p role="alert">{usage.error.message}</p>
        <Button onClick={() => void usage.refetch()}>Retry</Button>
      </div>}
      {!usage.isError && usage.data && (
        <dl className="divide-y divide-separator">
          {usage.data.map(({ unit, used, limit }) => (
            <div key={unit} className="flex items-center justify-between gap-3 py-2 text-sm">
              <dt>{catalogQuotaLabels[unit]}</dt>
              <dd className="tabular-nums">{used}{limit === null ? ' used' : ` / ${limit}`}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
