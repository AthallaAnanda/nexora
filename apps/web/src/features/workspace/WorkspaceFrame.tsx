import { Boxes, ChevronRight, FileBarChart, House, LayoutDashboard, Lightbulb, MessageCircle, MessageSquareText, Search, Plug, Radar, Settings, Sparkles, Star, Store, Target, TrendingUp, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { components } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { WorkspaceBar, WorkspaceCanvas, WorkspaceRail } from '@/components/layout/WorkspaceChrome';
import { PageTitle } from '@/components/layout/PageHeader';

type Workspace = components['schemas']['Workspace'];

export const workspaceLinks = [
  { view: 'analysis', title: 'Overview', path: '/overview', Icon: LayoutDashboard },
  { view: 'workspace', title: 'Workspace', path: '/', Icon: House },
  { view: 'stores', title: 'Stores', path: '/monitoring/stores', Icon: Store },
  { view: 'products', title: 'Products', path: '/products', Icon: Boxes },
  { view: 'monitoring', title: 'Monitoring', path: '/monitoring', Icon: Radar },
  { view: 'competitors', title: 'Competitors', path: '/competitors', Icon: Target },
  { view: 'voice', title: 'Customer Voice', path: '/voice', Icon: MessageSquareText },
  { view: 'trends', title: 'Market Trends', path: '/trends', Icon: TrendingUp },
  { view: 'audiences', title: 'Audience Insights', path: '/audiences', Icon: Users },
  { view: 'opportunities', title: 'Opportunity Discovery', path: '/opportunities', Icon: Lightbulb },
  { view: 'insights', title: 'AI Insights', path: '/insights', Icon: Sparkles },
  { view: 'discovery', title: 'Customer Discovery', path: '/discovery', Icon: Search },
  { view: 'social', title: 'Social Stream', path: '/streams/social', Icon: MessageCircle },
  { view: 'reviews', title: 'Review Stream', path: '/streams/reviews', Icon: Star },
  { view: 'integrations', title: 'Integrations', path: '/integrations', Icon: Plug },
  { view: 'reports', title: 'Reports', path: '/reports', Icon: FileBarChart },
  { view: 'billing', title: 'Settings', path: '/settings', Icon: Settings },
] as const;

export type WorkspaceView = (typeof workspaceLinks)[number]['view'] | 'benchmark';

export function WorkspaceFrame({ workspace, workspaces, view, title, userName, selectWorkspace, signOut, signingOut, signOutError, children }: {
  workspace: Workspace;
  workspaces: Workspace[];
  title: string;
  view: WorkspaceView;
  children: ReactNode;
  userName: string;
  selectWorkspace: (id: string) => void;
  signOut: () => void;
  signingOut: boolean;
  signOutError: boolean;
}) {
  const [params] = useSearchParams();
  const query = new URLSearchParams({ workspace: workspace.id }).toString();
  const workspaceUrl = `/?${query}`;

  const navigation = workspaceLinks.filter(({ view }) => view !== 'billing' || workspace.role === 'owner').map(({ title: label, path, view: target, Icon }) => {
    const destination = new URLSearchParams(query);
    if (target === 'voice' || target === 'social' || target === 'reviews' || target === 'analysis' || target === 'insights' ||
      (['trends', 'audiences', 'opportunities', 'discovery'].includes(target) && params.get('mode') !== 'business')) {
      for (const key of ['run', 'mode']) {
        const value = params.get(key);
        if (value) destination.set(key, value);
      }
    }
    return <Link key={target} to={`${path}?${destination}`} aria-current={target === view || (target === 'products' && view === 'benchmark') ? 'page' : undefined}
      className="flex min-h-11 items-center gap-1.5 md:min-h-8 rounded-[var(--radius-control)] px-1.5 text-xs md:gap-2.5 md:px-2.5 md:text-sm text-text-secondary hover:bg-bg-sunken hover:text-text-primary focus-visible:outline-2 focus-visible:outline-border-focus aria-[current=page]:bg-bg-nav-active aria-[current=page]:font-medium aria-[current=page]:text-text-primary">
      <Icon aria-hidden="true" className="hidden size-3.5 shrink-0 min-[370px]:block md:size-4" strokeWidth={1.75} />
      {label}
    </Link>;
  });

  return (
    <div className="min-h-screen bg-bg-workspace md:grid md:grid-cols-[var(--workspace-rail-width)_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
      <WorkspaceRail className="md:sticky md:top-0 md:row-span-2 md:h-dvh">
        <div className="flex min-h-[var(--workspace-bar-height)] items-center px-3">
          <Link to={workspaceUrl} className="rounded-[var(--radius-control)] text-sm font-medium focus-visible:outline-2 focus-visible:outline-border-focus">NEXORA</Link>
        </div>
        <div className="mx-2 px-1">
          <label htmlFor="active-workspace" className="block px-1 text-xs text-text-muted">Workspace</label>
          <select
            id="active-workspace"
            value={workspace.id}
            onChange={(event) => selectWorkspace(event.target.value)}
            className="min-h-11 w-full truncate rounded-[var(--radius-control)] bg-bg-workspace px-1 text-sm font-medium hover:bg-bg-sunken focus-visible:outline-2 focus-visible:outline-border-focus md:min-h-8"
          >
            {(workspaces.length ? workspaces : [workspace]).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <nav aria-label="Workspace navigation" className="grid min-w-0 grid-cols-3 gap-0.5 px-2 py-1.5 md:block md:flex-1 md:space-y-0.5 md:overflow-y-auto">
          {navigation}
        </nav>
        <div className="hidden border-t border-separator px-3 py-2 md:block">
          <p className="truncate text-sm font-medium" title={userName}>{userName}</p>
          {view !== 'workspace' && <p className="text-xs capitalize text-text-muted">{workspace.role}</p>}
        </div>
      </WorkspaceRail>

      <WorkspaceBar className="flex min-w-0 justify-between px-3">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-text-secondary">
          <Link to={workspaceUrl} className="truncate hover:text-text-primary hover:underline">{workspace.name}</Link>
          {view !== 'workspace' && <>
            <ChevronRight aria-hidden="true" className="size-3 shrink-0 text-text-muted" />
            <span aria-current="page" className="truncate font-medium text-text-primary">{title}</span>
          </>}
        </nav>
        <Button size="sm" variant="ghost" disabled={signingOut} onClick={signOut}>Sign out</Button>
      </WorkspaceBar>

      <WorkspaceCanvas className="md:min-h-[calc(100dvh-var(--workspace-bar-height)-0.5rem)]">
        <main className="min-w-0 px-3 py-3.5 sm:px-4">
          {signOutError && <p role="alert" className="mb-3 text-sm text-danger-text">Could not sign out. Try again.</p>}
          <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-separator pb-3">
            <PageTitle>{title}</PageTitle>
            {workspace.dataset_mode === 'simulated' && <Badge tone="simulated">Simulated</Badge>}
          </div>
          {children}
        </main>
      </WorkspaceCanvas>
    </div>
  );
}
