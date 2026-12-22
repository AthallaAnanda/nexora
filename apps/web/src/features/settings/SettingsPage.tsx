import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, Building2, CheckCircle2, CreditCard, ExternalLink, RefreshCw, Tags, Users, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import {
  BILLING_STATE_COPY,
  INITIAL_MEMBERS,
  INVOICES,
  QUOTA_METERS,
  type BillingState,
  type MemberRole,
  type MemberRow,
} from '@/features/settings/mockSettingsData';
import { formatIdr } from '@/features/products/mockProductsData';

type SettingsTab = 'workspace' | 'brands' | 'members' | 'notifications' | 'billing';

const RAIL: { id: SettingsTab; label: string; Icon: LucideIcon }[] = [
  { id: 'workspace', label: 'Workspace', Icon: Building2 },
  { id: 'brands', label: 'Brands', Icon: Tags },
  { id: 'members', label: 'Members', Icon: Users },
  { id: 'notifications', label: 'Notifications', Icon: Bell },
  { id: 'billing', label: 'Billing', Icon: CreditCard },
];

const BILLING_FLOW: BillingState[] = ['checkout', 'pending', 'open', 'paid', 'review'];

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') as SettingsTab | null;
  const activeTab: SettingsTab = rawTab && RAIL.some((r) => r.id === rawTab) ? rawTab : 'workspace';

  const [members, setMembers] = useState<MemberRow[]>(INITIAL_MEMBERS);
  const [memberFilter, setMemberFilter] = useState<'Active' | 'Invited'>('Active');
  const [storeScope, setStoreScope] = useState({ tokoA: true, tokoB: false });
  const [confirmExecution, setConfirmExecution] = useState(false);
  const [billingState, setBillingState] = useState<BillingState>('checkout');
  const [digest, setDigest] = useState('weekly');
  const [alertsOn, setAlertsOn] = useState(true);

  const setTab = (tab: SettingsTab) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tab);
        return next;
      },
      { replace: true },
    );

  const setRole = (id: string, role: MemberRole) =>
    setMembers((prev) => prev.map((m) => (m.id === id ? { ...m, role } : m)));

  const billing = BILLING_STATE_COPY[billingState];

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Settings
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Atur Workspace, Brands, Members, Notifications, dan Billing.
          </p>
        </div>
        <Badge tone="simulated">Simulated</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-[188px_minmax(0,1fr)] gap-3 items-start">
        {/* Settings rail */}
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible md:border-r md:border-separator md:pr-3">
          {RAIL.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={[
                  'flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-1 text-start text-sm md:min-h-8 transition-colors focus-visible:outline-2 focus-visible:outline-border-focus',
                  active
                    ? 'bg-bg-nav-active font-medium text-text-primary'
                    : 'font-medium text-text-secondary hover:bg-bg-sunken hover:text-text-primary',
                ].join(' ')}
              >
                <item.Icon aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-4">
          {activeTab === 'workspace' ? (
            <Card>
              <CardHeader title="Workspace" subtitle="Batas isolasi data. Semua tabel tenant membawa workspace_id." />
              <CardBody className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                <div>
                  <p className="text-[12px] text-text-muted">Workspace name</p>
                  <p className="mt-0.5 font-medium text-text-primary">Demo Workspace</p>
                </div>
                <div>
                  <p className="text-[12px] text-text-muted">Workspace ID</p>
                  <p className="mt-0.5 font-mono text-[12px] text-text-primary">ws-demo</p>
                </div>
                <div>
                  <p className="text-[12px] text-text-muted">Default timezone</p>
                  <p className="mt-0.5 font-medium text-text-primary">Asia/Jakarta</p>
                </div>
                <div>
                  <p className="text-[12px] text-text-muted">Dataset status</p>
                  <p className="mt-0.5"><Badge tone="simulated">Simulated</Badge></p>
                </div>
              </CardBody>
            </Card>
          ) : null}

          {activeTab === 'brands' ? (
            <Card>
              <CardHeader title="Brands" subtitle="Brand adalah unit analisis bisnis dalam satu workspace." />
              <ul className="divide-y divide-separator">
                <li className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                  <span className="font-medium text-text-primary">Aurora Beauty</span>
                  <Badge tone="positive">Active brand</Badge>
                </li>
              </ul>
              <CardBody className="border-t border-separator text-[12px] text-text-muted">
                Kontrak multi-brand memerlukan aturan atribusi sebelum diaktifkan.
              </CardBody>
            </Card>
          ) : null}

          {activeTab === 'members' ? (
            <>
              <Card>
                <CardHeader
                  title="Members"
                  subtitle="Owner mengatur role. Perubahan berlaku pada request berikutnya."
                  actions={
                    <SegmentedControl
                      ariaLabel="Member state"
                      value={memberFilter}
                      options={[
                        { value: 'Active', label: 'Active' },
                        { value: 'Invited', label: 'Invited' },
                      ]}
                      onChange={setMemberFilter}
                      size="xs"
                    />
                  }
                />
                <ul className="divide-y divide-separator">
                  {members
                    .filter((m) => m.state === memberFilter)
                    .map((m) => (
                      <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-text-primary">
                            {m.name}{' '}
                            {m.salesAdminScope ? <Badge tone="neutral">Sales Admin</Badge> : null}
                          </p>
                          <p className="text-[12px] text-text-muted">{m.email}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {m.state === 'Invited' ? (
                            <>
                              <Badge tone="warning">Pending</Badge>
                              <Button variant="secondary" size="sm">Resend invite</Button>
                            </>
                          ) : null}
                          <select
                            aria-label={`Role for ${m.name}`}
                            value={m.role}
                            onChange={(e) => setRole(m.id, e.target.value as MemberRole)}
                            disabled={m.role === 'Owner'}
                            className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-base sm:text-[13px] text-text-primary disabled:opacity-60"
                          >
                            <option value="Owner">Owner</option>
                            <option value="Editor">Editor</option>
                            <option value="Viewer">Viewer</option>
                          </select>
                        </div>
                      </li>
                    ))}
                </ul>
              </Card>

              <Card>
                <CardHeader
                  title="Sales Admin scoped access"
                  subtitle="Izin tambahan untuk anggota Viewer: hanya tugas yang ditugaskan pada toko dalam cakupannya (CAT-12)."
                />
                <CardBody className="space-y-3 text-[13px]">
                  <p className="text-[12px] font-medium text-text-secondary">Store scope · Rina Wulandari</p>
                  <label className="flex items-center gap-2 text-text-primary">
                    <input
                      type="checkbox"
                      checked={storeScope.tokoA}
                      onChange={(e) => setStoreScope((s) => ({ ...s, tokoA: e.target.checked }))}
                      className="size-3.5 accent-accent-solid"
                    />
                    <span>Toko A · Aurora Official</span>
                  </label>
                  <label className="flex items-center gap-2 text-text-primary">
                    <input
                      type="checkbox"
                      checked={storeScope.tokoB}
                      onChange={(e) => setStoreScope((s) => ({ ...s, tokoB: e.target.checked }))}
                      className="size-3.5 accent-accent-solid"
                    />
                    <span>Toko B · Aurora Beauty</span>
                  </label>
                  <div className="border-t border-separator pt-3">
                    <label className="flex items-center gap-2 text-text-primary">
                      <input
                        type="checkbox"
                        checked={confirmExecution}
                        onChange={(e) => setConfirmExecution(e.target.checked)}
                        className="size-3.5 accent-accent-solid"
                      />
                      <span>Allow confirming execution of assigned listing actions</span>
                    </label>
                    <p className="mt-1 text-[11px] text-text-muted">
                      Diberikan terpisah. Tidak memberi akses ke dashboard umum, katalog internal, ekspor, transaksi, atau tagihan.
                    </p>
                  </div>
                </CardBody>
              </Card>
            </>
          ) : null}

          {activeTab === 'notifications' ? (
            <Card>
              <CardHeader title="Notifications" subtitle="Ringkasan berkala dan peringatan berbasis pemicu." />
              <CardBody className="space-y-4 text-[13px]">
                <div>
                  <label htmlFor="digest" className="mb-1 block text-[12px] font-medium text-text-secondary">
                    Digest schedule
                  </label>
                  <select
                    id="digest"
                    value={digest}
                    onChange={(e) => setDigest(e.target.value)}
                    className="h-9 w-[220px] rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary"
                  >
                    <option value="daily">Daily · 08:00</option>
                    <option value="weekly">Weekly · Monday 08:00</option>
                    <option value="off">Off</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-text-primary">
                  <input
                    type="checkbox"
                    checked={alertsOn}
                    onChange={(e) => setAlertsOn(e.target.checked)}
                    className="size-3.5 accent-accent-solid"
                  />
                  <span>Send trigger alerts (satu peringatan per kejadian)</span>
                </label>
                <p className="text-[12px] text-text-muted">Zona waktu mengikuti workspace: Asia/Jakarta.</p>
              </CardBody>
            </Card>
          ) : null}

          {activeTab === 'billing' ? (
            <>
              <Card>
                <CardHeader
                  title="Current plan · Pilot Pro"
                  subtitle="Kuota direset 20 Jan 2027."
                  actions={<Badge tone="positive">Active</Badge>}
                />
                <CardBody className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {QUOTA_METERS.map((q) => (
                    <div key={q.label}>
                      <div className="flex items-center justify-between text-[12px] text-text-secondary">
                        <span>{q.label}</span>
                        <span className="tabular-nums text-text-primary">{q.used} / {q.total}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-bg-sunken">
                        <div className="h-full rounded-full bg-accent-solid" style={{ width: `${(q.used / q.total) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </CardBody>
              </Card>

              <Card>
                <CardHeader
                  title="Renewal payment · DOKU Checkout"
                  subtitle="Hosted checkout, satu invoice per periode. Tidak ada form kartu di NEXORA."
                  actions={
                    <select
                      aria-label="Preview billing state"
                      value={billingState}
                      onChange={(e) => setBillingState(e.target.value as BillingState)}
                      className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2 text-base sm:text-[12px] text-text-primary"
                    >
                      {BILLING_FLOW.map((s) => (
                        <option key={s} value={s}>
                          Preview: {BILLING_STATE_COPY[s].label}
                        </option>
                      ))}
                    </select>
                  }
                />
                <CardBody className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      tone={billing.tone}
                      icon={billingState === 'paid' ? <CheckCircle2 className="size-3" strokeWidth={1.5} /> : undefined}
                    >
                      {billing.label}
                    </Badge>
                    <span className="text-[14px] font-semibold text-text-primary">{billing.headline}</span>
                  </div>
                  <p className="max-w-[70ch] text-[13px] leading-[1.5] text-text-secondary text-pretty">
                    {billing.detail}
                  </p>
                  <p className="tabular-nums text-[13px] text-text-primary">
                    Amount (from server): <span className="font-semibold">{formatIdr(1490000)}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {billingState === 'checkout' ? (
                      <Button variant="primary" size="sm" onClick={() => setBillingState('pending')}>
                        <ExternalLink className="size-3.5" strokeWidth={1.5} />
                        <span>Open DOKU Checkout</span>
                      </Button>
                    ) : null}
                    {billingState === 'pending' || billingState === 'open' ? (
                      <Button variant="secondary" size="sm" onClick={() => setBillingState('paid')}>
                        <RefreshCw className="size-3.5" strokeWidth={1.5} />
                        <span>Check status</span>
                      </Button>
                    ) : null}
                    {billingState === 'review' ? (
                      <span className="text-[12px] text-text-muted">
                        Hubungi dukungan dengan referensi invoice INV-2026-12-0003.
                      </span>
                    ) : null}
                  </div>
                </CardBody>
              </Card>

              <Card>
                <CardHeader title="Past invoices" />
                <div className="overflow-x-auto">
                  <DataTable className="w-full min-w-[620px] border-collapse text-[13px]">
                    <thead className="bg-bg-surface text-text-secondary">
                      <tr className="h-9 border-b border-separator">
                        <th className="px-4 text-start font-medium">Date</th>
                        <th className="px-4 text-start font-medium">Invoice ID</th>
                        <th className="px-4 text-start font-medium">Plan</th>
                        <th className="px-4 text-end font-medium">Total</th>
                        <th className="px-4 text-start font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {INVOICES.map((inv) => (
                        <tr key={inv.id} className="h-11 border-b border-separator last:border-b-0">
                          <td className="px-4 tabular-nums text-text-secondary">{inv.date}</td>
                          <td className="px-4 font-mono text-[12px] text-text-primary">{inv.invoiceId}</td>
                          <td className="px-4 text-text-secondary">{inv.plan}</td>
                          <td className="px-4 text-end tabular-nums text-text-primary">{formatIdr(inv.totalIdr)}</td>
                          <td className="px-4">
                            <Badge tone={inv.status === 'Paid' ? 'positive' : inv.status === 'Pending' ? 'warning' : 'danger'}>
                              {inv.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                </div>
              </Card>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
