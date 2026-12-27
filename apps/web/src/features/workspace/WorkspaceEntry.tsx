import { SalesInbox } from '@/features/discovery/SalesInbox';
import { WorkspaceDiscovery } from '@/features/discovery/WorkspaceDiscovery';
import { WorkspaceCustomerVoice } from '@/features/analysisRuns/WorkspaceCustomerVoice';
import { AnalysisStream } from '@/features/streams/AnalysisStream';
import { AnalysisOverview } from '@/features/analysisRuns/AnalysisOverview';
import { WorkspaceMarketTrends } from '@/features/analysisRuns/WorkspaceMarketTrends';
import { WorkspaceBenchmark } from '@/features/analysisRuns/WorkspaceBenchmark';
import { WorkspaceNeeds } from '@/features/analysisRuns/WorkspaceNeeds';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { AcceptWorkspaceInvite, WorkspaceInviteForm } from './WorkspaceInvitations';
import { WorkspaceMembers } from './WorkspaceMembers';
import { MonitoringRules } from '@/features/monitoring/MonitoringRules';
import { CatalogCompetitors } from '@/features/competitors/CatalogCompetitors';
import { CatalogUsage } from '@/features/catalog/CatalogUsage';
import { CatalogProducts } from '@/features/catalog/CatalogProducts';
import { CatalogStores } from '@/features/stores/CatalogStores';
import { WorkspaceIntegrations } from '@/features/integrations/WorkspaceIntegrations';
import { WorkspaceFrame, type WorkspaceView } from './WorkspaceFrame';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Layers } from 'lucide-react';

const loginDestination = 'nexora.loginDestination';
const workspacePreference = (userId: string) => 'nexora.workspace.' + userId;
const WorkspaceInsights = lazy(() => import('@/features/insights/WorkspaceInsights'));
const WorkspaceReports = lazy(() => import('@/features/reports/WorkspaceReports'));
const WorkspaceBilling = lazy(() => import('@/features/billing/WorkspaceBilling'));

