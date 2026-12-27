import { Boxes, ChevronRight, FileBarChart, House, LayoutDashboard, Lightbulb, MessageCircle, MessageSquareText, Menu, PanelLeft, Search, X, Plug, Radar, Settings, Sparkles, Star, Store, Target, TrendingUp, Users } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { components } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { WorkspaceBar, WorkspaceRail } from '@/components/layout/WorkspaceChrome';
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
  const { productId } = useParams();
  const activeView = view === 'benchmark' || (view === 'analysis' && productId) ? 'products' : view;
  const query = new URLSearchParams({ workspace: workspace.id }).toString();
  const workspaceUrl = `/?${query}`;

  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const menu = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 48rem)');
    const closeOnDesktop = () => {
      if (desktop.matches) menu.current?.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const chromeButton = 'inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken hover:text-text-primary focus-visible:outline-2 focus-visible:outline-border-focus md:size-7';
  const links = workspaceLinks.filter(({ view }) => view !== 'billing' || workspace.role === 'owner');
  const searchKey = search.trim().toLowerCase();

  function sidebar(compact: boolean, mobile: boolean) {
    const visibleLinks = compact ? links : links.filter(({ title }) => title.toLowerCase().includes(searchKey));
    const pickerId = mobile ? 'mobile-workspace' : 'active-workspace';
    return (
      <WorkspaceRail className="h-full overflow-hidden p-2 md:py-0">
        <div className={`flex min-h-[var(--workspace-bar-height)] shrink-0 items-center gap-1 ${compact ? 'flex-col justify-center py-1' : 'justify-between'}`}>
          {!compact && (
            <>
              <label className="sr-only" htmlFor={pickerId}>Workspace</label>
              <select
                id={pickerId}
                value={workspace.id}
                onChange={(event) => { selectWorkspace(event.target.value); menu.current?.close(); }}
                className="min-h-11 min-w-0 flex-1 truncate rounded-[var(--radius-control)] bg-bg-surface px-1.5 text-sm font-semibold text-text-primary hover:bg-bg-sunken focus-visible:outline-2 focus-visible:outline-border-focus md:min-h-8"
              >
                {(workspaces.length ? workspaces : [workspace]).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </>
          )}
          <button
            type="button"
            aria-label={mobile ? 'Close navigation menu' : compact ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={mobile ? undefined : !compact}
            className={chromeButton}
            onClick={() => mobile ? menu.current?.close() : setCollapsed(!compact)}
          >
            {mobile ? <X aria-hidden="true" size={16} /> : <PanelLeft aria-hidden="true" size={15} />}
          </button>
        </div>
        {!compact && (
          <label className="mb-2 mt-1.5 flex min-h-10 shrink-0 items-center gap-2 rounded-[var(--radius-control)] border border-separator bg-bg-page px-2 text-text-muted focus-within:outline-2 focus-within:outline-border-focus md:min-h-7">
            <Search aria-hidden="true" size={15} className="shrink-0" />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
              aria-label="Search workspace navigation" placeholder="Search"
              className="w-full min-w-0 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-muted" />
          </label>
        )}
        <nav aria-label="Workspace navigation" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain py-1">
          {visibleLinks.map(({ title: label, path, view: target, Icon }) => {
            const destination = new URLSearchParams(query);
            if (target === 'voice' || target === 'social' || target === 'reviews' || target === 'analysis' || target === 'insights' ||
              (['trends', 'audiences', 'opportunities', 'discovery'].includes(target) && params.get('mode') !== 'business')) {
              for (const key of ['run', 'mode']) {
                const value = params.get(key);
                if (value) destination.set(key, value);
              }
            }
            const isActive = target === activeView;
            return <Link key={target} to={`${path}?${destination}`} aria-current={isActive ? 'page' : undefined}
              aria-label={compact ? label : undefined} title={compact ? label : undefined}
              onClick={() => { setSearch(''); menu.current?.close(); }}
              className={`flex min-h-11 items-center gap-2.5 rounded-[var(--radius-control)] text-[13px] text-text-secondary hover:bg-bg-sunken hover:text-text-primary focus-visible:outline-2 focus-visible:outline-border-focus md:min-h-7 ${compact ? 'justify-center' : 'px-2'}`}>
              <Icon aria-hidden="true" size={15} strokeWidth={1.5} className="shrink-0" />
              {!compact && label}
            </Link>;
          })}
          {!visibleLinks.length && <p role="status" className="px-2 py-1 text-xs text-text-muted">No matching pages</p>}
        </nav>
        {!compact && <div className="shrink-0 border-t border-separator px-2 py-2">
          <p className="truncate text-sm font-medium" title={userName}>{userName}</p>
          {view !== 'workspace' && <p className="text-xs capitalize text-text-muted">{workspace.role}</p>}
        </div>}
      </WorkspaceRail>
    );
  }

  return (
    <div className="flex h-dvh min-h-0 w-full bg-bg-surface text-text-primary">
      <div className={`hidden shrink-0 py-2 md:block ${collapsed ? 'w-16' : 'w-[var(--workspace-rail-width)]'}`}>
        {sidebar(collapsed, false)}
      </div>
      <dialog ref={menu} aria-label="Navigation menu"
        onClick={(event) => { if (event.target === event.currentTarget) menu.current?.close(); }}
        className="fixed inset-y-0 start-0 m-0 h-dvh max-h-none w-[min(19rem,calc(100vw-3rem))] max-w-none overflow-hidden bg-transparent text-text-primary shadow-overlay backdrop:bg-[var(--color-bg-overlay)]">
        {sidebar(false, true)}
      </dialog>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg-page md:my-2 md:me-2 md:rounded-[var(--radius-card)] md:border-[0.5px] md:border-separator md:shadow-raised">
        <WorkspaceBar className="flex shrink-0 justify-between border-b border-separator px-2 md:px-3">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" className={`${chromeButton} md:hidden`}
              aria-label="Open navigation menu" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}>
              <Menu aria-hidden="true" size={16} />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-text-secondary">
              <Link to={workspaceUrl} className="truncate hover:text-text-primary hover:underline">{workspace.name}</Link>
              {view !== 'workspace' && <>
                <ChevronRight aria-hidden="true" className="size-3 shrink-0 text-text-muted" />
                <span aria-current="page" className="truncate font-medium text-text-primary">{title}</span>
              </>}
            </nav>
          </div>
          <Button size="sm" variant="ghost" disabled={signingOut} onClick={signOut}>Sign out</Button>
        </WorkspaceBar>

        <main className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain px-4 py-4 md:px-6 md:py-6">
          {signOutError && <p role="alert" className="mb-3 text-sm text-danger-text">Could not sign out. Try again.</p>}
          <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-separator pb-3">
            <PageTitle>{title}</PageTitle>
            {workspace.dataset_mode === 'simulated' && <Badge tone="simulated">Simulated</Badge>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
