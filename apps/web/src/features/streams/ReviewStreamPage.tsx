import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { StreamActivity } from './StreamActivity';
import { isInStreamPeriod } from './streamDates';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import { REVIEW_STREAM_ROWS } from '@/features/streams/mockStreamsData';

export function ReviewStreamPage() {
  const { openEvidence, runId, scope: { period } } = useShellOverlays();
  const [product, setProduct] = useState('all');
  const [store, setStore] = useState('all');
  const [rating, setRating] = useState('all');

  const products = useMemo(() => Array.from(new Set(REVIEW_STREAM_ROWS.map((r) => r.productName))), []);
  const stores = useMemo(() => Array.from(new Set(REVIEW_STREAM_ROWS.map((r) => r.storeName))), []);

  const rows = REVIEW_STREAM_ROWS.filter(
    (r) =>
      isInStreamPeriod(r.postedAt, period) &&
      (product === 'all' || r.productName === product) &&
      (store === 'all' || r.storeName === store) &&
      (rating === 'all' || r.rating === Number(rating)),
  );

  const distribution = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: rows.filter((r) => r.rating === star).length,
  }));
  const total = rows.length;
  const avg = total ? rows.reduce((s, r) => s + r.rating, 0) / total : null;

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Review Stream
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Periksa review marketplace berdasarkan produk, toko, rating, varian, dan periode.
          </p>
        </div>
        <Badge tone="simulated">Simulated</Badge>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Filter by product" value={product} onChange={(e) => setProduct(e.target.value)} className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary">
          <option value="all">All products</option>
          {products.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select aria-label="Filter by store" value={store} onChange={(e) => setStore(e.target.value)} className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary">
          <option value="all">All stores</option>
          {stores.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select aria-label="Filter by rating" value={rating} onChange={(e) => setRating(e.target.value)} className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary">
          <option value="all">All ratings</option>
          {[5, 4, 3, 2, 1].map((s) => (
            <option key={s} value={s}>{s} stars</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <Card>
          <CardHeader title="Rating distribution" subtitle={`${total} reviews in filter`} />
          <div className="space-y-2 p-4">
            <p className="tabular-nums text-[28px] font-semibold tracking-[-0.02em] text-text-primary">
              {avg !== null ? avg.toFixed(1) : 'Insufficient Data'}
            </p>
            {distribution.map((d) => (
              <div key={d.star} className="flex items-center gap-2 text-[12px]">
                <span className="w-8 tabular-nums text-text-secondary">{d.star}★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg-sunken">
                  <div className="h-full bg-accent-solid" style={{ width: total ? `${(d.count / total) * 100}%` : '0%' }} />
                </div>
                <span className="w-5 text-end tabular-nums text-text-muted">{d.count}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="min-w-0 lg:col-span-2">
          <CardHeader title="Reviews" subtitle={`${total} records`} />
          <StreamActivity rows={rows} />
          <div className="overflow-x-auto">
            <DataTable className="min-w-[630px] text-left">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Product / Store</th>
                  <th scope="col" className="text-right">Rating</th>
                  <th scope="col">Review</th>
                  <th scope="col" className="text-right">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={5} className="text-center text-text-muted">Tidak ada review pada filter ini.</td></tr>}
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap text-text-muted">{r.postedAt}</td>
                    <td>
                      <p className="font-medium">{r.productName}</p>
                      <p className="text-xs text-text-muted">{r.storeName} · {r.variant ?? 'No variant'}</p>
                    </td>
                    <td className="text-right tabular-nums" aria-label={`${r.rating} out of 5 stars`}>{r.rating}★</td>
                    <td>
                      <p>{r.text || 'Rating only · no review text provided.'}</p>
                      <p className="text-xs text-text-muted">{r.reviewer}</p>
                    </td>
                    <td className="text-right">
                      <Button onClick={(event) => openEvidence({
                        cardId: `review-${r.id}`,
                        title: `${r.productName} · ${r.rating}★`,
                        originPage: 'Review Stream',
                        runId,
                        denominatorLabel: `1 review · ${r.storeName}`,
                        records: getEvidenceByIds(r.evidenceIds),
                      }, event.currentTarget)}>View Evidence</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        </Card>
      </div>
    </div>
  );
}
