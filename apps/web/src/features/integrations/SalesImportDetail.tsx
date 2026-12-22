import { DataTable } from '@/components/ui/DataTable';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SalesSKUMapping } from './SalesSKUMapping';

type Status = components['schemas']['SalesValidationStatus'];
export const salesImportStatus: Record<Status, string> = {
  awaiting_upload: 'Awaiting upload',
  queued: 'Validating',
  preview_ready: 'Ready to review',
  rejected: 'Rejected',
  confirmed: 'Confirmed',
};
const fileErrors: Record<NonNullable<components['schemas']['SalesValidationReport']['file_error']>, string> = {
  UPLOAD_MISSING: 'The file has not reached storage. Upload it again.',
  STORAGE_UNAVAILABLE: 'Storage is unavailable. Try validation again.',
  SIZE_MISMATCH: 'The uploaded file differs in size. Upload the original file again.',
  CHECKSUM_MISMATCH: 'The uploaded file differs from the original. Upload the original file again.',
  INVALID_ENCODING: 'Save the CSV as UTF-8 and upload the corrected file.',
  INVALID_HEADER: 'Use the four CSV columns listed in the upload form.',
  INVALID_CSV: 'Could not read the CSV. Check its formatting.',
  EMPTY_FILE: 'The CSV has no data rows.',
  TOO_MANY_ROWS: 'Split the file into CSVs of at most 10,000 rows.',
};

