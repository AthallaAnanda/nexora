import { useState } from 'react';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { AnalysisEvidence } from '@/features/analysisRuns/AnalysisEvidence';

export function DecisionEvidence({ workspaceId, userId, run, metric, label }: {
  workspaceId: string; userId: string; run: Pick<components['schemas']['InsightRun'], 'id' | 'timezone'>;
  metric: components['schemas']['DecisionMetric']; label: string;
}) {
  const [proof, setProof] = useState<components['schemas']['DecisionProof']>();
  return <>
    <div className="flex flex-wrap gap-2">
      {metric.evidence && <Button onClick={() => setProof(metric.evidence ?? undefined)}>Bukti {label}</Button>}
      {metric.sample_evidence && <Button onClick={() => setProof(metric.sample_evidence ?? undefined)}>Sampel {label}</Button>}
    </div>
    {proof && <AnalysisEvidence {...{ workspaceId, userId }} runId={run.id} timezone={run.timezone}
      kind={proof.kind} product={proof.product} store={proof.store} aspect={proof.aspect}
      context={{ title: metric.label, period: '', rule: proof.rule, platform: proof.platform,
        exclude_thread: proof.exclude_thread, exclude_thread_platform: proof.exclude_platform,
        benchmark_own: proof.benchmark_own, competitor_product: proof.competitor_product }}
      close={() => setProof(undefined)} />}
  </>;
}
