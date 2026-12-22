import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { components } from '@/api/schema';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';

type View = 'orders' | 'cancelled' | 'cases' | 'delivered';
const number = new Intl.NumberFormat('id-ID');

export function AnalysisCommerce({ workspaceId, userId, runId, timezone, scope, product, store }: {
  workspaceId: string;
  userId: string;
  runId: string;
  timezone: string;
  scope: components['schemas']['AnalysisRunSummary']['scope'];
  product?: string;
  store?: string;
}) {
  const [view, setView] = useState<View>('orders');
  const [cursors, setCursors] = useState<string[]>([]);
  const cache = useQueryClient();
  const after = cursors.at(-1);
  const snapshot = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, 'commerce', runId, product, store, view, after],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/commerce', {
        params: { path: { workspaceId, runId }, query: { view, after, product, store } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Bukti transaksi tidak dapat dimuat.');
      return data;
    },
    placeholderData: (previous) => previous,
    gcTime: 0,
    retry: false,
    refetchInterval: 15_000,
  });
  const data = snapshot.isError ? undefined : snapshot.data;
  const date = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: timezone });

  const runQuery = new URLSearchParams({ workspace: workspaceId, run: runId, mode: scope });
  const tabs = ([
    ['orders', 'Pesanan', data?.state === 'available' ? data.orders : null],
    ['cancelled', 'Pembatalan penuh', data?.state === 'available' ? data.cancelled : null],
    ['cases', 'Kasus retur / refund', data?.state === 'available' ? data.cases : null],
    ['delivered', 'Paket retur sampai', data?.state === 'available' ? data.delivered_return_cases : null],
  ] as const);

  return <Card>
    <CardHeader title="Transaksi marketplace tersinkron"
      subtitle={product ? 'Pesanan dan kasus dengan item yang terpetakan ke produk ini' : store ? 'Pesanan dari akun yang terhubung ke toko ini' : undefined} />
    <CardBody>
      {snapshot.isPending && <p role="status" className="text-sm">Memuat transaksi…</p>}
      {snapshot.isError && <p role="alert" className="text-sm">{snapshot.error.message}</p>}
      {data?.state === 'access_revoked' && <p role="alert" className="text-sm">Izin sumber transaksi untuk run ini sudah dicabut.</p>}
      {data?.state === 'unavailable' && <p className="text-sm text-text-muted">Data transaksi tersinkron belum tersedia untuk periode run ini.</p>}
      {data?.state === 'available' && <>
        {data.net_units && <NetUnitsSummary summary={data.net_units} date={date} />}
        <div className="flex flex-wrap gap-2">
          {tabs.map(([tab, label, count]) => <Button key={tab} size="sm" variant={tab === view ? 'primary' : 'secondary'} aria-pressed={tab === view} onClick={() => {
            setView(tab);
            setCursors([]);
          }}>{label} · {count ?? '—'}</Button>)}
        </div>
        <p className="mt-2 text-xs text-text-muted">
          Cakupan mencakup pesanan yang tercatat dibuat dalam periode run. Pembatalan penuh memakai status <code>CANCELLED</code> dari {data.orders_with_status}/{data.orders} pesanan dengan status tersedia.
          {product ? ' Hitungan kasus hanya mencakup kasus dengan item yang terhubung ke produk ini.' :
            ' Kasus terkait mengikuti status sumber dan dapat mencakup aktivitas setelah periode pembuatan pesanan.'}
        </p>
        {(view === 'cases' || view === 'delivered') && data.delivered_return_cases != null && <p className="mt-2 text-xs text-text-muted">
          {data.delivered_return_cases} dari {data.cases} kasus tercatat memiliki bukti paket sampai ke seller.
        </p>}
        {snapshot.isPlaceholderData ? <p role="status" className="mt-3 text-sm">Memuat bukti transaksi…</p> : data.records.length === 0 ? <p className="mt-3 text-sm text-text-muted">Tidak ada bukti pada kategori ini.</p> : <div className="mt-3 overflow-x-auto">
          <DataTable className="min-w-[550px] text-left text-sm">
            <thead><tr><th scope="col">ID pesanan</th><th scope="col">Sumber</th><th scope="col">Status sumber</th><th scope="col">Waktu</th></tr></thead>
            <tbody>{data.records.map((row) => <tr key={`${row.platform}/${row.profile}/${row.reference}`}>
              <td className="break-all">{row.order_reference}
                {row.stream === 'returns' ? <>
                  <p className="text-xs text-text-muted">Kasus · {row.reference}</p>
                  <CaseItems items={row.case_items} runQuery={runQuery} product={product} />
                </> : <OrderItems items={row.order_items} runQuery={runQuery} product={product} date={date} />}
              </td>
              <td>{row.platform}
                {row.store_id && row.store_name && <p className="text-xs">{store ? row.store_name :
                  <Link className="nexora-link" to={`/overview?${new URLSearchParams({ workspace: workspaceId, run: runId, mode: scope, store: row.store_id })}`}>{row.store_name}</Link>}
                </p>}
                <p className="break-all text-xs text-text-muted">{row.profile} · v{row.revision}</p></td>
              <td>{row.status ?? '—'}
                {row.case_type && <p className="text-xs text-text-muted">{row.case_type}</p>}
                {row.refund_amount && <p className="text-xs text-text-muted">Nominal kasus · {row.refund_amount} {row.currency}</p>}
              </td>
              <td className="text-xs">{row.created_at && <p>Dibuat {date(row.created_at)}</p>}
                <p>Diperbarui {date(row.updated_at)}</p>
                {row.return_delivered_at && <p>Paket retur sampai ke seller {date(row.return_delivered_at)}</p>}
              </td>
            </tr>)}</tbody>
          </DataTable>
        </div>}
        {!snapshot.isPlaceholderData && (after || data.next) && <div className="mt-3 flex gap-2">
          <Button size="sm" disabled={!after} onClick={() => setCursors((previous) => previous.slice(0, -1))}>Sebelumnya</Button>
          <Button size="sm" disabled={!data.next} onClick={() => {
            const next = data.next;
            if (next) setCursors((previous) => [...previous, next]);
          }}>Berikutnya</Button>
        </div>}
      </>}
    </CardBody>
  </Card>;
}

