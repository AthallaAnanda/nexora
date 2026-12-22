import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { AnalysisEvidence } from '@/features/analysisRuns/AnalysisEvidence';
import { ReminderInbox } from '@/features/reminders/ReminderInbox';
import type { ReportScope } from './WorkspaceReports';
import { monitorMetrics, monitorPercent, monitorReasons, monitorTime } from './monitorLabels';

export function MonitorInbox({ workspaceId, userId }: ReportScope) {
  const cache = useQueryClient();
  const [before, setBefore] = useState<string>();
  const [evidence, setEvidence] = useState<{ id: string; sample: boolean }>();
  const [params, setParams] = useSearchParams();
  const selected = params.get('notification') || undefined;
  const path = { workspaceId };
  const queryKey = ['auth', 'monitors', userId, workspaceId, 'notifications'];
  const inbox = useQuery({
    queryKey: [...queryKey, selected, before],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/monitor-notifications', {
        params: { path, query: { notification_id: selected, before: selected ? undefined : before } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Notifikasi belum dapat dimuat.');
      return data;
    },
    gcTime: 0, retry: false, refetchInterval: 15_000,
  });
  const read = useMutation({
    mutationFn: async (notificationId: string) => {
      const { response } = await apiClient.PUT('/api/workspaces/{workspaceId}/monitor-notifications/{notificationId}/read', {
        params: { path: { ...path, notificationId } },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Status baca belum dapat disimpan.');
    },
    onSuccess: () => cache.invalidateQueries({ queryKey }),
  });
  const proof = inbox.isSuccess ? inbox.data.items.find((item) => item.id === evidence?.id && item.status === 'alert') : undefined;
  return <div className="space-y-3">
    {!selected && <ReminderInbox {...{ workspaceId, userId }} />}
    <Card>
      <CardHeader title="Notifikasi pemantauan" />
      <CardBody className="space-y-2 text-sm">
        {selected && <Button onClick={() => setParams((current) => {
          const next = new URLSearchParams(current);
          next.delete('notification');
          return next;
        })}>Semua notifikasi</Button>}
        {inbox.isPending && <p role="status">Memuat notifikasi…</p>}
        {inbox.isError && <p role="alert">{inbox.error.message}</p>}
        {inbox.isSuccess && <>
          {!inbox.data.items.length && <p>{selected ? 'Notifikasi tidak tersedia.' : 'Belum ada notifikasi.'}</p>}
          <ul className="divide-y divide-separator">{inbox.data.items.map((item) => <li key={item.id} className="space-y-2 py-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">{item.name ?? 'Pemantauan'}{!item.read_at && ' · Belum dibaca'}</p>
                <p className="text-xs text-text-muted">{monitorTime(item.created_at)}</p>
              </div>
              {!item.read_at && <Button disabled={read.isPending} onClick={() => read.mutate(item.id)}>Tandai dibaca</Button>}
            </div>
            {item.status === 'unavailable' && <p>Bukti atau izin notifikasi sudah tidak tersedia.</p>}
            {item.status === 'sync_status' && <p>
              {item.reason === 'quota_exceeded' || item.reason === 'snapshot_range_too_large' || item.reason === 'permission_changed' ?
                'Status pemeriksaan' : 'Status sinkronisasi'} · {item.reason && monitorReasons[item.reason]}
            </p>}
            {item.status === 'alert' && item.metric && item.numerator != null && item.denominator && item.threshold_bps != null && <>
              <p>{monitorMetrics[item.metric]} · {item.numerator} / {item.denominator} ({monitorPercent.format(item.numerator / item.denominator)})
                {' · '}Ambang {monitorPercent.format(item.threshold_bps / 10000)}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setEvidence({ id: item.id, sample: false })}>Buka bukti</Button>
                <Button onClick={() => setEvidence({ id: item.id, sample: true })}>Buka sampel</Button>
              </div>
            </>}
          </li>)}</ul>
          {before && <Button onClick={() => setBefore(undefined)}>Notifikasi terbaru</Button>}
          {inbox.data.next && <Button onClick={() => setBefore(inbox.data.next ?? undefined)}>Notifikasi lebih lama</Button>}
        </>}
        {read.error && <p role="alert">{read.error.message}</p>}
        {proof?.run_id && proof.timezone && proof.metric && <AnalysisEvidence
          {...{ workspaceId, userId }} runId={proof.run_id} timezone={proof.timezone} kind="mention" product={proof.product_id}
          aspect={evidence?.sample ? undefined : proof.metric === 'mini_demand_share' ? 'demand-mini' : 'packaging-leak'}
          context={{ platform: proof.platform ?? undefined, period: '', title: monitorMetrics[proof.metric],
            benchmark_own: proof.metric === 'packaging_leak_share' || undefined }}
          close={() => setEvidence(undefined)} />}
      </CardBody>
    </Card>
  </div>;
}
