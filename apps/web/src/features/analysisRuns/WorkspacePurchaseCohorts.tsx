import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { AnalysisRunSelection } from './AnalysisRunSelection';

type Cohort = components['schemas']['AnalysisPurchaseCohorts']['cohorts'][number];
type Selection = { cohort: Cohort; segment: 'single' | 'repeat' };
const numeric = new Intl.NumberFormat('id-ID');
const percent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });
const platforms: Record<string, string> = { shopee: 'Shopee', tiktok_shop: 'TikTok Shop', tokopedia: 'Tokopedia' };

export function WorkspacePurchaseCohorts({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  return <AnalysisRunSelection workspaceId={workspaceId} userId={userId} allowedScopes={['combined', 'business']} showProductFilter={false}>
    {(runId) => <PurchaseCohortRun key={runId} {...{ workspaceId, userId, runId }} />}
  </AnalysisRunSelection>;
}

function PurchaseCohortRun({ workspaceId, userId, runId }: { workspaceId: string; userId: string; runId: string }) {
  const cache = useQueryClient();
  const [selection, setSelection] = useState<Selection>();
  const [cursors, setCursors] = useState<string[]>([]);
  const after = cursors.at(-1);
  const path = { workspaceId, runId };
  const key = ['auth', 'analysis', userId, workspaceId, runId, 'purchase-cohorts'];
  const summary = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/purchase-cohorts', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Run atau bukti transaksi sudah tidak tersedia.' : 'Segmen pembelian belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  const evidence = useQuery({
    enabled: Boolean(selection) && summary.isSuccess,
    queryKey: [...key, 'evidence', selection?.cohort.store_id, selection?.cohort.order_profile, selection?.segment, after],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/purchase-cohorts', {
        params: { path, query: { store: selection?.cohort.store_id, source: selection?.cohort.order_profile, segment: selection?.segment, after } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Bukti pesanan sudah tidak tersedia.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  if (summary.isPending) return <p role="status">Memuat segmen pembelian…</p>;
  if (summary.isError) return <p role="alert">{summary.error.message}</p>;
  const { run, ready, cohorts } = summary.data;
  if (!ready) return <p role="status">Buat run baru untuk menyimpan segmen transaksi.</p>;
  if (cohorts.length === 0) return <p role="status">Segmen pembelian ulang belum tersedia. Run ini belum memiliki pesanan selesai atau terkirim yang terpetakan ke toko.</p>;
  const date = new Intl.DateTimeFormat('id-ID', { timeZone: run.timezone, dateStyle: 'medium' });

  function open(cohort: Cohort, segment: Selection['segment']) {
    setCursors([]);
    setSelection({ cohort, segment });
  }

  return <div className="space-y-3">
    <Card>
      <CardHeader title="Pembelian ulang" subtitle={`${run.from_date} – ${run.through_date} · ${run.timezone}`} />
      <CardBody className="space-y-3">
        <p className="text-sm">Pembelian ulang berarti minimal dua pesanan unik yang selesai atau terkirim dalam periode run, pada toko dan sumber yang sama.</p>
        <div className="overflow-x-auto">
          <DataTable className="min-w-[650px] text-left text-sm">
            <thead><tr><th scope="col">Toko dan sumber</th><th scope="col">Pesanan dengan ID stabil</th>
              <th scope="col">Pelanggan teramati</th><th scope="col">Satu pesanan</th><th scope="col">Pembelian ulang</th></tr></thead>
            <tbody>{cohorts.map((cohort) => <tr key={`${cohort.store_id}/${cohort.order_profile}`}>
              <th scope="row">{cohort.store_name}
                <span className="block text-xs font-normal text-text-muted">{platforms[cohort.platform] ?? cohort.platform} · {cohort.order_profile}</span>
              </th>
              <td>{numeric.format(cohort.linked_orders)} / {numeric.format(cohort.eligible_orders)}
                {cohort.linked_orders < cohort.eligible_orders && <span className="block text-xs text-text-muted">
                  {cohort.linked_orders === 0 ? 'ID stabil belum tersedia' : 'Cakupan parsial'}
                </span>}
              </td>
              <td>{cohort.linked_orders > 0 ? numeric.format(cohort.customers) : '—'}</td>
              <td>{cohort.single_order_customers > 0 ? <Button size="sm" onClick={() => open(cohort, 'single')}>
                {numeric.format(cohort.single_order_customers)} · Bukti
              </Button> : cohort.linked_orders > 0 ? '0' : '—'}</td>
              <td>{cohort.repeat_customers > 0 ? <Button size="sm" onClick={() => open(cohort, 'repeat')}>
                {numeric.format(cohort.repeat_customers)} / {numeric.format(cohort.customers)} · {percent.format(cohort.repeat_customers / cohort.customers)}
              </Button> : cohort.linked_orders > 0 ? '0%' : '—'}</td>
            </tr>)}</tbody>
          </DataTable>
        </div>
      </CardBody>
    </Card>
    {selection && <Card>
      <CardHeader title={`Bukti ${selection.segment === 'repeat' ? 'pembelian ulang' : 'satu pesanan'} · ${selection.cohort.store_name}`}
        actions={<Button size="sm" onClick={() => { setSelection(undefined); setCursors([]); }}>Tutup bukti</Button>} />
      <CardBody className="space-y-3">
        {evidence.isPending && <p role="status">Memuat bukti pesanan…</p>}
        {evidence.isError && <p role="alert">{evidence.error.message}</p>}
        {evidence.isSuccess && <>
          <div className="overflow-x-auto">
            <DataTable className="min-w-[400px] text-left text-sm">
              <thead><tr><th scope="col">Kelompok pelanggan dalam run</th><th scope="col">Referensi pesanan</th><th scope="col">Tanggal pesanan</th></tr></thead>
              <tbody>{evidence.data.orders.map((order) => <tr key={order.id}>
                <td>{numeric.format(order.customer_group)}</td><td className="break-all">{order.order_reference} · v{order.order_revision}</td>
                <td>{date.format(new Date(order.ordered_at))}</td>
              </tr>)}</tbody>
            </DataTable>
          </div>
          <div className="flex gap-2">
            <Button size="sm" disabled={!after} onClick={() => setCursors((previous) => previous.slice(0, -1))}>Sebelumnya</Button>
            <Button size="sm" disabled={evidence.data.next === null} onClick={() => {
              const next = evidence.data.next;
              if (next !== null) setCursors((previous) => [...previous, next]);
            }}>Berikutnya</Button>
          </div>
        </>}
      </CardBody>
    </Card>}
  </div>;
}
