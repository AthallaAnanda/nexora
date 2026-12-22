import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';

import { WorkspaceSalesGrants } from './WorkspaceSalesGrants';

type Member = components['schemas']['WorkspaceMember'];
type Edit = { memberId: string; role: 'editor' | 'viewer' } | { memberId: string; revoke: true };

export function WorkspaceMembers({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ['auth', 'members', userId, workspaceId];
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const list = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/members', {
        params: { path: { workspaceId } }, signal,
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load workspace members.');
      return data;
    },
  });
  const edit = useMutation({
    mutationFn: async (input: Edit) => {
      const params = { path: { workspaceId, userId: input.memberId } };
      const path = '/api/workspaces/{workspaceId}/members/{userId}';
      const { response } = 'revoke' in input
        ? await apiClient.DELETE(path, { params })
        : await apiClient.PATCH(path, { params, body: { role: input.role } });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Could not update the member. Check your access and try again.');
    },
    onSuccess: async () => {
      setConfirmId(null);
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  function memberLabel(member: Member) {
    return member.display_name || member.email || member.user_id;
  }

  return (
    <section className="space-y-3 border-t border-separator pt-4">
      <h2 className="text-lg font-semibold">Members</h2>
      {list.isPending && <p role="status">Loading members…</p>}
      {list.isError && (
        <div className="space-y-2">
          <p role="alert">{list.error.message}</p>
          <Button onClick={() => void list.refetch()}>Retry</Button>
        </div>
      )}
      {!list.isError && list.data && (
        <ul className="divide-y divide-separator">
          {list.data.map((member) => (
            <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 break-words">
                <p className="font-medium">{memberLabel(member)}</p>
                {member.display_name && member.email && <p className="text-sm text-text-secondary">{member.email}</p>}
              </div>
              {member.role === 'owner' ? <span className="text-sm">Owner</span> : confirmId === member.user_id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm">Remove this member’s access?</span>
                  <Button disabled={edit.isPending} onClick={() => setConfirmId(null)}>Cancel</Button>
                  <Button variant="danger" disabled={edit.isPending} onClick={() => edit.mutate({ memberId: member.user_id, revoke: true })}>
                    Confirm removal
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Role for ${memberLabel(member)}`}
                    className="h-8 rounded-md border border-border-input bg-bg-page px-2 text-sm"
                    value={member.role}
                    disabled={edit.isPending}
                    onChange={(event) => edit.mutate({
                      memberId: member.user_id,
                      role: event.target.value === 'editor' ? 'editor' : 'viewer',
                    })}
                  >
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <Button aria-label={`Remove ${memberLabel(member)}`} disabled={edit.isPending} onClick={() => {
                    edit.reset();
                    setConfirmId(member.user_id);
                  }}>Remove</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {edit.isError && <p role="alert">{edit.error.message}</p>}
      {list.isSuccess && <WorkspaceSalesGrants {...{ workspaceId, userId }} members={list.data} />}
    </section>
  );
}
