import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { AnalysisEvidence } from './AnalysisEvidence';
import { AnalysisRunSelection } from './AnalysisRunSelection';
import { ListingChecks } from './ListingChecks';
import { voiceAspect } from './voiceAspects';

type Selection = {
  aspect: string;
  kind: 'mention' | 'review';
  product: string | null;
};

export function WorkspaceCustomerVoice({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  return <AnalysisRunSelection workspaceId={workspaceId} userId={userId}>
    {(runId, product) => <CustomerVoiceRun key={`${runId}/${product}`} {...{ workspaceId, userId, runId, product }} />}
  </AnalysisRunSelection>;
}

function CustomerVoiceRun({ workspaceId, userId, runId, product }: {
  workspaceId: string; userId: string; runId: string; product?: string;
}) {
  const [selection, setSelection] = useState<Selection>();
  const cache = useQueryClient();
  const runQuery = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, 'run', runId],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}', {
        params: { path: { workspaceId, runId } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Run ini tidak tersedia.');
      return data;
    },
    refetchInterval: 15_000,
    gcTime: 0,
    retry: false,
  });
  if (runQuery.isPending) return <p role="status">Memuat tema percakapan…</p>;
  if (runQuery.isError) return <p role="alert">{runQuery.error.message}</p>;
  const run = runQuery.data;
  if (run.access_revoked) return <p role="alert">Izin sumber untuk run ini sudah dicabut.</p>;
  if (run.status !== 'completed') return <p role="status">Hasil tersedia setelah run selesai · {run.status}</p>;

  const voice = run.result?.voice;
  const overview = `/overview?${new URLSearchParams({ workspace: workspaceId, run: runId, mode: run.scope })}`;
  if (!voice) return <p className="text-sm text-text-muted">Run ini belum memiliki hasil Customer Voice. Jalankan analisis baru dari <Link className="nexora-link" to={overview}>Overview</Link>.</p>;

  const rows = voice.themes.filter((row) => !product || row.product_id === product);
  const sample = voice.samples.filter((row) => !product || row.product_id === product).reduce(
    (total, row) => ({ mentions: total.mentions + row.mentions, reviews: total.reviews + row.reviews }),
    { mentions: 0, reviews: 0 },
  );
  const productName = product ? run.result?.products.find(({ id }) => id === product)?.name : undefined;

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
      <Badge tone={run.dataset_mode === 'simulated' ? 'simulated' : 'neutral'}>{run.dataset_mode === 'simulated' ? 'Simulated' : 'Actual'}</Badge>
      {run.stale && <Badge tone="warning">Data sumber sudah berubah</Badge>}
      <span>{run.from_date} – {run.through_date} · {run.timezone}</span>
      <Link className="nexora-link" to={overview}>Overview run ini</Link>
    </div>
    {productName && <h2 className="text-sm font-medium">{productName}</h2>}
    <p className="text-sm text-text-secondary">
      Sampel berteks · {sample.mentions} mention dan {sample.reviews} ulasan. Satu rekaman dapat mendukung beberapa tema.
    </p>
    <p className="text-xs text-text-muted">Tema ditandai dengan aturan frasa bahasa Indonesia · {voice.version}</p>
    {rows.length > 0 ? <Card>
      <div className="overflow-x-auto">
        <DataTable className="w-full min-w-[680px] text-left text-sm">
          <thead><tr>
            <th scope="col">Tema</th><th scope="col">Produk</th><th scope="col">Kategori</th><th scope="col">Sentimen aspek</th>
            <th scope="col" className="text-right">Mention</th><th scope="col" className="text-right">Ulasan</th>
          </tr></thead>
          <tbody>{rows.map((row) => {
            const { label, category, sentiment } = voiceAspect(row.aspect);
            const productLabel = row.product_name ?? 'Belum dipetakan';
            return <tr key={`${row.product_id}/${row.aspect}`}>
              <th scope="row" className="font-medium">{label}</th>
              <td>{productLabel}</td><td>{category}</td>
              <td>{sentiment ?? '—'}</td>
              {([
                ['mention', row.mentions, 'mention'],
                ['review', row.reviews, 'ulasan'],
              ] as const).map(([kind, count, unit]) => <td key={kind} className="text-right tabular-nums">
                {count > 0 ? <Button size="sm" variant="ghost" aria-label={`${count} ${unit} · ${label} · ${productLabel}`}
                  onClick={() => setSelection({ kind, aspect: row.aspect, product: row.product_id })}>{count}</Button> : 0}
              </td>)}
            </tr>;
          })}</tbody>
        </DataTable>
      </div>
    </Card> : <p className="text-sm text-text-muted">{sample.mentions || sample.reviews ? 'Belum ada tema yang cocok dengan aturan pada sampel ini.' : 'Belum ada mention atau ulasan berteks pada cakupan ini.'}</p>}
    {rows.some(({ aspect }) => aspect === 'return-intent') && <p className="text-xs text-text-muted">Niat retur dihitung sebagai percakapan. Retur aktual memerlukan catatan transaksi terverifikasi.</p>}
    {run.scope !== 'market' && <ListingChecks {...{ workspaceId, userId, runId, product }} timezone={run.timezone} />}
    {selection && <AnalysisEvidence workspaceId={workspaceId} userId={userId} runId={runId} timezone={run.timezone}
      kind={selection.kind} aspect={selection.aspect} product={selection.product ?? undefined} unmappedProduct={selection.product === null}
      close={() => setSelection(undefined)} />}
  </div>;
}
