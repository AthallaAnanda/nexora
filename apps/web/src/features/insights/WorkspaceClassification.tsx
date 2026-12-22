import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { AnalysisEvidence } from '@/features/analysisRuns/AnalysisEvidence';
import { modelLabel } from '@/features/analysisRuns/modelLabels';

type LabelCount = components['schemas']['AnalysisClassification']['counts'][number];
const dimensions = { sentiment: 'Sentimen', topic: 'Topik', aspect: 'Aspek', need: 'Kebutuhan' } as const;
const number = new Intl.NumberFormat('id-ID');
const endpoint = '/api/workspaces/{workspaceId}/analysis-runs/{runId}/classification';
const failureMessages: Record<string, string> = {
  provider_unavailable: 'Provider gagal memproses sampel. Coba lagi untuk melanjutkan dari progres terakhir.',
  inputs_unavailable: 'Izin akses pemilik atau sumber berubah.',
  configuration_unavailable: 'Versi model atau konfigurasi job ini sudah tidak tersedia.',
  processing_failed: 'Hasil belum dapat disimpan. Coba lagi untuk melanjutkan dari progres terakhir.',
};

export function WorkspaceClassification({ workspaceId, userId, runId, timezone, isOwner }: {
  workspaceId: string; userId: string; runId: string; timezone: string; isOwner: boolean;
}) {
  const [acknowledge, setAcknowledge] = useState(false);
  const [evidence, setEvidence] = useState<LabelCount>();
  const cache = useQueryClient();
  const path = { workspaceId, runId };
  const queryKey = ['auth', 'analysis', userId, workspaceId, runId, 'classification'];
  const classification = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET(endpoint, { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Status klasifikasi belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0,
    refetchInterval: ({ state }) => ['queued', 'running'].includes(state.data?.job?.status ?? '') ? 2500 : 15_000,
  });
  const start = useMutation({
    mutationFn: async (execution: number) => {
      const { data, response } = await apiClient.POST(endpoint, {
        params: { path }, body: { execution, acknowledge: true },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 409 ? 'Status atau konfigurasi berubah. Periksa status sebelum mencoba lagi.' :
        'Klasifikasi belum dapat dijalankan.');
    },
    onSuccess: () => setAcknowledge(false),
    onSettled: () => cache.invalidateQueries({ queryKey }),
  });
  const job = classification.data?.job;
  if (classification.isPending || (classification.isSuccess && !classification.data.enabled && !job)) return null;
  const canStart = isOwner && classification.data?.enabled && (!job || job.status === 'failed');
  return <Card>
    <CardHeader title="Klasifikasi konten" subtitle="Sentimen, topik, aspek, dan kebutuhan dari percakapan dan ulasan pada periode run" />
    <CardBody className="space-y-3 text-sm">
      {classification.isError && <p role="alert">{classification.error.message}</p>}
      {job && classification.isSuccess && <>
        <p className="text-xs text-text-muted">{job.model} · {job.prompt_version} · {job.taxonomy_version}</p>
        {(job.status === 'queued' || job.status === 'running') && <p role="status">
          {job.status === 'queued' ? 'Dalam antrean' : 'Sedang diproses'} · {number.format(job.processed)} dari {number.format(job.eligible)}
        </p>}
        {job.status === 'failed' && <p role="status">{failureMessages[job.failure_code ?? ''] ?? 'Klasifikasi gagal.'}</p>}
        {job.status === 'completed' && <>
          <p>{number.format(job.processed)} dari {number.format(job.candidates)} percakapan dan ulasan diproses.
            {job.candidates > job.eligible && ' Teks kosong atau melebihi 4.000 karakter dilewati.'}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(dimensions).map(([dimension, title]) => {
              const rows = classification.data.counts.filter((row) => row.dimension === dimension);
              return <section key={dimension} aria-label={title} className="space-y-1">
                <h3 className="font-medium">{title}</h3>
                {rows.length > 0 ? <ul>
                  {rows.map((row) => <li key={row.label}>
                    <Button size="sm" variant="ghost" onClick={() => setEvidence(row)}>{modelLabel(row.label)} · {number.format(row.records)}</Button>
                  </li>)}
                </ul> : <p className="text-xs text-text-muted">Belum ada label</p>}
              </section>;
            })}
          </div>
        </>}
      </>}
      {canStart && <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        if (acknowledge) start.mutate(job?.execution ?? 0);
      }}>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={acknowledge} onChange={(event) => setAcknowledge(event.target.checked)} className="mt-1" />
          <span>Saya berwenang mengirim teks percakapan dan ulasan dalam run ini ke OpenAI untuk klasifikasi.</span>
        </label>
        <Button type="submit" size="sm" disabled={!acknowledge || start.isPending}>
          {job ? 'Ulangi klasifikasi' : 'Mulai klasifikasi'}
        </Button>
      </form>}
      {classification.isSuccess && !job && !canStart && <p>Klasifikasi dapat dijalankan oleh pemilik workspace.</p>}
      {start.isError && <p role="alert">{start.error.message}</p>}
    </CardBody>
    {evidence && classification.isSuccess && <AnalysisEvidence {...{ workspaceId, userId, runId, timezone }} kind="all"
      aspect={`model-${evidence.dimension}-${evidence.label}`} context={{ title: `${dimensions[evidence.dimension]} · ${modelLabel(evidence.label)}`, period: '' }}
      close={() => setEvidence(undefined)} />}
  </Card>;
}