function NetUnitsSummary({ summary, date }: {
  summary: NonNullable<Extract<components['schemas']['AnalysisCommerce'], { state: 'available' }>['net_units']>;
  date: (value: string) => string;
}) {
  const { units, covered_units: subtotal, lines, covered_lines: covered, orders_without_lines: missing } = summary;
  const earliest = summary.earliest_cutoff && date(summary.earliest_cutoff);
  const latest = summary.latest_cutoff && date(summary.latest_cutoff);
  return <dl className="mb-3 rounded-md border border-separator p-3">
    <dt className="text-sm font-medium">Unit neto pesanan tersinkron</dt>
    <dd className="text-sm">
      {units !== null ? <strong>{number.format(BigInt(units))} unit neto</strong> : <>
        <span>Total belum tersedia.</span>
        {subtotal !== null && <span> {number.format(BigInt(subtotal))} unit dari item dengan bukti.</span>}
      </>}
      <p className="text-xs text-text-muted">
        {number.format(covered)} dari {number.format(lines)} item memiliki bukti unit neto.
        {missing > 0 && <> {number.format(missing)} pesanan tanpa rincian item.</>}
      </p>
      {earliest && latest && <p className="text-xs text-text-muted">
        Batas waktu rekonsiliasi {earliest === latest ? latest : `${earliest} – ${latest}`}.
      </p>}
    </dd>
  </dl>;
}


