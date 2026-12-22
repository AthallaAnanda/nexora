import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { AnalysisRunQuota, explainAnalysisRunError } from './analysisRunQuota';

type Directory = components['schemas']['AnalysisDirectory'];
type Run = components['schemas']['AnalysisRunSummary'];
type Period = components['schemas']['AnalysisRelativePeriod'];
type Request = components['schemas']['AnalysisRequest'];
const field = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const numeric = new Intl.NumberFormat('id-ID');
const periods: Record<Period, string> = { '7d': '7 hari terakhir', '28d': '28 hari terakhir', '90d': '90 hari terakhir' };
const statuses = { queued: 'Dalam antrean', running: 'Berjalan', completed: 'Selesai', failed: 'Gagal', cancelled: 'Dibatalkan' };
const failures: Record<string, string> = {
  aggregation_failed: 'Perhitungan gagal. Ulangi dengan snapshot yang sama.',
  inputs_unavailable: 'Sebagian bukti sumber tidak tersedia untuk perhitungan ini.',
  actor_access_revoked: 'Izin pengaju run sudah berubah.',
};

export function AnalysisRunControls({ workspaceId, userId, scope, directory, canManage }: {
  workspaceId: string; userId: string; scope: Run['scope']; directory?: Directory; canManage: boolean;
}) {
  const cache = useQueryClient();
  const [, setParams] = useSearchParams();
  const [showRequest, setShowRequest] = useState(false);
  const [preset, setPreset] = useState<Period | 'custom'>('28d');
  const [custom, setCustom] = useState({ from: '', through: '' });
  const [validation, setValidation] = useState('');
  const lastRequest = useRef<{ key: string; id: string } | null>(null);
  const key = ['auth', 'analysis', userId, workspaceId];
  const rangeKey = [...key, 'analysis-period', preset];
  const runs = directory?.runs.filter((run) => run.scope === scope) ?? [];
  const range = useQuery({
    queryKey: rangeKey,
    enabled: showRequest && preset !== 'custom',
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/period', {
        params: { path: { workspaceId }, query: { period: preset as Period } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Tanggal efektif belum dapat dimuat.');
      return data;
    },
    refetchInterval: 15_000, gcTime: 0, retry: false,
  });
  const start = useMutation({
    mutationFn: async (configuration: Omit<Request, 'id'>) => {
      const requestKey = JSON.stringify(configuration);
      if (lastRequest.current?.key !== requestKey) lastRequest.current = { key: requestKey, id: crypto.randomUUID() };
      const request: Request = { ...configuration, id: lastRequest.current.id };
      const { data, error, response } = await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs', {
        params: { path: { workspaceId } }, body: request,
      });
      if (!data) {
        if (response.status === 409) void cache.invalidateQueries({ queryKey: key });
        throw new Error(explainAnalysisRunError(error, response.status === 422 ? 'Perpendek periode. Jumlah data melebihi batas run.' : 'Run belum dapat diajukan.'));
      }
      return data;
    },
    onSuccess: async () => {
      lastRequest.current = null;
      setShowRequest(false);
      await cache.invalidateQueries({ queryKey: key });
    },
  });
  const update = useMutation({
    mutationFn: async ({ run, action }: { run: Run; action: 'cancel' | 'retry' }) => {
      const path = { workspaceId, runId: run.id };
      const execution = run.execution ?? 1;
      const result = action === 'cancel'
        ? await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs/{runId}/cancel', { params: { path, query: { execution } } })
        : await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs/{runId}/retry', { params: { path }, body: { execution } });
      if (!result.data) {
        if (result.response.status === 409) void cache.invalidateQueries({ queryKey: key });
        throw new Error(explainAnalysisRunError(result.error, 'Status run belum dapat diubah.'));
      }
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: key }),
  });
  const from = preset === 'custom' ? custom.from : range.data?.from_date;
  const through = preset === 'custom' ? custom.through : range.data?.through_date;
  if (!canManage && runs.length === 0 && !directory?.quota) return null;

  return <Card>
    <CardHeader title="Job analisis" actions={canManage && <Button size="sm" onClick={() => setShowRequest(!showRequest)}>
      {showRequest ? 'Tutup formulir' : 'Buat run baru'}
    </Button>} />
    <CardBody className="space-y-3">
      {directory?.quota && <AnalysisRunQuota quota={directory.quota} />}
      {showRequest && <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        if (!from || !through || through < from || (preset !== 'custom' && range.isError)) {
          setValidation('Isi kedua tanggal efektif dalam urutan yang benar.');
          return;
        }
        setValidation('');
        start.mutate({ scope, from_date: from, through_date: through, ...(preset === 'custom' ? {} : { period: preset }) });
      }}>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs"><span>Periode run baru</span>
            <select className={field} value={preset} disabled={start.isPending} onChange={(event) => { setPreset(event.target.value as Period | 'custom'); setValidation(''); start.reset(); }}>
              {Object.entries(periods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              <option value="custom">Tanggal kustom</option>
            </select>
          </label>
          {preset === 'custom' && <>
            <label className="grid gap-1 text-xs">Dari tanggal<input className={field} type="date" required disabled={start.isPending} value={custom.from}
              onChange={(event) => setCustom({ ...custom, from: event.target.value })} /></label>
            <label className="grid gap-1 text-xs">Sampai tanggal<input className={field} type="date" required disabled={start.isPending} min={custom.from} value={custom.through}
              onChange={(event) => setCustom({ ...custom, through: event.target.value })} /></label>
          </>}
          <Button size="sm" type="submit" variant="primary" disabled={start.isPending || !from || !through || (preset !== 'custom' && range.isError)}>Ajukan run</Button>
        </div>
        {preset !== 'custom' && range.isPending && <p role="status" className="text-sm">Memuat tanggal efektif…</p>}
        {preset !== 'custom' && range.isError && <p role="alert" className="text-sm">{range.error.message}</p>}
        {preset !== 'custom' && range.isSuccess && <p className="text-sm">Tanggal efektif {from} – {through} · {range.data.timezone}</p>}
        {validation && <p role="alert" className="text-sm">{validation}</p>}
      </form>}
      {start.isError && <p role="alert" className="text-sm">{start.error.message}</p>}
      {update.isError && <p role="alert" className="text-sm">{update.error.message}</p>}
      {runs.length > 0 && <details open>
        <summary className="cursor-pointer text-sm">Status job dalam cakupan</summary>
        <ul className="mt-2 space-y-2">
          {runs.map((run) => <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-separator p-2 text-sm">
            <div>
              <p>{run.from_date} – {run.through_date} · {statuses[run.status]}</p>
              {run.execution > 1 && <p className="text-xs text-text-muted">Percobaan {numeric.format(run.execution)}</p>}
              {run.failure_code && <p className="text-xs text-text-muted">{failures[run.failure_code] ?? 'Job belum selesai.'}</p>}
            </div>
            {(run.status === 'queued' || run.status === 'running') && canManage &&
              <Button size="sm" disabled={update.isPending} onClick={() => update.mutate({ run, action: 'cancel' })}>Batalkan run</Button>}
            {run.status === 'failed' && canManage && !run.scheduled &&
              <Button size="sm" disabled={update.isPending} onClick={() => update.mutate({ run, action: 'retry' })}>Ulangi run</Button>}
            {run.status === 'completed' && <Button size="sm" onClick={() => setParams((previous) => {
              const next = new URLSearchParams(previous);
              next.set('run', run.id);
              return next;
            })}>Gunakan hasil</Button>}
          </li>)}
        </ul>
      </details>}
    </CardBody>
  </Card>;
}
