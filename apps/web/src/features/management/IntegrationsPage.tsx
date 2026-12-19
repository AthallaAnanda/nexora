import { Link, useSearchParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { INTEGRATIONS, type IntegrationItem } from '@/features/management/mockManagementData';
import { buildScopedPath } from '@/lib/scope';

function tone(s: IntegrationItem['status']) {
  if (s === 'Connected') return 'positive' as const;
  if (s === 'Permission required') return 'warning' as const;
  return 'neutral' as const;
}

export function IntegrationsPage() {
  const [searchParams] = useSearchParams();
  const groups: IntegrationItem['group'][] = ['Social media', 'Marketplaces'];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-text-primary">
            Integrations
          </h1>
          <p className="mt-1 text-[13px] text-text-secondary">
            Periksa ketersediaan sumber dan izin koneksi. Satu integrasi dapat menyediakan beberapa toko.
          </p>
        </div>
        <Badge tone="simulated">Simulated</Badge>
      </div>

      <div className="flex items-center gap-2 rounded-[var(--radius-card)] border border-separator bg-bg-surface px-3.5 py-2 text-[12px] text-text-secondary">
        <Lock className="size-3.5 shrink-0 text-text-primary" strokeWidth={1.5} />
        <span>Hanya Owner yang dapat mengotorisasi koneksi aktual. Editor dan Viewer hanya melihat status.</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-warning-border bg-warning-subtle px-3.5 py-2.5 text-[12px] text-warning-text">
        <span className="tabular-nums">
          Impor terakhir: 212 baris diterima · 3 ditolak · 1 SKU perlu mapping
        </span>
        <Link
          to={buildScopedPath('/products/parfum-bundle-2x10ml?tab=listings', searchParams)}
          className="nexora-link font-medium"
        >
          Fix in Listings
        </Link>
      </div>

      {groups.map((group) => (
        <Card key={group}>
          <CardHeader title={group} />
          <ul className="divide-y divide-separator">
            {INTEGRATIONS.filter((i) => i.group === group).map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-text-primary">{item.name}</p>
                  <p className="text-[12px] text-text-muted">{item.description}</p>
                  {item.storeCount ? (
                    <p className="mt-0.5 tabular-nums text-[11px] text-text-muted">
                      {item.storeCount} store connected
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={tone(item.status)}>{item.status}</Badge>
                  <Button variant="secondary" size="sm" disabled={item.status === 'Pilot evaluation'}>
                    {item.status === 'Connected' ? 'Manage' : 'Request access'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
