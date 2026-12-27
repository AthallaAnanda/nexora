import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { FlaskConical, LayoutTemplate } from 'lucide-react';
import { ALL_NAV_ITEMS } from '@/lib/navigation';
import { GlobalFilterBar } from '@/components/layout/GlobalFilterBar';
import { WorkspaceDemoBanner } from '@/components/layout/WorkspaceDemoBanner';
import { GroupedSidebar } from '@/components/layout/GroupedSidebar';
import { AskAiSidePanel } from '@/components/overlays/AskAiSidePanel';
import { EvidenceDrawer, type EvidenceContext } from '@/components/overlays/EvidenceDrawer';
import { buildScopedPath, formatModeLabel, useGlobalScope, type GlobalScope } from '@/lib/scope';

export const ACTIVE_RUN_ID = 'run_20261219_01';

interface ShellOverlaysValue {
  scope: GlobalScope;
  runId: string;
  openEvidence: (context: EvidenceContext, trigger?: HTMLElement | null) => void;
  openAskAi: () => void;
}

const ShellOverlaysContext = createContext<ShellOverlaysValue | null>(null);

export function useShellOverlays(): ShellOverlaysValue {
  const ctx = useContext(ShellOverlaysContext);
  if (!ctx) {
    throw new Error('useShellOverlays must be used inside AppShell');
  }
  return ctx;
}

export function AppShell() {
  const { scope, searchParams, updateScope } = useGlobalScope();
  const { pathname } = useLocation();
  const currentPath = pathname.toLowerCase();
  const currentPage = ALL_NAV_ITEMS.find(({ path }) => currentPath === path || currentPath.startsWith(path + '/'));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const mobileMenuRef = useRef<HTMLDialogElement>(null);
  const [askAiOpen, setAskAiOpen] = useState(false);
  const [evidenceContext, setEvidenceContext] = useState<EvidenceContext | null>(null);
  const evidenceTriggerRef = useRef<HTMLElement | null>(null);

  const openEvidence = useCallback((context: EvidenceContext, trigger?: HTMLElement | null) => {
    evidenceTriggerRef.current = trigger ?? (document.activeElement as HTMLElement | null);
    setEvidenceContext(context);
  }, []);

  const closeEvidence = useCallback(() => {
    setEvidenceContext(null);
  }, []);

  const openAskAi = useCallback(() => {
    setAskAiOpen(true);
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 48rem)');
    const closeOnDesktop = () => {
      if (desktop.matches) mobileMenuRef.current?.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const brandLabel = scope.brand === 'aurora-beauty' ? 'Aurora Beauty' : scope.brand;
  const workspaceLabel = scope.workspace === 'ws-demo' ? 'Demo Workspace' : scope.workspace;

  return (
    <ShellOverlaysContext.Provider value={{ scope, runId: ACTIVE_RUN_ID, openEvidence, openAskAi }}>
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-bg-page text-text-primary [--workspace-bar-height:44px] [--workspace-rail-width:204px] [--demo-nav-active:#f0f0f1] [--demo-nav-count:#e4e4e7]">
        <a href="#workspace-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent-solid focus:px-3 focus:py-2 focus:text-text-on-accent">
          Skip to content
        </a>
        <WorkspaceDemoBanner />

        <div className="flex min-h-0 flex-1 bg-bg-surface">
          <div className="hidden shrink-0 md:flex">
            <GroupedSidebar
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((collapsed) => !collapsed)}
              searchParams={searchParams}
              brandLabel={brandLabel}
              workspaceLabel={workspaceLabel}
            />
          </div>

          <dialog
            ref={mobileMenuRef}
            aria-label="Navigation menu"
            onClick={(event) => {
              if (event.target === event.currentTarget) mobileMenuRef.current?.close();
            }}
            className="fixed inset-y-0 start-0 m-0 h-dvh max-h-none w-[min(19rem,calc(100vw-3rem))] max-w-none overflow-hidden bg-transparent text-text-primary shadow-overlay backdrop:bg-[var(--color-bg-overlay)]"
          >
            <GroupedSidebar
              collapsed={false}
              onToggleCollapse={() => undefined}
              searchParams={searchParams}
              brandLabel={brandLabel}
              workspaceLabel={workspaceLabel}
              onMobileClose={() => mobileMenuRef.current?.close()}
            />
          </dialog>

          <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-bg-page md:my-2 md:me-2 md:rounded-[var(--radius-card)] md:border-[0.5px] md:border-separator md:shadow-raised">
            <GlobalFilterBar
              pageIcon={currentPage?.icon}
              pageLabel={currentPage?.label ?? workspaceLabel}
              scope={scope}
              onUpdateScope={updateScope}
              showScope={currentPage?.path === '/overview'}
              showPeriod={currentPage?.path === '/streams/social' || currentPage?.path === '/streams/reviews'}
              overviewActions={currentPage?.path === '/overview' && (
                <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                  <details className="relative text-xs text-text-secondary">
                    <summary className="list-none flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] px-2 hover:bg-bg-sunken focus-visible:outline-2 focus-visible:outline-border-focus md:min-h-7">
                      <FlaskConical aria-hidden="true" size={14} strokeWidth={1.5} />
                      Data coverage
                    </summary>
                    <div className="absolute start-0 top-full z-20 mt-1 w-52 space-y-1 rounded-[var(--radius-card)] border border-separator bg-bg-page p-3 shadow-overlay sm:start-auto sm:end-0 sm:w-64">
                      <p className="font-medium text-text-primary">Simulated · {formatModeLabel(scope.mode)}</p>
                      <p className="font-mono">{ACTIVE_RUN_ID}</p>
                      <p>Serum A dan Parfum Mini 10 ml</p>
                      <p>TikTok synced 12m ago · Shopee synced 18m ago</p>
                      <p>0 missing stores</p>
                    </div>
                  </details>
                  <Link
                    to={buildScopedPath('/insights', searchParams)}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] bg-accent-solid px-2.5 text-xs font-medium text-text-on-accent hover:bg-accent-solid-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus md:min-h-7"
                  >
                    <LayoutTemplate aria-hidden="true" size={14} strokeWidth={1.5} />
                    Analysis library
                  </Link>
                </div>
              )}
              onOpenMobileMenu={() => mobileMenuRef.current?.showModal()}
              askAiOpen={askAiOpen}
              onToggleAskAi={() => setAskAiOpen((open) => !open)}
            />

            <div className="flex min-h-0 flex-1 overflow-hidden">
              <main id="workspace-content" className="min-w-0 flex-1 overflow-y-auto overscroll-contain bg-bg-page">
                <div className="mx-auto w-full max-w-[1440px] px-4 py-4 md:px-6 md:py-6">
                  <Outlet />
                </div>
              </main>

              <AskAiSidePanel
                open={askAiOpen}
                onClose={() => setAskAiOpen(false)}
                runId={ACTIVE_RUN_ID}
              />
            </div>
          </div>
        </div>

        <EvidenceDrawer
          context={evidenceContext}
          onClose={closeEvidence}
          triggerRef={evidenceTriggerRef}
        />
      </div>
    </ShellOverlaysContext.Provider>
  );
}
