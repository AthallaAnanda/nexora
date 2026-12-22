import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { billingNumber, billingUnits, rupiah } from './billingLabels';
import { BillingPayments, StartCheckout } from './BillingPayments';

type Overview = operations['getWorkspaceBilling']['responses'][200]['content']['application/json'];
const periodTitles = { active: 'Aktif', scheduled: 'Terjadwal', expired: 'Berakhir' };
const kinds = { pilot: 'Pilot', subscription: 'Langganan' };

function dateRange(start: string, end: string, timezone: string) {
  const date = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: timezone });
  return `${date.format(new Date(start))} – ${date.format(new Date(end))}`;
}

export default function WorkspaceBilling({ workspaceId, userId, timezone }: { workspaceId: string; userId: string; timezone: string }) {
  const cache = useQueryClient();
  const billing = useQuery({
    queryKey: ['auth', 'billing', userId, workspaceId],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/billing', { params: { path: { workspaceId } }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 403 ? 'Billing hanya tersedia untuk Owner workspace.' : 'Billing belum dapat dimuat.');
      return data;
    },
    retry: false,
    gcTime: 0,
    refetchInterval: (query) => {
      const open = query.state.data?.invoices?.filter((invoice) => invoice.status === 'open') ?? [];
      if (open.some((invoice) => invoice.checkout_status === 'queued' || invoice.checkout_status === 'creating')) return 3000;
      return open.some((invoice) => invoice.checkout_status === 'ready' || invoice.checkout_status === 'unknown') ? 15_000 : false;
    },
  });
  return <div className="space-y-4">
    <nav aria-label="Settings" className="flex flex-wrap gap-3 text-sm">
      <Link to={`/?workspace=${workspaceId}`} className="nexora-link">Workspace</Link>
      <span aria-current="page" className="font-medium">Billing</span>
      <Link to="/pricing" className="nexora-link">Lihat paket</Link>
    </nav>
    {billing.isPending && <p role="status">Memuat billing workspace…</p>}
    {billing.isError && <p role="alert">{billing.error.message}</p>}
    {billing.isSuccess && <BillingOverview data={billing.data} {...{ workspaceId, userId, timezone }} />}
  </div>;
}

