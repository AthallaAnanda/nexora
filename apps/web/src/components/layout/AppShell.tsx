import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { GlobalFilterBar } from '@/components/layout/GlobalFilterBar';
import { GroupedSidebar } from '@/components/layout/GroupedSidebar';
import { AskAiSidePanel } from '@/components/overlays/AskAiSidePanel';
import { EvidenceDrawer, type EvidenceContext } from '@/components/overlays/EvidenceDrawer';
import { useGlobalScope, type GlobalScope } from '@/lib/scope';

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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

  const brandLabel = scope.brand === 'aurora-beauty' ? 'Aurora Beauty' : scope.brand;
  const workspaceLabel = scope.workspace === 'ws-demo' ? 'Demo Workspace' : scope.workspace;

  return (
    <ShellOverlaysContext.Provider value={{ scope, runId: ACTIVE_RUN_ID, openEvidence, openAskAi }}>
      <div className="flex h-dvh w-full overflow-hidden bg-bg-page text-text-primary">
        {/* Desktop sidebar */}
        <div className="hidden md:flex h-full shrink-0">
          <GroupedSidebar
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            searchParams={searchParams}
            brandLabel={brandLabel}
            workspaceLabel={workspaceLabel}
          />
        </div>

        {/* Mobile sidebar drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <div
              className="fixed inset-0 bg-[var(--color-bg-overlay)]"
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 h-full">
              <GroupedSidebar
                collapsed={false}
                onToggleCollapse={() => undefined}
                searchParams={searchParams}
                brandLabel={brandLabel}
                workspaceLabel={workspaceLabel}
                onMobileClose={() => setMobileMenuOpen(false)}
              />
            </div>
          </div>
        ) : null}

        {/* Main workspace column */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <GlobalFilterBar
            scope={scope}
            onUpdateScope={updateScope}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            askAiOpen={askAiOpen}
            onToggleAskAi={() => setAskAiOpen((v) => !v)}
            runId={ACTIVE_RUN_ID}
          />

          <div className="flex min-h-0 flex-1 overflow-hidden">
            <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain bg-bg-page">
              <div className="mx-auto w-full max-w-[1440px] p-4 md:p-6">
                <Outlet />
              </div>
            </main>

            <AskAiSidePanel
              open={askAiOpen}
              onClose={() => setAskAiOpen(false)}
              scope={scope}
              runId={ACTIVE_RUN_ID}
            />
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
