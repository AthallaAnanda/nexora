import { useState } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

function statusLabel(status: string) {
  return status.toLowerCase().replaceAll('_', ' ');
}

export function OrderEvidence({ workspaceId, profile, directoryKey }: {
  workspaceId: string;
  profile: string;
  directoryKey: QueryKey;
}) {
  const client = useQueryClient();
  const [draft, setDraft] = useState('');
  const [orderId, setOrderId] = useState('');
  const evidence = useQuery({
    queryKey: [...directoryKey, 'order-evidence', profile, orderId],
    enabled: Boolean(orderId),
    gcTime: 0,
    retry: false,
    refetchInterval: 30_000,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/source-connections/{profile}/order-evidence', {
        params: { path: { workspaceId, profile }, query: { order_id: orderId } }, signal,
      });
      if (response.status === 401) client.setQueryData(['auth', 'session'], null);
      if (response.status === 404) return null;
      if (!data) throw new Error('Could not load order evidence. Try again.');
      return data;
    },
  });

  const order = evidence.isError || evidence.isFetching ? undefined : evidence.data;
  return (
    <details className="w-full border-t border-separator pt-2 text-sm">
      <summary className="w-fit cursor-pointer font-medium">Look up a synced order</summary>
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        const id = draft.trim();
        if (!id) return;
        if (id === orderId) void evidence.refetch();
        else setOrderId(id);
      }}>
        <label className="grid min-w-0 gap-1">
          Marketplace order ID
          <input
            required
            maxLength={300}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setOrderId('');
            }}
            className="min-h-10 min-w-0 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-3 focus-visible:outline-2 focus-visible:outline-border-focus"
          />
        </label>
        <Button type="submit" disabled={!draft.trim() || evidence.isFetching}>Find order</Button>
      </form>
      {orderId && evidence.isFetching && <p role="status" className="mt-2">Checking synced records…</p>}
      {evidence.isError && <p role="alert" className="mt-2 text-danger-text">{evidence.error.message}</p>}
      {order === null && <p role="status" className="mt-2">No accessible synced order matches that ID.</p>}
      {order && (
        <section aria-label="Order evidence" className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="break-all font-medium">Order {order.order_id}</span>
            {order.status && <Badge>{statusLabel(order.status)}</Badge>}
            <span className="text-xs text-text-secondary">Updated {new Date(order.order_updated_at).toLocaleString()}</span>
          </div>
          <ul aria-label="Order items" className="divide-y divide-separator">
            {order.items.map((item, index) => (
              <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2" key={item.line_id ?? index}>
                <span className="break-all font-medium">{item.sku || item.variant_id || item.product_id}</span>
                <span>{item.ordered_quantity} ordered</span>
                <span>{item.net_quantity === null ? 'Net units unavailable' : `${item.net_quantity} net units`}</span>
                {item.status && <Badge>{statusLabel(item.status)}</Badge>}
                {item.gift && <Badge>Gift</Badge>}
              </li>
            ))}
          </ul>
          <div className="space-y-1">
            <h3 className="font-medium">Return and refund cases</h3>
            {order.returns_synced_at ? (
              <p className="text-xs text-text-secondary">Returns last synced {new Date(order.returns_synced_at).toLocaleString()}</p>
            ) : <p className="text-text-secondary">Return data is unavailable for this account.</p>}
            {order.returns_synced_at && order.returns.length === 0 && <p className="text-text-secondary">No matching cases in the synced records.</p>}
            {order.returns_truncated && <p className="text-text-secondary">Showing up to 100 cases.</p>}
            <ul aria-label="Return cases" className="divide-y divide-separator">
              {order.returns.map((entry) => (
                <li key={entry.id} className="space-y-1 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-medium">{entry.id}</span>
                    <Badge>{statusLabel(entry.status)}</Badge>
                    {entry.type && <span>{statusLabel(entry.type)}</span>}
                    {entry.refund_amount !== undefined && <span>Case refund amount {entry.refund_amount} {entry.currency}</span>}
                  </div>
                  {entry.previous_id && <p className="break-all text-xs text-text-secondary">Previous case {entry.previous_id}</p>}
                  {entry.next_id && <p className="break-all text-xs text-text-secondary">Next case {entry.next_id}</p>}
                  {entry.items.map((item, index) => (
                    <p key={index} className="flex flex-wrap gap-x-2 break-all text-xs text-text-secondary">
                      {(item.sku || item.variant_id || item.product_id) && <span>{item.sku || item.variant_id || item.product_id}</span>}
                      {item.order_line_id && <span>Order item {item.order_line_id}</span>}
                      {item.requested_quantity !== undefined && <span>{item.requested_quantity} requested</span>}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </details>
  );
}