function BillingOverview({ data, workspaceId, userId, timezone }: { data: Overview; workspaceId: string; userId: string; timezone: string }) {
  const [offerId, setOfferId] = useState('');
  const chosen = data.offers.find(({ id }) => id === offerId) ?? data.offers[0];
  const current = data.current;
  const scheduled = data.periods.find((period) => period.status === 'scheduled');
  const expired = data.periods.find((period) => period.status === 'expired');
  return <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
    <div className="space-y-4">
      <Card>
        <CardHeader title="Periode akses" />
        <CardBody className="space-y-2 text-sm">
          {current ? <PeriodLine period={current} timezone={timezone} /> :
            expired ? <p>Periode akses terakhir berakhir pada {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: timezone }).format(new Date(expired.ends_at))}.</p> :
              <p>Belum ada periode akses aktif.</p>}
          {scheduled && <PeriodLine period={scheduled} timezone={timezone} />}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Penawaran workspace" />
        <CardBody className="space-y-3 text-sm">
          {!chosen ? <p>Belum ada penawaran yang disetujui untuk workspace ini.</p> : <>
            <label className="grid max-w-sm gap-1">Penawaran
              <select className="min-h-10 rounded-md border border-border-input bg-bg-page px-2" value={chosen.id}
                onChange={(event) => setOfferId(event.target.value)}>
                {data.offers.map((offer) => <option key={offer.id} value={offer.id}>{offer.plan_name} · {offer.reference}</option>)}
              </select>
            </label>
            <p>{kinds[chosen.kind]} · {dateRange(chosen.starts_at, chosen.ends_at, timezone)} · {timezone}</p>
            {chosen.approved_price_idr !== null && <p>Harga disetujui <strong>{rupiah.format(chosen.approved_price_idr)}</strong></p>}
            <div className="overflow-x-auto">
              <DataTable className="w-full min-w-[390px] text-start text-sm">
                <thead><tr>
                  <th scope="col" className="p-2 text-start">Satuan</th>
                  <th scope="col" className="p-2 text-end">Batas sekarang</th>
                  <th scope="col" className="p-2 text-end">Batas penawaran</th>
                  <th scope="col" className="p-2 text-end">Di atas batas</th>
                </tr></thead>
                <tbody>{data.usage.map((quota) => {
                  const limit = chosen.limits[quota.unit];
                  const excess = Math.max(0, quota.used + quota.reserved - limit);
                  return <tr key={quota.unit} className="border-t border-separator">
                    <th scope="row" className="p-2 text-start font-normal">{billingUnits[quota.unit]}</th>
                    <td className="p-2 text-end tabular-nums">{quota.capacity === null ? '—' : billingNumber.format(quota.capacity)}</td>
                    <td className="p-2 text-end tabular-nums">{billingNumber.format(limit)}</td>
                    <td className="p-2 text-end tabular-nums">{excess ? billingNumber.format(excess) : '—'}</td>
                  </tr>;
                })}</tbody>
              </DataTable>
            </div>
            {data.usage.some((q) => q.used + q.reserved > chosen.limits[q.unit]) &&
              <p className="text-text-secondary">Sesuaikan pemakaian di atas batas sebelum memakai kapasitas penawaran ini.</p>}
            {chosen.kind === 'subscription' && <StartCheckout key={chosen.id} {...{ workspaceId, userId }} offerId={chosen.id}
              enabled={data.checkout_available ?? false} active={data.invoices?.find((invoice) => invoice.offer_id === chosen.id)} />}
          </>}
        </CardBody>
      </Card>
      <BillingPayments {...{ workspaceId, userId, timezone }} enabled={data.checkout_available ?? false} invoices={data.invoices ?? []} />
      {data.periods.length > 0 && <Card>
        <CardHeader title="Riwayat periode" />
        <CardBody>
          <ul className="divide-y divide-separator">{data.periods.map((period) => <li className="py-2 text-sm" key={period.offer_id}>
            <PeriodLine period={period} timezone={timezone} />
          </li>)}</ul>
        </CardBody>
      </Card>}
    </div>
    <aside aria-label="Pemakaian workspace">
      <Card>
        <CardHeader title="Pemakaian dan kuota" subtitle={`Periode analisis ${data.month.slice(0, 7)}`} />
        <CardBody>
          <dl className="space-y-3">{data.usage.map((quota) => <div key={quota.unit} className="text-sm">
            <div className="flex justify-between gap-2">
              <dt>{billingUnits[quota.unit]}</dt>
              <dd className="text-end tabular-nums">{billingNumber.format(quota.used)}
                {quota.capacity !== null ? ` / ${billingNumber.format(quota.capacity)}` : ' terpakai'}
              </dd>
            </div>
            {quota.capacity !== null && quota.capacity > 0 && <progress className="h-2 w-full accent-accent-solid"
              aria-label={`Pemakaian ${billingUnits[quota.unit]}`} max={quota.capacity} value={quota.used + quota.reserved} />}
            {quota.reserved > 0 && <p className="text-xs text-text-muted">{billingNumber.format(quota.reserved)} dicadangkan</p>}
          </div>)}</dl>
        </CardBody>
      </Card>
    </aside>
  </div>;
}

function PeriodLine({ period, timezone }: { period: components['schemas']['BillingPeriod']; timezone: string }) {
  return <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
    <span className="font-medium">{period.plan_name} · {kinds[period.kind]}</span>
    <Badge tone={period.status === 'active' ? 'positive' : 'neutral'}>{periodTitles[period.status]}</Badge>
    <span className="text-text-secondary">{dateRange(period.starts_at, period.ends_at, timezone)} · {period.reference}</span>
  </div>;
}