export function SalesImportDetail({ workspaceId, importId, userId, canImport }: {
  workspaceId: string; importId: string; userId: string; canImport: boolean;
}) {
  const queryClient = useQueryClient();
  const path = { workspaceId, importId };
  const key = ['auth', 'integrations', userId, workspaceId, 'import', importId];
  const detail = useRef<HTMLElement>(null);
  const [sku, setSKU] = useState('');
  const [confirming, setConfirming] = useState(false);
  useEffect(() => { detail.current?.focus(); }, [importId]);
  const validation = useQuery<operations['getSalesValidation']['responses'][200]['content']['application/json'] | null>({
    queryKey: [...key, 'validation'],
    retry: false,
    refetchInterval: (query) => query.state.data?.status === 'queued' ? 1500 : false,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/imports/{importId}/validation', { params: { path }, signal });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 404) return null;
      if (!data) throw new Error('Could not load this import.');
      return data;
    },
  });
  const status = validation.isError ? undefined : validation.data?.status;
  useEffect(() => {
    if (status) void queryClient.invalidateQueries({ queryKey: ['auth', 'integrations', userId, workspaceId, 'recent'] });
  }, [status, queryClient, userId, workspaceId]);

  const manifest = useQuery({
    queryKey: [...key, 'manifest'],
    enabled: Boolean(status),
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/imports/{importId}', { params: { path }, signal });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load import metadata.');
      return data;
    },
  });
  const receipt = useQuery({
    queryKey: [...key, 'receipt'],
    enabled: status === 'confirmed',
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/imports/{importId}/confirm', { params: { path }, signal });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load the confirmation.');
      return data;
    },
  });

  const action = useMutation({
    mutationFn: async (kind: 'validate' | 'confirm') => {
      if (kind === 'validate') {
        const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/imports/{importId}/validation', { params: { path } });
        if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
        if (!data) throw new Error('Could not restart validation.');
        return;
      }
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/imports/{importId}/confirm', { params: { path } });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 409) throw new Error('Review the latest preview before confirming again.');
      if (!data) throw new Error('Could not confirm this import.');
    },
    onSettled: () => {
      setConfirming(false);
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const report = status ? validation.data?.report : null;
  return (
    <section ref={detail} tabIndex={-1} aria-label="Import details" className="rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-border-focus">
      <Card>
        <CardHeader title="Import details" actions={status && (
          <Badge tone={status === 'confirmed' ? 'positive' : status === 'rejected' ? 'danger' : 'neutral'}>{salesImportStatus[status]}</Badge>
        )} />
        <CardBody className="space-y-4">
          {validation.isPending && <p role="status">Loading import…</p>}
          {validation.isError && <div className="flex items-center gap-3"><p role="alert">{validation.error.message}</p><Button onClick={() => void validation.refetch()}>Retry</Button></div>}
          {validation.data === null && <p role="alert">This import is unavailable.</p>}
          {status && !manifest.isError && manifest.data && (
            <p className="text-sm text-text-secondary">{manifest.data.from_date} to {manifest.data.through_date} ({manifest.data.timezone})</p>
          )}
          {status === 'queued' && <p className="text-sm" role="status">Validating the CSV. This preview updates automatically.</p>}
          {status === 'awaiting_upload' && canImport && <Button disabled={action.isPending} onClick={() => action.mutate('validate')}>Retry validation</Button>}
          {report?.file_error && <p className="text-sm text-danger-text" role="alert">{fileErrors[report.file_error]}</p>}
          {report && (
            <>
              <dl className="grid grid-cols-3 gap-3 rounded-[var(--radius-control)] bg-bg-surface p-3 text-xs text-text-secondary">
                <div><dt>Valid rows</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-text-primary">{report.valid_rows}</dd></div>
                <div><dt>Rejected rows</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-text-primary">{report.rejected_rows}</dd></div>
                <div><dt>Unmapped rows</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-text-primary">{report.unmapped_rows}</dd></div>
              </dl>
              {(report.issues.length > 0 || report.file_error) && (
                <a className="nexora-link text-sm font-medium" href={`/api/workspaces/${workspaceId}/imports/${importId}/validation/issues.csv`} download="sales-import-issues.csv">
                  Download issue report
                </a>
              )}
              {report.preview.length > 0 && (
                <div className="overflow-x-auto">
                  <DataTable className="w-full text-left text-xs">
                    <caption className="pb-2 text-left text-sm font-medium">Sales preview</caption>
                    <thead className="bg-bg-surface text-text-secondary">
                      <tr>
                        <th scope="col" className="px-2 py-2">Line</th><th scope="col" className="px-2 py-2">Date</th>
                        <th scope="col" className="px-2 py-2">SKU</th><th scope="col" className="px-2 py-2 text-right">Units</th>
                        <th scope="col" className="px-2 py-2">Mapping</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-separator">
                      {report.preview.map((row) => (
                        <tr key={row.line}>
                          <td className="px-2 py-2 tabular-nums">{row.line}</td>
                          <td className="whitespace-nowrap px-2 py-2">{row.business_date}</td>
                          <td className="max-w-40 break-words px-2 py-2">{row.sku}</td>
                          <td className="px-2 py-2 text-right tabular-nums">{row.units_sold}</td>
                          <td className="px-2 py-2">
                            {canImport && status !== 'rejected' ? (
                              <Button aria-label={`Edit mapping for ${row.sku}, line ${row.line}`} onClick={() => setSKU(row.sku)}>
                                {row.listing_id ? 'Mapped' : 'Unmapped'}
                              </Button>
                            ) : row.listing_id ? 'Mapped' : 'Unmapped'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                </div>
              )}
              {(status === 'preview_ready' || status === 'confirmed') && manifest.data && !manifest.isError && (
                <SalesSKUMapping workspaceId={workspaceId} importId={importId} userId={userId} storeId={manifest.data.store_id}
                  sku={sku} onSelectSKU={setSKU} canEdit={canImport} />
              )}
            </>
          )}
          {status === 'preview_ready' && canImport && (confirming ? (
            <div className="space-y-2 border-t border-separator pt-3">
              <p className="text-sm text-text-secondary">Confirm {report?.valid_rows} valid rows? Unmapped rows will count toward store totals.</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={action.isPending} onClick={() => action.mutate('confirm')}>Confirm valid rows</Button>
                <Button disabled={action.isPending} onClick={() => setConfirming(false)}>Cancel</Button>
              </div>
            </div>
          ) : <Button variant="primary" onClick={() => { action.reset(); setConfirming(true); }}>Confirm import</Button>)}
          {action.isError && <p role="alert" className="text-sm text-danger-text">{action.error.message}</p>}
          {status === 'confirmed' && !receipt.isError && receipt.data && (
            <p role="status" className="text-sm">
              Revision {receipt.data.revision} with {receipt.data.added_rows} added, {receipt.data.updated_rows} updated, and {receipt.data.duplicate_rows} duplicate rows.
            </p>
          )}
          {status === 'confirmed' && receipt.isError && <div className="flex items-center gap-3"><p role="alert">{receipt.error.message}</p><Button onClick={() => void receipt.refetch()}>Retry</Button></div>}
        </CardBody>
      </Card>
    </section>
  );
}
