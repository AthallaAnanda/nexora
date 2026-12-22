import { useState } from 'react';
import { MessagesSquare, RefreshCw, Search, Store } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { OrderEvidence } from './OrderEvidence';
import { SourceReviewPreview } from './SourceReviewPreview';

type Source = components['schemas']['SourceConnection'];
type Directory = operations['listSourceConnections']['responses'][200]['content']['application/json'];
type Role = components['schemas']['Workspace']['role'];

const platforms: Record<components['schemas']['SourcePlatform'], string> = {
  shopee: 'Shopee',
  tiktok_shop: 'TikTok Shop',
  tokopedia: 'Tokopedia',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  x: 'X',
  youtube: 'YouTube',
};
const marketplacePlatforms: Source['platform'][] = ['shopee', 'tiktok_shop', 'tokopedia'];

const statuses: Record<Source['status'], string> = {
  connected: 'Awaiting first sync',
  queued: 'Sync queued',
  ready: 'Sync complete',
  failed: 'Sync failed',
  disconnected: 'Disconnected',
  configuration_required: 'Configuration required',
};
const failureMessage: Record<string, string> = {
  AUTHORIZATION_REQUIRED: 'Provider authorization expired or was denied.',
  CONFIGURATION_REQUIRED: 'The account binding needs to be configured again.',
  RATE_LIMITED: 'The provider is limiting requests.',
  PROVIDER_UNAVAILABLE: 'The provider could not be reached.',
  PROVIDER_REJECTED: 'The provider rejected the sync request.',
  INVALID_PROVIDER_RESPONSE: 'The provider returned an invalid response.',
  INVALID_CONFIGURATION: 'The provider configuration is invalid.',
  SYNC_PERSISTENCE_FAILED: 'The sync could not save provider records.',
  ORDER_DETAIL_UNAVAILABLE: 'Order details are incomplete. Retry when the provider can return the missing orders.',
  CATALOG_DETAIL_UNAVAILABLE: 'Product or variant details are incomplete. Sync again when the source returns them.',
  CATALOG_CHANNEL_UNAVAILABLE: 'A product has no marketplace status. Check the seller account and listing coverage.',
  ORDER_CHANNEL_UNAVAILABLE: 'An order has no verified marketplace channel. Check the seller account and channel coverage.',
  PAGE_LIMIT_EXCEEDED: 'The sync exceeded its page limit.',
};

