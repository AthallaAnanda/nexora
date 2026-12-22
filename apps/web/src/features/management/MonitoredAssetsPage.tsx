import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Lock, Pause, Play } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import {
  INITIAL_ASSETS,
  type AssetTab,
  type MonitoredAsset,
  type RuleStatus,
} from '@/features/management/mockManagementData';

const TABS: { id: AssetTab; label: string }[] = [
  { id: 'keywords', label: 'Keywords' },
  { id: 'hashtags', label: 'Hashtags' },
  { id: 'accounts', label: 'Social accounts' },
  { id: 'stores', label: 'Stores' },
];

function statusTone(s: RuleStatus) {
  if (s === 'Active') return 'positive' as const;
  if (s === 'Invalid rule') return 'danger' as const;
  if (s === 'Running') return 'warning' as const;
  return 'neutral' as const;
}

export function MonitoredAssetsPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [assets, setAssets] = useState<MonitoredAsset[]>(INITIAL_ASSETS);
  const [viewerMode, setViewerMode] = useState<'editor' | 'viewer'>('editor');

  const rawTab = searchParams.get('tab') as AssetTab | null;
  const activeTab: AssetTab =
    location.pathname === '/monitoring/stores'
      ? 'stores'
      : rawTab && TABS.some((t) => t.id === rawTab)
        ? rawTab
        : 'keywords';

  const setTab = (tab: AssetTab) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tab);
        return next;
      },
      { replace: true },
    );

  const toggle = (id: string) =>
    setAssets((prev) =>
      prev.map((a) =>
        a.id === id && a.status !== 'Invalid rule'
          ? { ...a, status: a.status === 'Paused' ? 'Active' : 'Paused' }
          : a,
      ),
    );

  const rows = assets.filter((a) => a.tab === activeTab);
  const readOnly = viewerMode === 'viewer';

  return (
    <div className="space-y-5">
      <PageHeader>
        <div>
          <PageTitle>
            Monitored Assets
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary">
            Atur Keyword, Hashtag, Social account, dan Stores beserta cakupan pemantauan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="simulated">Simulated</Badge>
          <SegmentedControl
            ariaLabel="Role preview"
            value={viewerMode}
            options={[
              { value: 'editor', label: 'Owner / Editor' },
              { value: 'viewer', label: 'Viewer' },
            ]}
            onChange={setViewerMode}
            size="xs"
          />
        </div>
      </PageHeader>

      {readOnly ? (
        <div className="flex items-center gap-2 rounded-[var(--radius-card)] border border-border-default bg-bg-surface px-3.5 py-2 text-[12px] text-text-secondary">
          <Lock className="size-3.5 shrink-0 text-text-primary" strokeWidth={1.5} />
          <span>Viewer hanya dapat membaca cakupan. Aksi jeda/lanjut dinonaktifkan.</span>
        </div>
      ) : null}

      <div className="overflow-x-auto border-b border-separator">
        <div role="tablist" aria-label="Asset types" className="flex items-center gap-5">
          {TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(tab.id)}
                className={[
                  'border-b-2 pb-2.5 text-[13px] whitespace-nowrap cursor-pointer',
                  active
                    ? 'border-accent-solid font-semibold text-accent-text'
                    : 'border-transparent font-medium text-text-secondary hover:text-text-primary',
                ].join(' ')}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <DataTable className="w-full min-w-[760px] border-collapse text-[13px]">
            <thead className="bg-bg-surface text-text-secondary">
              <tr className="h-9 border-b border-separator">
                <th className="px-4 text-start font-medium">Asset</th>
                <th className="px-4 text-start font-medium">Linked target</th>
                <th className="px-4 text-start font-medium">Platforms</th>
                <th className="px-4 text-start font-medium">Rule status</th>
                <th className="px-4 text-start font-medium">Last run</th>
                <th className="px-4 text-end font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-b border-separator last:border-b-0">
                  <td className="px-4 py-3 align-top">
                    <span className="block font-medium text-text-primary">{a.label}</span>
                    {a.note ? <span className="block text-[11px] text-danger-text">{a.note}</span> : null}
                  </td>
                  <td className="px-4 py-3 align-top text-text-secondary">{a.target}</td>
                  <td className="px-4 py-3 align-top text-text-secondary">{a.platforms}</td>
                  <td className="px-4 py-3 align-top">
                    <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                  </td>
                  <td className="px-4 py-3 align-top tabular-nums text-text-muted">{a.lastRun}</td>
                  <td className="px-4 py-3 text-end align-top">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={readOnly || a.status === 'Invalid rule' || a.status === 'Running'}
                      onClick={() => toggle(a.id)}
                    >
                      {a.status === 'Paused' ? (
                        <Play className="size-3.5" strokeWidth={1.5} />
                      ) : (
                        <Pause className="size-3.5" strokeWidth={1.5} />
                      )}
                      <span>{a.status === 'Paused' ? 'Resume' : 'Pause'}</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </Card>
    </div>
  );
}
