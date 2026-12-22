import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';

const fieldClass = 'h-10 rounded-md border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus';

export function WorkspaceInviteForm({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ['auth', 'invitations', userId, workspaceId];
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const list = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/invitations', {
        params: { path: { workspaceId } }, signal,
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load invitations.');
      return data;
    },
  });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('viewer');
  const invite = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const { data } = await apiClient.POST('/api/workspaces/{workspaceId}/invitations', {
        params: { path: { workspaceId } },
        body: { email: email.trim(), role },
      });
      if (!data) throw new Error('Could not create the invitation. Check the email and your access.');
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
  const revoke = useMutation({
    mutationFn: async (invitationId: string) => {
      const { response } = await apiClient.DELETE('/api/workspaces/{workspaceId}/invitations/{invitationId}', {
        params: { path: { workspaceId, invitationId } },
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Could not cancel the invitation. Check its status and try again.');
    },
    onSettled: async () => {
      setConfirmId(null);
      invite.reset();
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  return (
    <section className="space-y-3 border-t border-separator pt-4">
      <h2 className="text-lg font-semibold">Invite a member</h2>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (!invite.isPending) invite.mutate();
      }}>
        <label className="flex flex-col gap-2 text-sm font-medium">
          Invitee email
          <input type="email" required maxLength={254} value={email} onChange={(event) => {
            invite.reset();
            setEmail(event.target.value);
          }} className={fieldClass} disabled={invite.isPending} />
        </label>
        <label className="flex flex-col gap-2 text-sm font-medium">
          Member role
          <select value={role} onChange={(event) => {
            invite.reset();
            setRole(event.target.value === 'editor' ? 'editor' : 'viewer');
          }} className={fieldClass} disabled={invite.isPending}>
            <option value="viewer">Viewer</option>
            <option value="editor">Editor</option>
          </select>
        </label>
        <Button type="submit" disabled={!email.trim() || invite.isPending}>Create invitation</Button>
      </form>
      {invite.isError && <p role="alert">{invite.error.message}</p>}
      {invite.data && (
        <div className="space-y-2">
          <label className="flex flex-col gap-2 text-sm font-medium">
            Code to share
            <input readOnly value={invite.data.token} onFocus={(event) => event.currentTarget.select()} className={fieldClass} />
          </label>
          <p className="text-sm text-text-secondary">
            Expires {new Date(invite.data.expires_at).toLocaleString()}
          </p>
        </div>
      )}
      <h3 className="text-base font-semibold">Invitations</h3>
      {list.isPending && <p role="status">Loading invitations…</p>}
      {list.isError && (
        <div className="space-y-2">
          <p role="alert">{list.error.message}</p>
          <Button onClick={() => void list.refetch()}>Retry</Button>
        </div>
      )}
      {!list.isError && list.data?.length === 0 && <p>No invitations yet.</p>}
      {!list.isError && list.data && (
        <ul aria-label="Workspace invitations" className="divide-y divide-separator">
          {list.data.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 break-words">
                <p className="font-medium">{item.email}</p>
                <p className="text-sm text-text-secondary capitalize">{item.role} · {item.status}</p>
              </div>
              {item.status === 'pending' && (
                confirmId === item.id ? (
                  <div className="flex items-center gap-2">
                    <Button disabled={revoke.isPending} onClick={() => setConfirmId(null)}>Keep invitation</Button>
                    <Button variant="danger" disabled={revoke.isPending} onClick={() => revoke.mutate(item.id)}>
                      Confirm cancellation
                    </Button>
                  </div>
                ) : (
                  <Button aria-label={`Cancel invitation for ${item.email}`} disabled={revoke.isPending || invite.isPending} onClick={() => {
                    revoke.reset();
                    setConfirmId(item.id);
                  }}>Cancel invitation</Button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
      {revoke.isError && <p role="alert">{revoke.error.message}</p>}
    </section>
  );
}

export function AcceptWorkspaceInvite({ onJoined, userId }: {
  onJoined: (workspaceId: string) => void;
  userId: string;
}) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState('');
  const accept = useMutation({
    gcTime: 0,
    mutationFn: async (code: string) => {
      const { data, response } = await apiClient.POST('/api/workspaces/invitations/accept', { body: { token: code } });
      if (data) return data;
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 403) throw new Error('Sign in with a verified email to accept the invitation.');
      if (response.status === 404) throw new Error('This invitation is unavailable for your account.');
      if (response.status === 409) throw new Error('You already have a membership for this workspace.');
      throw new Error('Could not accept the invitation. Check the code and try again.');
    },
    onSuccess: async ({ workspace_id }) => {
      setToken('');
      onJoined(workspace_id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['auth', 'workspaces', userId] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'workspace', userId, workspace_id] }),
      ]);
    },
  });

  return (
    <form className="space-y-3 border-t border-separator pt-4" onSubmit={(event) => {
      event.preventDefault();
      if (!accept.isPending) accept.mutate(token.trim());
    }}>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Invitation code
        <input required maxLength={64} value={token} onChange={(event) => setToken(event.target.value)} className={fieldClass} disabled={accept.isPending} />
      </label>
      <Button type="submit" disabled={!token.trim() || accept.isPending}>Accept invitation</Button>
      {accept.isError && <p role="alert">{accept.error.message}</p>}
    </form>
  );
}
