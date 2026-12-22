import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

type FirstResponse = components['schemas']['DiscoveryFirstResponse'];
type Scope = { workspaceId: string; userId: string };
const input = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const rate = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });

function formatTime(value: string | null, timezone: string) {
  return value ? new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: timezone,
  }).format(new Date(value)) : 'Waktu belum tersedia';
}

export function FirstResponseDetails({ value, timezone, title = 'Respons manusia pertama' }: {
  value: FirstResponse; timezone: string; title?: string;
}) {
  const fromProvider = value.origin === 'provider_verified';
  const source = fromProvider ? value.source_url : value.reference;
  const link = source && URL.canParse(source) && new URL(source).protocol === 'https:' ? source : undefined;
  const origin = {
    provider_verified: 'Terverifikasi dari provider',
    manual_verified: 'Manual terverifikasi',
    manual_unverified: 'Manual belum terverifikasi',
  }[value.origin];
  return <section aria-label={title} className="space-y-2 border-t border-separator pt-3 text-sm">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="font-medium">{title}</h3>
      <Badge tone={value.origin === 'manual_unverified' ? 'neutral' : 'positive'}>{origin}</Badge>
    </div>
    <dl className="space-y-1 text-xs">
      <div><dt className="inline font-medium">Pertanyaan · </dt><dd className="inline">{formatTime(value.question_at, timezone)}</dd></div>
      <div><dt className="inline font-medium">Dijawab · </dt><dd className="inline">{formatTime(value.answered_at, timezone)}</dd></div>
      {fromProvider && value.provider_account && <div><dt className="inline font-medium">Akun penjawab · </dt>
        <dd className="inline break-words">{value.provider_account}</dd></div>}
      <div><dt className="inline font-medium">{fromProvider ? 'Disinkronkan' : 'Dicatat'} · </dt><dd className="inline">{formatTime(value.recorded_at, timezone)}</dd></div>
      {value.minutes !== null && <div><dt className="inline font-medium">Selang waktu · </dt>
        <dd className="inline">{number.format(value.minutes)} menit{value.answered_within_24h === false && ' · lewat 24 jam'}</dd>
      </div>}
      <div><dt className="inline font-medium">Rujukan · </dt><dd className="inline break-words">
        {link ? <a href={link} target="_blank" rel="noreferrer" className="nexora-link">Buka bukti jawaban</a> : value.reference}
      </dd></div>
    </dl>
  </section>;
}

export function RecordFirstResponse({ workspaceId, userId, taskId, revision, questionAt, timezone, onRecorded }: Scope & {
  taskId: string; revision: number; questionAt: string | null; timezone: string; onRecorded: () => void;
}) {
  const cache = useQueryClient();
  const [reference, setReference] = useState('');
  const [answeredAt, setAnsweredAt] = useState('');
  const [human, setHuman] = useState(false);
  const save = useMutation({
    mutationFn: async () => {
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/assigned-tasks/{taskId}/first-response', {
        params: { path: { workspaceId, taskId } },
        body: { revision, reference: reference.trim(), answered_at: answeredAt ? new Date(answeredAt).toISOString() : null, human: true },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 400 ? 'Waktu jawaban harus di antara waktu pertanyaan dan waktu server.' :
        response.status === 409 ? 'Tugas berubah atau rujukan jawaban sudah digunakan.' : 'Respons belum dapat disimpan.');
    },
    onSuccess: onRecorded,
    onSettled: () => cache.invalidateQueries({ queryKey: ['auth', 'sales-inbox', userId, workspaceId] }),
  });
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return <form className="space-y-2 border-t border-separator pt-3" onSubmit={(event) => {
    event.preventDefault();
    if (reference.trim() && human && !save.isPending) save.mutate();
  }}>
    <h3 className="text-sm font-medium">Catat respons pertama</h3>
    {questionAt && <p className="text-xs text-text-secondary">Pertanyaan masuk {formatTime(questionAt, timezone)} · {timezone}</p>}
    <label className="grid gap-1 text-xs">Rujukan jawaban
      <input className={input} value={reference} onChange={(event) => setReference(event.target.value)} maxLength={300} required
        placeholder="Tautan atau ID balasan pada sumber" />
    </label>
    <label className="grid gap-1 text-xs">Waktu jawaban ({browserTimezone})
      <input className={input} type="datetime-local" value={answeredAt} onChange={(event) => setAnsweredAt(event.target.value)} />
    </label>
    <p className="text-xs text-text-secondary">Kosongkan waktu jika sumber tidak menampilkannya.</p>
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1" checked={human} onChange={(event) => setHuman(event.target.checked)} />
      Jawaban manusia sudah dikirim di sumber asli.
    </label>
    <Button type="submit" disabled={!reference.trim() || !human || save.isPending}>Simpan respons</Button>
    {save.isError && <p role="alert" className="text-sm">{save.error.message}</p>}
  </form>;
}

