import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds, OVERVIEW_EVIDENCE } from '@/features/overview/mockData';
import type { NavItem } from '@/lib/navigation';
import { formatModeLabel, formatPeriodLabel } from '@/lib/scope';

export interface RoutePlaceholderPageProps {
  item: NavItem;
  extraNote?: string;
}

export function RoutePlaceholderPage({ item, extraNote }: RoutePlaceholderPageProps) {
  const { scope, runId, openEvidence, openAskAi } = useShellOverlays();
  const Icon = item.icon;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium text-text-muted">{item.group}</p>
          <h1 className="mt-0.5 flex items-center gap-2 text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-text-primary">
            <Icon className="size-5 text-text-secondary" strokeWidth={1.5} />
            <span>{item.label}</span>
          </h1>
          <p className="mt-1 max-w-[70ch] text-[13px] text-text-secondary text-pretty">{item.task}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={(event) =>
              openEvidence(
                {
                  cardId: `placeholder-${item.id}`,
                  title: `${item.label} · Sample Evidence`,
                  originPage: item.label,
                  runId,
                  denominatorLabel: `${OVERVIEW_EVIDENCE.length} records in demo fixture`,
                  records: getEvidenceByIds(OVERVIEW_EVIDENCE.map((r) => r.id)),
                },
                event.currentTarget,
              )
            }
          >
            View Evidence
          </Button>
          <Button variant="primary" size="sm" onClick={openAskAi}>
            Ask AI
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Module scaffold ready"
          subtitle={`Route ${item.path} · Scope ${formatModeLabel(scope.mode)} · ${formatPeriodLabel(scope.period)} · ${runId}`}
          actions={<Badge tone="simulated">Simulated</Badge>}
        />
        <CardBody className="space-y-3 text-[13px] text-text-secondary">
          <p className="max-w-[70ch] text-pretty">
            Shell navigasi, token Crisp Cool Neutral, filter URL global, Evidence Drawer, dan Ask AI Panel sudah aktif di halaman ini.
          </p>
          {extraNote ? <p className="text-[12px] text-text-muted">{extraNote}</p> : null}
          <p className="text-[12px] text-text-muted">
            Acuan implementasi: <span className="font-mono">docs/NEXORA-PAGE-HIERARCHY.md</span> &amp;{' '}
            <span className="font-mono">docs/DESIGN.md</span>.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
