import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DecisionEvidence } from './DecisionEvidence';
import { decisionField } from './decisionFields';

type Metric = components['schemas']['DecisionMetric'];
const issues = {
  period: 'Periode memuat hari pelaksanaan parsial, hari sebelum pelaksanaan, atau hari yang masih berjalan.',
  duration: 'Durasi berbeda dari periode baseline.',
  scope: 'Jenis analisis berbeda dari baseline.',
  timezone: 'Zona waktu snapshot berbeda.',
  dataset: 'Mode data berbeda.',
  method: 'Versi metode analisis berbeda.',
  rules: 'Aturan pemantauan berubah.',
  definition: 'Definisi atau angka baseline belum dapat diverifikasi.',
  sample: 'Snapshot tindak lanjut belum memiliki sampel indikator yang dapat diukur.',
  coverage: 'Kanal, sumber, atau toko yang teramati berbeda dari baseline.',
};
const scopes = { market: 'Market Data', business: 'Business Data', combined: 'Both' };
const number = new Intl.NumberFormat('id-ID');
const change = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const percent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 2 });

function metricValue(metric: Metric) {
  if (!metric.denominator) return number.format(metric.numerator);
  return `${number.format(metric.numerator)} / ${number.format(metric.denominator)} (${percent.format(metric.numerator / metric.denominator)})`;
}

export function DecisionEvaluation({ workspaceId, userId, decision, isOwner }: {
  workspaceId: string; userId: string;
  decision: components['schemas']['WorkspaceDecision'] & { execution: components['schemas']['DecisionExecution'] };
  isOwner: boolean;
}) {
  const cache = useQueryClient();
  const [selected, setSelected] = useState('');
  const request = useRef<{ run: string; id: string } | undefined>(undefined);
  const path = { workspaceId, decisionId: decision.id };
  const queryKey = ['auth', 'decisions', userId, workspaceId, 'evaluation', decision.id, decision.revision];
  const list = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/decisions/{decisionId}/evaluations', {
        params: { path }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Evaluasi belum dapat dimuat.');
      return data;
    },
    gcTime: 0, retry: false, refetchInterval: 15_000,
  });
  const run = list.data?.runs.find((candidate) => candidate.id === selected);
  const save = useMutation({
    mutationFn: async (runId: string) => {
      if (request.current?.run !== runId) request.current = { run: runId, id: crypto.randomUUID() };
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/decisions/{decisionId}/evaluations', {
        params: { path }, body: { id: request.current.id, revision: decision.revision, run_id: runId },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (response.status === 409 || response.status === 404) {
        void cache.invalidateQueries({ queryKey: ['auth', 'decisions', userId, workspaceId] });
      }
      if (!data) throw new Error(response.status === 409 ? 'Keputusan berubah. Muat versi terbaru sebelum mengevaluasi.' :
        'Evaluasi belum dapat disimpan. Periksa ketersediaan snapshot dan izin.');
      return data;
    },
    onSuccess: async (result) => {
      if (result.status === 'ready') {
        request.current = undefined;
        await cache.invalidateQueries({ queryKey });
      }
    },
  });
  const latest = list.isSuccess ? list.data.latest : undefined;
  const before = decision.baseline.metric;
  return <Card>
    <CardHeader title="Evaluasi hasil" />
    <CardBody className="space-y-3 text-sm">
      {list.isPending && <p role="status">Memuat evaluasi…</p>}
      {list.isError && <p role="alert">{list.error.message}</p>}
      {latest?.status === 'stale' && <p role="status">Pelaksanaan dikoreksi. Evaluasi perlu dihitung ulang.</p>}
      {latest?.status === 'unavailable' && <p role="status">Bukti snapshot tindak lanjut sudah tidak tersedia.</p>}
      {latest?.status === 'ready' && <div className="space-y-2">
        <p className="font-medium">{latest.metric.label}</p>
        <dl className="grid gap-3 sm:grid-cols-3">
          <div><dt>Baseline</dt><dd className="font-medium">{metricValue(before)}</dd></div>
          <div><dt>Tindak lanjut</dt><dd className="font-medium">{metricValue(latest.metric)}</dd>
            <dd className="text-xs text-text-muted">{latest.run.from_date} – {latest.run.through_date} · {latest.run.timezone}</dd></div>
          <div><dt>Selisih</dt><dd className="font-medium">
            {before.denominator && latest.metric.denominator ?
              `${change.format(100 * (latest.metric.numerator / latest.metric.denominator - before.numerator / before.denominator))} poin persentase` :
              change.format(latest.metric.numerator - before.numerator)}
          </dd></div>
        </dl>
        <DecisionEvidence key={latest.run.id} {...{ workspaceId, userId }} run={latest.run} metric={latest.metric} label="tindak lanjut" />
      </div>}
      {list.isSuccess && !latest && <p>Evaluasi belum tersimpan.</p>}
      {isOwner && list.isSuccess && (list.data.runs.length > 0 ? <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        if (run && !save.isPending) save.mutate(run.id);
      }}>
        <p className="text-xs text-text-muted">Pilih periode mulai {decision.execution.first_full_date} atau sesudahnya dengan durasi yang sama seperti baseline.</p>
        <label className="grid gap-1">Snapshot tindak lanjut
          <select className={decisionField} value={run?.id ?? ''} disabled={save.isPending} onChange={(event) => {
            setSelected(event.target.value);
            save.reset();
          }} required>
            <option value="">Pilih snapshot</option>
            {list.data.runs.map((candidate) => <option key={candidate.id} value={candidate.id}>
              {candidate.from_date} – {candidate.through_date} · {scopes[candidate.scope]} · {candidate.dataset_mode} · {candidate.timezone}
            </option>)}
          </select>
        </label>
        <Button type="submit" disabled={!run || save.isPending}>Evaluasi snapshot</Button>
        {save.error && <p role="alert">{save.error.message}</p>}
        {save.data?.status === 'blocked' && <div role="status">
          <p>Perbandingan belum dapat disimpan.</p>
          <ul className="list-disc space-y-1 pl-5">{save.data.issues.map((issue) => <li key={issue}>{issues[issue]}</li>)}</ul>
        </div>}
      </form> : <p>Belum ada snapshot tindak lanjut. Buat run mulai {decision.execution.first_full_date} atau sesudahnya
        di <Link className="underline" to={`/insights?workspace=${workspaceId}`}>Analysis Library</Link>.</p>)}
    </CardBody>
  </Card>;
}