function OrderItems({ items, runQuery, product, date }: {
  items?: components['schemas']['AnalysisOrderItem'][] | null;
  runQuery: URLSearchParams;
  product?: string;
  date: (value: string) => string;
}) {
  if (!items?.length) return <p className="text-xs text-text-muted">Rincian item belum tersedia.</p>;

  return <details className="mt-1 text-xs">
    <summary className="w-fit cursor-pointer font-medium">
      {items.length} item · {items.filter((item) => item.product_id).length} terpetakan
    </summary>
    <ul className="mt-2 space-y-2">
      {items.map((item, index) => <li className="break-words" key={item.line_id ?? index}>
        <p className="font-medium">{item.sku ?? 'SKU tidak tersedia'} · {item.ordered_quantity != null ? `${item.ordered_quantity} unit dipesan` : 'Unit —'}</p>
        {item.reconciliation ? <>
          <p>{item.net_quantity} unit neto · {item.reconciliation.fulfilled_quantity} terpenuhi · {item.reconciliation.physical_returned_quantity} diterima kembali</p>
          <p className="text-text-muted">
            Hingga {date(item.reconciliation.as_of)} · Bukti {item.reconciliation.evidence_reference} · {item.reconciliation.source_profile} v{item.reconciliation.source_revision}
          </p>
        </> : item.net_quantity !== undefined && <p>{item.net_quantity === null ? 'Unit neto belum tersedia' : `${item.net_quantity} unit neto · pembatalan terkonfirmasi`}</p>}
        <MappedProduct item={item} runQuery={runQuery} product={product} />
        <p className="text-text-muted">
          {[
            item.external_listing_id && `Listing ${item.external_listing_id}`,
            item.line_id && `Item ${item.line_id}`,
            item.provider_variant_id && `Varian sumber ${item.provider_variant_id}`,
            item.listing_revision && `Mapping v${item.listing_revision}`,
            item.status,
          ].filter(Boolean).join(' · ')}
        </p>
      </li>)}
    </ul>
  </details>;
}

function CaseItems({ items, runQuery, product }: {
  items?: components['schemas']['AnalysisCaseItem'][] | null;
  runQuery: URLSearchParams;
  product?: string;
}) {
  if (!items?.length) return <p className="text-xs text-text-muted">Rincian item kasus belum tersedia.</p>;

  return <details className="mt-1 text-xs">
    <summary className="w-fit cursor-pointer font-medium">
      {items.length} item kasus · {items.filter((item) => item.linked).length} terhubung ke pesanan
    </summary>
    <ul className="mt-2 space-y-2">
      {items.map((item, index) => <li className="break-words" key={`${item.case_line_id ?? ''}/${index}`}>
        <p className="font-medium">
          {item.sku ?? 'SKU tidak tersedia'}{item.requested_quantity != null && ` · ${item.requested_quantity} unit diajukan`}
        </p>
        {item.linked ? <MappedProduct item={item} runQuery={runQuery} product={product} /> : <p>Item pesanan belum terhubung</p>}
        <p className="text-text-muted">
          {[
            item.case_line_id && `Item kasus ${item.case_line_id}`,
            item.order_line_id && `Item pesanan ${item.order_line_id}`,
            !item.linked && item.order_line_reference && `Rujukan item ${item.order_line_reference}`,
            item.external_listing_id && `Listing ${item.external_listing_id}`,
            item.provider_variant_id && `Varian sumber ${item.provider_variant_id}`,
            item.listing_revision && `Mapping v${item.listing_revision}`,
          ].filter(Boolean).join(' · ')}
        </p>
        {item.refund_amount && <p className="text-text-muted">Nominal item kasus · {item.refund_amount} {item.currency}</p>}
      </li>)}
    </ul>
  </details>;
}

function MappedProduct({ item, runQuery, product }: {
  item: Pick<components['schemas']['AnalysisOrderItem'], 'product_id' | 'product_name' | 'variant_name'>;
  runQuery: URLSearchParams;
  product?: string;
}) {
  return <p>{item.product_id && item.product_name
    ? product ? item.product_name : <Link className="nexora-link" to={`/products/${item.product_id}?${runQuery}`}>{item.product_name}</Link>
    : 'Belum terpetakan'}
    {item.variant_name && ` · ${item.variant_name}`}
  </p>;
}
