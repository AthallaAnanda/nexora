import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

const control = 'min-h-9 min-w-0 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-3 text-sm focus-visible:outline-2 focus-visible:outline-border-focus';

export function SocialReferences({ workspaceId, userId, editable }: { workspaceId: string; userId: string; editable: boolean }) {
  const client = useQueryClient();
  const key = ['auth', 'integrations', userId, workspaceId, 'social-references'];
  const [platform, setPlatform] = useState<'tiktok' | 'x'>('x');
  const [url, setURL] = useState('');
  const [note, setNote] = useState('');
  const list = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/social-references', { params: { path: { workspaceId } }, signal });
      if (response.status === 401) client.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load references.');
      return data;
    },
  });
  const action = useMutation({
    mutationFn: async (referenceId?: string) => {
      const { response } = referenceId ?
        await apiClient.DELETE('/api/workspaces/{workspaceId}/social-references/{referenceId}', { params: { path: { workspaceId, referenceId } } }) :
        await apiClient.POST('/api/workspaces/{workspaceId}/social-references', { params: { path: { workspaceId } }, body: { platform, url, note } });
      if (response.status === 401) client.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error(response.status === 400 ? 'Enter a public post permalink and a note.' : 'Could not update the reference.');
    },
    onSuccess: (_, referenceId) => {
      if (!referenceId) { setURL(''); setNote(''); }
      void client.invalidateQueries({ queryKey: key });
    },
  });
  return (
    <Card>
      <CardHeader title="Curated references" subtitle="Save public post links and research notes separately from listening metrics." />
      <CardBody className="space-y-3">
        {editable && <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); action.mutate(undefined); }}>
          <label className="flex flex-col gap-1 text-sm">Reference platform
            <select className={control} value={platform} onChange={(e) => setPlatform(e.target.value === 'tiktok' ? 'tiktok' : 'x')}>
              <option value="x">X</option><option value="tiktok">TikTok</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">Post link
            <input className={control} type="url" required maxLength={2048} value={url} onChange={(e) => setURL(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Research note
            <textarea className={control} required maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Button type="submit" disabled={action.isPending}>Save reference</Button>
        </form>}
        {list.isPending && <p role="status">Loading references…</p>}
        {list.isError && <p role="alert">{list.error.message}</p>}
        {action.isError && <p role="alert">{action.error.message}</p>}
        {!list.isError && list.data?.length === 0 && <p className="text-sm text-text-secondary">No references saved.</p>}
        {!list.isError && list.data && <ul className="divide-y divide-separator">
          {list.data.map((row) => <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
            <div className="min-w-0"><a className="nexora-link break-all" target="_blank" rel="noopener noreferrer" href={row.url}>{row.url}</a>
              <p className="break-words">{row.note}</p></div>
            {editable && <Button disabled={action.isPending} onClick={() => action.mutate(row.id)}>Remove reference</Button>}
          </li>)}
        </ul>}
      </CardBody>
    </Card>
  );
}
