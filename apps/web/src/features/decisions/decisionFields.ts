import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';

export const decisionField = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';

export function useDecisionAssignees({ workspaceId, userId }: { workspaceId: string; userId: string }, enabled = true) {
  const cache = useQueryClient();
  return useQuery({
    enabled, queryKey: ['auth', 'decisions', userId, workspaceId, 'assignees'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/decisions/assignees', { params: { path: { workspaceId } }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Daftar penanggung jawab belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0,
  });
}

