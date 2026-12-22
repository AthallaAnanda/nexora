import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import type { operations } from '@/api/schema';

type Preview = operations['prepareSocialCSV']['responses'][200]['content']['application/json'];
const fieldClass = 'min-h-10 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-3 text-sm focus-visible:outline-2 focus-visible:outline-border-focus';

export function SocialCSV({ workspaceId, owner }: { workspaceId: string; owner: boolean }) {
  const queryClient = useQueryClient();
  const [platform, setPlatform] = useState<'tiktok' | 'x'>('tiktok');
  const [account, setAccount] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview>();
  const [notice, setNotice] = useState('');
  const action = useMutation({
    mutationFn: async (kind: 'allow' | 'revoke' | 'preview' | 'confirm') => {
      if (kind === 'allow' || kind === 'revoke') {
        const { response } = await apiClient.PUT('/api/workspaces/{workspaceId}/social-csv-source', {
          params: { path: { workspaceId } }, body: { platform, account: account.trim(), active: kind === 'allow' },
        });
        return { response, notice: kind === 'allow' ? 'Import permission saved.' : 'Import permission revoked.' };
      }
      if (kind === 'preview' && file) {
        if (file.size > 2 * 1024 * 1024) throw new Error('Choose a CSV of up to 2 MiB.');
        const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/social-imports', {
          params: { path: { workspaceId }, query: { platform, account: account.trim() } },
          headers: { 'Content-Type': 'text/csv' }, body: await file.text(), bodySerializer: (body) => body,
        });
        return { response, data, notice: '' };
      }
      if (kind === 'confirm' && preview) {
        const { response } = await apiClient.POST('/api/workspaces/{workspaceId}/social-imports/{importId}/confirm', {
          params: { path: { workspaceId, importId: preview.id } },
        });
        return { response, notice: 'Social CSV confirmed.' };
      }
      throw new Error('Choose a file first.');
    },
    onSuccess: ({ response, data, notice: message }, kind) => {
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!response.ok) {
        setNotice(response.status === 404 ? 'This source needs active import permission.' : 'Could not complete the action. Check the CSV format and your access.');
        return;
      }
      setPreview(data);
      setNotice(message);
      if (kind === 'revoke') setFile(null);
    },
  });
  function resetPreview() {
    setPreview(undefined);
    setNotice('');
    action.reset();
  }
  function run(kind: 'allow' | 'revoke' | 'preview' | 'confirm') {
    setNotice('');
    action.mutate(kind);
  }
  return (
    <Card>
      <CardHeader title="Social CSV" subtitle="Import exported posts or comments from an authorized TikTok or X account." />
      <CardBody className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">Social platform
            <select className={fieldClass} value={platform} disabled={action.isPending} onChange={(event) => {
              setPlatform(event.target.value === 'x' ? 'x' : 'tiktok'); resetPreview();
            }}><option value="tiktok">TikTok</option><option value="x">X</option></select>
          </label>
          <label className="flex flex-col gap-1 text-sm">Source account
            <input className={fieldClass} maxLength={100} value={account} disabled={action.isPending} onChange={(event) => {
              setAccount(event.target.value); resetPreview();
            }} />
          </label>
        </div>
        {owner && <div className="flex flex-wrap gap-2">
          <Button disabled={!account.trim() || action.isPending} onClick={() => run('allow')}>Allow social CSV</Button>
          <Button disabled={!account.trim() || action.isPending} onClick={() => run('revoke')}>Revoke social CSV</Button>
        </div>}
        <label className="flex flex-col gap-1 text-sm">Social CSV file
          <input type="file" accept=".csv,text/csv" disabled={action.isPending} onChange={(event) => {
            setFile(event.target.files?.[0] ?? null); resetPreview();
          }} />
        </label>
        <p className="break-words text-xs text-text-secondary">Columns in order: account, source_id, content_type, published_at, text, source_url, parent_id.</p>
        <Button disabled={!account.trim() || !file || action.isPending} onClick={() => run('preview')}>Preview social CSV</Button>
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {action.isError && <p role="alert" className="text-sm text-danger-text">{action.error.message}</p>}
        {preview && <div className="space-y-2 border-t border-separator pt-3">
          <p className="text-sm">{preview.valid_rows} valid rows, {preview.issues.length} rejected.</p>
          <ul className="divide-y divide-separator">
            {preview.preview.map((row) => <li key={row.line} className="break-words py-2 text-sm">{row.content_type} {row.source_id} {row.text}</li>)}
          </ul>
          <ul className="text-xs text-text-secondary">
            {preview.issues.slice(0, 20).map((issue) => <li key={issue.line}>Line {issue.line} {issue.code}</li>)}
          </ul>
          {preview.issues.length > 0 && <Button onClick={() => {
            const csv = ['line,code', ...preview.issues.map((issue) => `${issue.line},${issue.code}`)].join('\n');
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'social-csv-issues.csv';
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>Download social issues</Button>}
          <Button variant="primary" disabled={preview.valid_rows === 0 || action.isPending} onClick={() => run('confirm')}>Confirm social CSV</Button>
        </div>}
      </CardBody>
    </Card>
  );
}