export function VerifyFirstResponse({ workspaceId, userId, runId, taskId, response }: Scope & {
  runId: string; taskId: string; response: FirstResponse;
}) {
  const cache = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const verify = useMutation({
    mutationFn: async () => {
      const result = await apiClient.POST('/api/workspaces/{workspaceId}/discovery/tasks/{taskId}/verify-response', {
        params: { path: { workspaceId, taskId } }, body: { confirm: true },
      });
      if (result.response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!result.data) throw new Error('Verifikasi belum tersimpan. Periksa waktu dan izin sumber.');
    },
    onSettled: () => cache.invalidateQueries({ queryKey: ['auth', 'analysis', userId, workspaceId, runId] }),
  });
  if (response.origin !== 'manual_unverified') return null;
  if (!response.answered_at || !response.question_at) return <p className="text-xs text-text-secondary">
    Waktu pertanyaan dan jawaban diperlukan untuk memverifikasi selang waktu.
  </p>;
  return <form className="space-y-2" onSubmit={(event) => {
    event.preventDefault();
    if (confirm && !verify.isPending) verify.mutate();
  }}>
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
      Saya sudah memeriksa rujukan dan waktu jawaban di sumber asli.
    </label>
    <Button type="submit" disabled={!confirm || verify.isPending}>Verifikasi respons</Button>
    {verify.isError && <p role="alert" className="text-sm">{verify.error.message}</p>}
  </form>;
}

export function ResponseMetrics({ workspaceId, userId, runId }: Scope & { runId: string }) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const metrics = useQuery({
    enabled: open,
    queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'response-metrics'],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/response-metrics', {
        params: { path: { workspaceId, runId } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Metrik respons belum dapat dimuat.');
      return data;
    },
    retry: false, refetchInterval: 15_000, gcTime: 0,
  });
  if (!open) return <Button onClick={() => setOpen(true)} aria-expanded={false}>Lihat metrik respons</Button>;
  return <Card>
    <CardHeader title="Metrik respons" subtitle="Tugas yang terhubung ke percakapan pada snapshot ini"
      actions={<Button onClick={() => setOpen(false)} aria-expanded={true}>Tutup metrik</Button>} />
    <CardBody>
      {metrics.isPending && <p role="status">Memuat metrik respons…</p>}
      {metrics.isError && <p role="alert">{metrics.error.message}</p>}
      {metrics.isSuccess && <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div><dt className="font-medium">First Response</dt>
          <dd>{metrics.data.median_verified_minutes === null ? 'Belum terukur' : `${number.format(metrics.data.median_verified_minutes)} menit`}</dd>
          <dd className="text-xs text-text-muted">{metrics.data.manual_verified_responses ?? metrics.data.verified_responses} respons manual terverifikasi</dd>
          {metrics.data.provider_verified_responses > 0 && <dd className="text-xs text-text-muted">
            {metrics.data.provider_verified_responses} respons terverifikasi dari provider
          </dd>}
        </div>
        <div><dt className="font-medium">Unanswered 24h</dt>
          <dd>{metrics.data.due_24h > 0
            ? `${metrics.data.unanswered_24h} / ${metrics.data.due_24h} · ${rate.format(metrics.data.unanswered_24h / metrics.data.due_24h)}`
            : 'Belum ada tugas berumur 24 jam'}</dd>
          <dd className="text-xs text-text-muted">Tanpa jawaban terverifikasi pada tenggat</dd>
        </div>
        <div><dt className="font-medium">Cakupan</dt>
          <dd>{metrics.data.linked_tasks} tugas · {metrics.data.unverified_responses} respons belum terverifikasi</dd>
          <dd className="text-xs text-text-muted">{metrics.data.unknown_question_time} tugas tanpa waktu pertanyaan</dd>
        </div>
      </dl>}
    </CardBody>
  </Card>;
}
