import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { rupiah } from './billingLabels';

type Invoice = components['schemas']['BillingInvoice'];
type BillingScope = { workspaceId: string; userId: string };
const checkoutStates = {
  queued: 'Menunggu tautan checkout', creating: 'Menyiapkan tautan checkout',
  ready: 'Siap dibayar', unknown: 'Tautan belum terkonfirmasi', expired: 'Checkout kedaluwarsa',
  paid: 'Pembayaran terverifikasi', stopped: 'Checkout dihentikan',
};
const reasons = {
  payment_mismatch: 'Data pembayaran dan invoice berbeda.',
  payment_timing: 'Waktu pembayaran perlu diperiksa.',
  period_conflict: 'Periode bertumpang tindih dengan akses yang sudah tercatat.',
  refund_reported: 'DOKU melaporkan pengembalian dana.',
  multiple_payments: 'Ada pembayaran lain untuk invoice yang sama.',
};

function hostedURL(raw: string | null) {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && url.host === 'sandbox.doku.com' && !url.username && !url.password &&
      url.pathname.startsWith('/checkout-link') && !url.hash) return url.href;
  } catch {
    return undefined;
  }
}

export function StartCheckout({ workspaceId, userId, offerId, enabled, active }: BillingScope & {
  offerId: string; enabled: boolean; active?: Invoice;
}) {
  const cache = useQueryClient();
  const [, setParams] = useSearchParams();
  const open = useMutation({
    mutationFn: async () => {
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/billing/checkout', {
        params: { path: { workspaceId } }, body: { offer_id: offerId },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 409 ? 'Periode ini tidak dapat dibayar melalui checkout.' :
        'Checkout sandbox belum dapat dimulai.');
    },
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['auth', 'billing', userId, workspaceId] });
      setParams((params) => {
        const next = new URLSearchParams(params);
        next.delete('invoice');
        return next;
      }, { replace: true });
    },
  });
  if (!enabled) return <p className="text-xs text-text-muted">Checkout DOKU sandbox belum tersedia untuk workspace ini.</p>;
  if (active && (active.status !== 'open' || (active.checkout_status !== 'expired' && active.checkout_status !== 'stopped'))) return null;
  return <div className="space-y-1">
    <Button variant="primary" disabled={open.isPending} onClick={() => open.mutate()}>
      {active ? 'Buat tautan checkout baru' : 'Siapkan DOKU Checkout'}
    </Button>
    {open.error && <p role="alert">{open.error.message}</p>}
  </div>;
}

export function BillingPayments({ workspaceId, userId, enabled, invoices, timezone }: BillingScope & {
  enabled: boolean; invoices: Invoice[]; timezone: string;
}) {
  const cache = useQueryClient();
  const [params] = useSearchParams();
  const returned = invoices.find((invoice) => invoice.code === params.get('invoice'));
  const sequence = returned ? [returned, ...invoices.filter((invoice) => invoice.id !== returned.id)] : invoices;
  const check = useMutation({
    mutationFn: async (invoiceId: string) => {
      const { response } = await apiClient.POST('/api/workspaces/{workspaceId}/billing/invoices/{invoiceId}/check', {
        params: { path: { workspaceId, invoiceId } },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Pemeriksaan pembayaran belum dapat dijadwalkan.');
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['auth', 'billing', userId, workspaceId] }),
  });
  const format = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
  if (!sequence.length) return null;
  return <Card>
    <CardHeader title="Invoice DOKU sandbox" />
    <CardBody className="space-y-2 text-sm">
      {returned && <p role="status">Kembali dari checkout. Status di bawah mengikuti hasil verifikasi Nexora.</p>}
      <ul className="divide-y divide-separator">{sequence.map((invoice) => {
        const link = invoice.status === 'open' ? hostedURL(invoice.checkout_url) : undefined;
        return <li key={invoice.id} className="space-y-2 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{invoice.code}</p>
            <Badge tone={invoice.status === 'paid' ? 'positive' : 'neutral'}>
              {invoice.status === 'paid' ? 'Terverifikasi' : invoice.status === 'review' ? 'Perlu ditinjau' : 'Terbuka'}
            </Badge>
            <span>{rupiah.format(invoice.amount_idr)}</span>
          </div>
          <p className="text-xs text-text-muted">Periode {format.format(new Date(invoice.starts_at))}
            {' – '}{format.format(new Date(invoice.ends_at))} · {timezone}</p>
          {invoice.review_reason && <p>{reasons[invoice.review_reason]}</p>}
          {invoice.verified_at ? <p>Verifikasi {format.format(new Date(invoice.verified_at))}</p> :
            invoice.checkout_status && <p>{invoice.checkout_status === 'ready' && !link
              ? 'Tautan checkout sudah tidak aktif' : checkoutStates[invoice.checkout_status]}</p>}
          {link && <a className="nexora-link inline-block" href={link} rel="noreferrer">Buka DOKU Checkout</a>}
          {enabled && invoice.status === 'open' && invoice.checkout_status && ['ready', 'unknown', 'creating'].includes(invoice.checkout_status) &&
            <Button className="ms-2" disabled={check.isPending} onClick={() => check.mutate(invoice.id)}>Periksa status</Button>}
          {check.isSuccess && check.variables === invoice.id && <p role="status">Pemeriksaan status diminta.</p>}
          {check.error && check.variables === invoice.id && <p role="alert">{check.error.message}</p>}
        </li>;
      })}</ul>
    </CardBody>
  </Card>;
}