export function SourceConnections({ workspaceId, userId, role }: { workspaceId: string; userId: string; role: Role }) {
  const queryClient = useQueryClient();
  const key = ['auth', 'integrations', userId, workspaceId, 'source-connections'];
  const [disconnecting, setDisconnecting] = useState('');
  const [search, setSearch] = useState('');
  const directory = useQuery<Directory>({
    queryKey: key,
    refetchInterval: (query) => query.state.data?.sources.some((source) => source.status === 'queued') ? 2000 : 30000,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/source-connections', {
        params: { path: { workspaceId } }, signal,
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Could not load source connections.');
      return data;
    },
  });
  const change = useMutation({
    mutationFn: async ({ action, profile }: { action: 'connect' | 'disconnect' | 'sync'; profile: string }) => {
      const params = { path: { workspaceId, profile } };
      let response: Response;
      if (action === 'sync') {
        ({ response } = await apiClient.POST('/api/workspaces/{workspaceId}/source-connections/{profile}/sync', { params }));
      } else if (action === 'connect') {
        ({ response } = await apiClient.PUT('/api/workspaces/{workspaceId}/source-connections/{profile}', { params }));
      } else {
        ({ response } = await apiClient.DELETE('/api/workspaces/{workspaceId}/source-connections/{profile}', { params }));
      }
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 409) throw new Error('Connect this source again before syncing.');
      if (!response.ok) throw new Error('Could not update this source connection.');
    },
    onSuccess: () => setDisconnecting(''),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: key }),
  });

  if (directory.isPending || directory.isError || !directory.data) {
    return (
      <Card>
        <CardHeader title="API connections" />
        <CardBody className="space-y-2 text-sm">
          {directory.isError ? (
            <>
              <p role="alert">{directory.error.message}</p>
              <Button onClick={() => void directory.refetch()}>Retry</Button>
            </>
          ) : <p role="status">Loading API connections…</p>}
        </CardBody>
      </Card>
    );
  }

  const { sources, platforms: availablePlatforms } = directory.data;
  const connected = sources.filter((source) => source.active && source.configured && source.status !== 'configuration_required');
  const query = search.trim().toLowerCase();
  const sourcesFor = (platform: Source['platform']) => sources.filter((source) => source.platform === platform &&
    (!query || [platforms[platform], source.profile, ...source.streams].some((name) => name.toLowerCase().includes(query))));
  const matching = availablePlatforms.filter((platform) => !query || platforms[platform].toLowerCase().includes(query) || sourcesFor(platform).length > 0);
  const groups = [
    { name: 'Marketplaces', Icon: Store, items: matching.filter((platform) => marketplacePlatforms.includes(platform)) },
    { name: 'Social media', Icon: MessagesSquare, items: matching.filter((platform) => !marketplacePlatforms.includes(platform)) },
  ];

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-3 divide-x divide-separator overflow-hidden rounded-[var(--radius-card)] border border-border-default bg-bg-page">
        {[
          { label: 'Platforms', value: availablePlatforms.length },
          { label: 'Connected profiles', value: connected.length },
          { label: 'Profiles synced', value: connected.filter((source) => source.synced_at).length },
        ].map(({ label, value }) => (
          <div className="min-w-0 px-3 py-3 sm:px-5 sm:py-4" key={label}>
            <dt className="text-xs leading-4 font-medium text-text-secondary sm:text-sm">{label}</dt>
            <dd className="mt-1 text-[26px] leading-8 font-semibold tracking-tight text-text-primary tabular-nums sm:text-[30px]">{value}</dd>
          </div>
        ))}
      </dl>

      <Card>
        <CardHeader title="API connections" actions={
          <label className="flex min-h-9 w-full items-center gap-2 rounded-[var(--radius-control)] border border-border-default bg-bg-page px-2.5 text-text-muted focus-within:outline-2 focus-within:outline-border-focus sm:w-auto">
            <Search aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
            <span className="sr-only">Search connections</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search connections"
              className="h-8 min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-muted sm:w-44" />
          </label>
        } />
        {matching.length === 0 && <CardBody><p role="status" className="text-sm text-text-secondary">No connections match your search.</p></CardBody>}
        {matching.length > 0 && (
          <div aria-hidden="true" className="hidden grid-cols-[138px_minmax(0,1fr)_148px_202px] gap-3 border-b border-separator bg-bg-surface px-3 py-2 text-xs font-medium text-text-secondary lg:grid">
            <span>Platform</span><span>Profile</span><span>Status</span><span className="text-right">Actions</span>
          </div>
        )}
        <ul aria-label="API connections" className="divide-y divide-separator">
          {groups.filter((group) => group.items.length > 0).map(({ name, Icon, items }) => (
            <li key={name} className="list-none">
              <div className="flex items-center gap-2 border-b border-separator bg-bg-surface px-4 py-2.5 sm:px-5">
                <Icon aria-hidden="true" className="size-4 text-text-secondary" strokeWidth={1.75} />
                <h3 className="text-[13px] font-semibold text-text-primary">{name}</h3>
              </div>
              <ul aria-label={name} className="divide-y divide-separator">
                {items.map((platform) => {
                  const list = sourcesFor(platform);
                  return (
                    <li key={platform} className="grid gap-x-3 gap-y-2 px-3 py-2 sm:grid-cols-[118px_minmax(0,1fr)] lg:grid-cols-[138px_minmax(0,1fr)]">
                      <p className="pt-1.5 text-sm font-semibold text-text-primary">{platforms[platform]}</p>
                      {list.length === 0 ? (
                        <div className="flex min-h-8 items-center sm:justify-end"><Badge>Setup required</Badge></div>
                      ) : (
                        <ul aria-label={`${platforms[platform]} profiles`} className="min-w-0 divide-y divide-separator">
                          {list.map((source) => {
                            const canConnect = source.configured && (!source.active || source.status === 'configuration_required');
                            const canSync = source.active && source.configured && source.status !== 'configuration_required' && source.status !== 'queued';
                            const changingSource = change.isPending && change.variables.profile === source.profile;
                            const failure = source.error_code && (failureMessage[source.error_code] ?? 'The sync needs attention.');
                            return (
                              <li key={source.profile} className="min-w-0 py-2 first:pt-0 last:pb-0">
                                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 lg:grid-cols-[minmax(0,1fr)_148px_202px] lg:gap-3">
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="break-words text-sm font-medium text-text-primary">{source.profile}</p>
                                    {source.streams.length > 0 && <p className="text-xs text-text-secondary">{source.streams.map((stream) => stream.replaceAll('_', ' ')).join(', ')}</p>}
                                    {source.active && source.interval_minutes > 0 && <p className="text-xs text-text-muted">Every {source.interval_minutes} min</p>}
                                  </div>
                                  <div className="space-y-1">
                                    <Badge tone={source.status === 'ready' ? 'positive' : source.status === 'failed' ? 'danger' : source.status === 'configuration_required' ? 'warning' : 'neutral'}>
                                      {statuses[source.status]}
                                    </Badge>
                                    {source.active && source.synced_at && (
                                      <p className="text-xs text-text-secondary">
                                        Synced <time dateTime={source.synced_at}>{new Date(source.synced_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
                                      </p>
                                    )}
                                  </div>
                                  <div className="col-span-2 flex flex-wrap items-center gap-1.5 lg:col-span-1 lg:justify-end">
                                    {role === 'owner' && canConnect && <Button variant="primary" disabled={change.isPending} onClick={() => change.mutate({ action: 'connect', profile: source.profile })}>{source.active ? 'Reconnect' : 'Connect'}</Button>}
                                    {role !== 'viewer' && (canSync || source.status === 'queued') && (
                                      <Button disabled={!canSync || change.isPending} onClick={() => change.mutate({ action: 'sync', profile: source.profile })}>
                                        <RefreshCw aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
                                        {source.status === 'queued' || (changingSource && change.variables.action === 'sync') ? 'Syncing…' : 'Sync now'}
                                      </Button>
                                    )}
                                    {role === 'owner' && source.active && (disconnecting === source.profile ? (
                                      <>
                                        <Button disabled={change.isPending} onClick={() => setDisconnecting('')}>Keep connection</Button>
                                        <Button variant="danger" disabled={change.isPending} onClick={() => change.mutate({ action: 'disconnect', profile: source.profile })}>Confirm disconnect</Button>
                                      </>
                                    ) : <Button variant="ghost" disabled={change.isPending} onClick={() => setDisconnecting(source.profile)}>Disconnect</Button>)}
                                  </div>
                                </div>
                                {failure && <p className="mt-2 text-xs text-text-secondary">{failure}</p>}
                                {change.isError && change.variables.profile === source.profile && <p role="alert" className="mt-2 text-sm text-danger-text">{change.error.message}</p>}
                                {(source.coverage || (source.active && source.synced_at && (source.review_preview || (role === 'owner' && source.order_evidence)))) && (
                                  <div className="mt-2 space-y-1.5">
                                    {source.coverage && (
                                      <details className="text-xs text-text-secondary">
                                        <summary className="w-fit cursor-pointer rounded-[var(--radius-control)] font-medium hover:text-text-primary focus-visible:outline-2 focus-visible:outline-border-focus">Sync coverage</summary>
                                        <ul className="mt-1 space-y-1 border-l border-separator py-1 pl-3">
                                          {source.coverage.map((entry) => (
                                            <li key={entry.stream}>
                                              <p>{entry.stream.replaceAll('_', ' ')} ({entry.record_count.toLocaleString()} synced)</p>
                                              {entry.oldest_source_update && entry.latest_source_update && (
                                                <p>Record updates from {new Date(entry.oldest_source_update).toLocaleString()} through {new Date(entry.latest_source_update).toLocaleString()}</p>
                                              )}
                                            </li>
                                          ))}
                                        </ul>
                                      </details>
                                    )}
                                    {role === 'owner' && source.active && source.order_evidence && source.synced_at && <OrderEvidence workspaceId={workspaceId} profile={source.profile} directoryKey={key} />}
                                    {source.active && source.review_preview && source.synced_at && <SourceReviewPreview workspaceId={workspaceId} profile={source.profile} directoryKey={key} />}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