export function WorkspaceEntry({ view = 'workspace' }: { view?: WorkspaceView | 'sales-inbox' }) {
  const queryClient = useQueryClient();
  const { productId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const workspaceId = params.get('workspace') ?? '';
  const [name, setName] = useState('');
  const submission = useRef<{ id: string; name: string } | null>(null);

  const session = useQuery({
    queryKey: ['auth', 'session'],
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/auth/session', { signal });
      if (response.status === 401) return null;
      if (!data) throw new Error('Could not check your session.');
      return data;
    },
  });

  const list = useQuery({
    queryKey: ['auth', 'workspaces', session.data?.id],
    enabled: Boolean(session.data) && view !== 'sales-inbox',
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces', { signal });
      if (response.status === 401) {
        queryClient.setQueryData(['auth', 'session'], null);
        return [];
      }
      if (!data) throw new Error('Could not load your workspaces.');
      return data;
    },
  });

  useEffect(() => {
    if (!session.data) return;
    const destination = sessionStorage.getItem(loginDestination);
    if (destination) {
      sessionStorage.removeItem(loginDestination);
      const url = new URL(destination, window.location.origin);
      if (url.origin === window.location.origin && url.pathname + url.search !== location.pathname + location.search) {
        navigate(url.pathname + url.search, { replace: true });
        return;
      }
    }
    if (view === 'sales-inbox' || workspaceId || !list.isSuccess) return;

    const remembered = localStorage.getItem(workspacePreference(session.data.id));
    const actual = list.data.filter((workspace) => workspace.dataset_mode === 'actual');
    const destinationWorkspace = list.data.find(({ id }) => id === remembered)
      ?? (list.data.length === 1 ? list.data[0] : actual.length === 1 ? actual[0] : undefined);
    if (!destinationWorkspace) return;

    const next = new URLSearchParams(location.search);
    next.delete('login');
    next.set('workspace', destinationWorkspace.id);
    navigate({
      pathname: view === 'workspace' ? '/overview' : location.pathname,
      search: next.toString(),
    }, { replace: true });
  }, [navigate, session.data, location.pathname, location.search, view, workspaceId, list.data, list.isSuccess]);

  const active = useQuery({
    queryKey: ['auth', 'workspace', session.data?.id, workspaceId],
    enabled: Boolean(session.data && workspaceId) && view !== 'sales-inbox',
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}', {
        signal,
        params: { path: { workspaceId } },
      });
      if (response.status === 401) queryClient.setQueryData(['auth', 'session'], null);
      if (response.status === 401 || response.status === 404) return null;
      if (!data) throw new Error('Could not load the selected workspace.');
      return data;
    },
  });

  useEffect(() => {
    if (session.data && active.data && !active.isError) {
      localStorage.setItem(workspacePreference(session.data.id), active.data.id);
    }
  }, [active.data, active.isError, session.data]);

  const logout = useMutation({
    mutationFn: async () => {
      const { response } = await apiClient.POST('/api/auth/logout');
      if (!response.ok) throw new Error('Could not sign out.');
    },
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: ['auth'] });
      queryClient.removeQueries({ queryKey: ['auth', 'workspaces'] });
      queryClient.removeQueries({ queryKey: ['auth', 'workspace'] });
      queryClient.removeQueries({ queryKey: ['auth', 'members'] });
      queryClient.removeQueries({ queryKey: ['auth', 'invitations'] });
      queryClient.removeQueries({ queryKey: ['auth', 'stores'] });
      queryClient.removeQueries({ queryKey: ['auth', 'catalog'] });
      queryClient.removeQueries({ queryKey: ['auth', 'analysis'] });
      queryClient.removeQueries({ queryKey: ['auth', 'sales-inbox'] });
      queryClient.removeQueries({ queryKey: ['auth', 'task-notes'] });
      queryClient.removeQueries({ queryKey: ['auth', 'decisions'] });
      queryClient.removeQueries({ queryKey: ['auth', 'reports'] });
      queryClient.removeQueries({ queryKey: ['auth', 'monitors'] });
      queryClient.removeQueries({ queryKey: ['auth', 'reminders'] });
      queryClient.removeQueries({ queryKey: ['auth', 'billing'] });
      queryClient.removeQueries({ queryKey: ['auth', 'monitoring'] });
      queryClient.removeQueries({ queryKey: ['auth', 'integrations'] });
      queryClient.setQueryData(['auth', 'session'], null);
      setParams({}, { replace: true });
    },
  });

  const create = useMutation({
    mutationFn: async (request: { id: string; name: string }) => {
      const { data, response } = await apiClient.POST('/api/workspaces', { body: request });
      if (response.status === 401) {
        queryClient.setQueryData(['auth', 'session'], null);
        throw new Error('Sign in to create a workspace.');
      }
      if (response.status === 400) throw new Error('Enter a workspace name between 1 and 100 characters.');
      if (response.status === 409) throw new Error('This request conflicts with an existing workspace.');
      if (!data) throw new Error('Could not create the workspace. Try again.');
      return data;
    },
    onSuccess: async (workspace) => {
      setName('');
      submission.current = null;
      if (view === 'workspace' || (view === 'analysis' && !productId)) {
        selectWorkspace(workspace.id);
      } else {
        navigate({ pathname: '/overview', search: new URLSearchParams({ workspace: workspace.id }).toString() });
      }
      await queryClient.invalidateQueries({ queryKey: ['auth', 'workspaces', session.data?.id] });
    },
  });

  function selectWorkspace(id: string) {
    if (!id || workspaceId) {
      setParams(id ? { workspace: id } : {});
      return;
    }
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('login');
      next.set('workspace', id);
      return next;
    });
  }

  const workspaceForm = (
    <form
  className="space-y-3"
  onSubmit={(event) => {
    event.preventDefault();
    const normalized = name.trim();
    if (!normalized || create.isPending) return;
    if (submission.current?.name !== normalized) {
      submission.current = { id: crypto.randomUUID(), name: normalized };
    }
    create.mutate(submission.current);
  }}
>
  <label className="flex flex-col gap-2 text-sm font-medium">
    Workspace name
    <input
      value={name}
      maxLength={100}
      required
      disabled={create.isPending}
      onChange={(event) => setName(event.target.value)}
      className="h-10 min-w-0 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus"
    />
  </label>
  <Button type="submit" variant="primary" disabled={!name.trim() || create.isPending || logout.isPending}>
    {create.isPending ? 'Creating…' : 'Create workspace'}
  </Button>
  {create.isError && <p role="alert">{create.error.message}</p>}
</form>
  );

  if (view === 'sales-inbox' && session.data) {
    return <SalesInbox userId={session.data.id} signOut={() => logout.mutate()}
      signingOut={logout.isPending} signOutError={logout.isError} />;
  }

  if (view !== 'sales-inbox' && session.data && active.data) {
    const workspace = active.data;
    const userId = session.data.id;
    const canManage = workspace.role !== 'viewer';
    const titles: Record<WorkspaceView, string> = {
      workspace: workspace.name,
      analysis: productId ? 'Product Detail' : 'Overview',
      stores: 'Stores',
      products: 'Products',
      monitoring: 'Monitoring rules',
      competitors: 'Competitors',
      voice: 'Customer Voice',
      trends: 'Market Trends',
      audiences: 'Audience Insights',
      opportunities: 'Opportunity Discovery',
      insights: 'AI Insights',
      discovery: 'Customer Discovery',
      benchmark: 'Benchmark',
      social: 'Social Stream',
      reviews: 'Review Stream',
      integrations: 'Integrations',
      reports: 'Reports',
      billing: 'Billing',
    };
    const page = {
      workspace: () => (
        <div className="space-y-5">
          <Card>
            <CardHeader title="Workspace settings" />
            <CardBody>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div><dt className="text-xs text-text-muted">Role</dt><dd className="mt-1 text-sm font-medium capitalize">{workspace.role}</dd></div>
                <div><dt className="text-xs text-text-muted">Timezone</dt><dd className="mt-1 text-sm font-medium">{workspace.timezone}</dd></div>
                <div><dt className="text-xs text-text-muted">Data</dt><dd className="mt-1 text-sm font-medium capitalize">{workspace.dataset_mode}</dd></div>
              </dl>
            </CardBody>
          </Card>
          <CatalogUsage key={workspace.id} workspaceId={workspace.id} userId={userId} />
          {workspace.role === 'owner' && (
            <>
              <WorkspaceMembers key={workspace.id} workspaceId={workspace.id} userId={userId} />
              <WorkspaceInviteForm key={`invite-${workspace.id}`} workspaceId={workspace.id} userId={userId} />
            </>
          )}
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader title="New workspace" />
              <CardBody>{workspaceForm}</CardBody>
            </Card>
            <AcceptWorkspaceInvite key={userId} userId={userId} onJoined={selectWorkspace} />
          </div>
        </div>
      ),
      stores: () => <CatalogStores key={workspace.id} workspaceId={workspace.id} userId={userId} canManage={canManage} />,
      analysis: () => <AnalysisOverview key={workspace.id} workspaceId={workspace.id} userId={userId} canManage={canManage} canViewCommerce={workspace.role === 'owner'} timezone={workspace.timezone} />,
      products: () => <div className="space-y-3">
        <Link className="nexora-link text-sm" to={`/overview?workspace=${workspace.id}&view=stores`}>Lihat hasil Products dan By Store</Link>
        <CatalogProducts key={workspace.id} workspaceId={workspace.id} userId={userId} canManage={canManage} />
      </div>,
      monitoring: () => <MonitoringRules key={workspace.id} workspaceId={workspace.id} userId={userId} canManage={canManage} />,
      competitors: () => <CatalogCompetitors key={workspace.id} workspaceId={workspace.id} userId={userId} canManage={canManage} />,
      voice: () => <WorkspaceCustomerVoice key={workspace.id} workspaceId={workspace.id} userId={userId} />,
      trends: () => <WorkspaceMarketTrends key={workspace.id} workspaceId={workspace.id} userId={userId} />,
      audiences: () => <WorkspaceNeeds key={`${workspace.id}/audiences`} workspaceId={workspace.id} userId={userId} canViewCustomers={workspace.role === 'owner'} opportunity={false} />,
      opportunities: () => <WorkspaceNeeds key={`${workspace.id}/opportunities`} workspaceId={workspace.id} userId={userId} canManage={canManage} opportunity />,
      insights: () => <Suspense fallback={<p role="status">Memuat Analysis Library…</p>}>
        <WorkspaceInsights key={workspace.id} workspaceId={workspace.id} userId={userId} canManage={canManage} isOwner={workspace.role === 'owner'} />
      </Suspense>,
      discovery: () => <WorkspaceDiscovery key={workspace.id} workspaceId={workspace.id} userId={userId} canManage={canManage} timezone={workspace.timezone} isOwner={workspace.role === 'owner'} />,
      reports: () => <Suspense fallback={<p role="status">Memuat laporan…</p>}>
        <WorkspaceReports key={workspace.id} workspaceId={workspace.id} userId={userId} role={workspace.role} />
      </Suspense>,
      billing: () => workspace.role === 'owner' ? <Suspense fallback={<p role="status">Memuat billing…</p>}>
        <WorkspaceBilling key={workspace.id} workspaceId={workspace.id} userId={userId} timezone={workspace.timezone} />
      </Suspense> : <p>Billing tersedia untuk Owner workspace.</p>,
      benchmark: () => productId && <WorkspaceBenchmark key={`${workspace.id}/${productId}`} workspaceId={workspace.id} userId={userId} productId={productId} canManage={canManage} />,
      social: () => <AnalysisStream key={workspace.id} workspaceId={workspace.id} userId={userId} kind="mention" />,
      reviews: () => <AnalysisStream key={workspace.id} workspaceId={workspace.id} userId={userId} kind="review" />,
      integrations: () => <WorkspaceIntegrations key={`${userId}:${workspace.id}`} workspaceId={workspace.id} userId={userId} role={workspace.role} />,
    }[view];
    return (
      <WorkspaceFrame workspace={workspace} workspaces={list.data ?? []} view={view} title={titles[view]}
        userName={session.data.display_name || session.data.email} selectWorkspace={selectWorkspace}
        signOut={() => logout.mutate()} signingOut={logout.isPending} signOutError={logout.isError}>
        {page()}
      </WorkspaceFrame>
    );
  }

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex items-center justify-between gap-4 border-b border-separator pb-4">
        <span className="flex items-center gap-2 text-sm font-semibold tracking-wide">
          <span className="grid size-8 place-items-center rounded-[var(--radius-control)] bg-accent-solid text-text-on-accent">
            <Layers aria-hidden="true" className="size-4" strokeWidth={1.75} />
          </span>
          NEXORA
        </span>
        {session.data && (
          <Button onClick={() => logout.mutate()} disabled={logout.isPending || create.isPending}>Sign out</Button>
        )}
      </header>
      {logout.isError && <p role="alert">Could not sign out. Try again.</p>}
      {session.isPending ? (
        <p role="status">Checking your session…</p>
      ) : session.isError ? (
        <div className="space-y-3">
          <p role="alert">Could not check your session.</p>
          <Button onClick={() => void session.refetch()}>Retry</Button>
        </div>
      ) : !session.data ? (
        <Card>
          <CardBody className="space-y-5 p-6 sm:p-8">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">Sign in to NEXORA</h1>
            {params.get('login') === 'retry' && (
              <p role="alert" className="text-sm text-text-secondary">Percobaan masuk tidak bisa dilanjutkan. Klik Sign in untuk memulai lagi.</p>
            )}
            <Button size="md" variant="primary" onClick={() => {
              if (params.get('login') !== 'retry') sessionStorage.setItem(loginDestination, location.pathname + location.search);
              window.location.assign('/api/auth/login');
            }}>Sign in</Button>
            <Link className="nexora-link ms-3 text-sm" to="/pricing">Lihat paket</Link>
          </CardBody>
        </Card>
      ) : (
        <section className="space-y-4">
          <h1 className="text-2xl font-semibold">Workspaces</h1>
          <p className="text-sm text-text-secondary">{session.data.display_name || session.data.email}</p>
          <Link className="nexora-link text-sm" to="/sales-inbox">Sales Admin Inbox</Link>
          {list.isPending ? (
            <p role="status">Loading workspaces…</p>
          ) : list.isError ? (
            <div className="space-y-3">
              <p role="alert">Could not load your workspaces.</p>
              <Button onClick={() => void list.refetch()}>Retry</Button>
            </div>
          ) : list.data.length === 0 ? (
            <p>You have no active workspaces.</p>
          ) : (
            <label className="flex flex-col gap-2 text-sm font-medium">
              Workspace
              <select
                value={list.data.some((item) => item.id === workspaceId) ? workspaceId : ''}
                onChange={(event) => selectWorkspace(event.target.value)}
                className="h-10 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-3 text-base focus-visible:outline-2 focus-visible:outline-border-focus"
              >
                <option value="">Choose a workspace</option>
                {list.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          )}
          {workspaceId && (
            active.isPending ? <p role="status">Checking workspace access…</p> : active.isError ? (
              <div className="space-y-3">
                <p role="alert">Could not load the selected workspace.</p>
                <Button onClick={() => void active.refetch()}>Retry</Button>
              </div>
            ) : <p role="alert">This workspace is unavailable.</p>
          )}
          {(view === 'workspace' || (list.isSuccess && list.data.length === 0)) && (
            <>
              <Card><CardHeader title="New workspace" /><CardBody>{workspaceForm}</CardBody></Card>
              <AcceptWorkspaceInvite key={session.data.id} userId={session.data.id} onJoined={selectWorkspace} />
            </>
          )}
        </section>
      )}
    </main>
  );
}
