import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { AnalysisRunSelection } from '@/features/analysisRuns/AnalysisRunSelection';
import { FirstResponseDetails, ResponseMetrics, VerifyFirstResponse } from './DiscoveryResponses';
import { DiscoveryNoteMentions, DiscoveryTaskNotes } from './DiscoveryTaskNotes';
import { DiscoverySemanticIndex } from './DiscoverySemanticIndex';
import { DiscoveryAssignment } from './DiscoveryAssignment';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

type Scope = { workspaceId: string; userId: string };
type Filters = components['schemas']['DiscoveryResults']['filters'];
type Search = NonNullable<operations['searchDiscovery']['parameters']['query']>;
type Record = components['schemas']['DiscoveryResults']['result']['records'][number];

const input = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';
const intents = {
  service: 'Layanan pesanan',
  purchase: 'Niat beli',
  consideration: 'Pertimbangan',
  promotion: 'Promosi',
  inactive: 'Selesai atau batal',
} as const;
const platforms = { x: 'X', tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };
const numeric = new Intl.NumberFormat('id-ID');

export function WorkspaceDiscovery({ workspaceId, userId, timezone, canManage, isOwner }: Scope & { timezone: string; canManage: boolean; isOwner: boolean }) {
  return <div className="space-y-3">
    {canManage && <DiscoveryNoteMentions {...{ workspaceId, userId, timezone }} />}
    <AnalysisRunSelection {...{ workspaceId, userId }} allowedScopes={['combined', 'market']} showProductFilter={false}>
      {(runId) => <DiscoverySearch key={runId} {...{ workspaceId, userId, runId, canManage, isOwner }} />}
    </AnalysisRunSelection>
  </div>;
}

function DiscoverySearch({ workspaceId, userId, runId, canManage, isOwner }: Scope & { runId: string; canManage: boolean; isOwner: boolean }) {
  const cache = useQueryClient();
  const [question, setQuestion] = useState('');
  const [request, setRequest] = useState<Search>({});
  const [selected, setSelected] = useState<number>();
  const results = useQuery({
    queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'discovery', request],
    queryFn: async ({ signal }) => {
      const { response, data } = await apiClient.GET('/api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery', {
        params: { path: { workspaceId, runId }, query: request }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Snapshot atau izin sumber sudah tidak tersedia.' :
        response.status === 400 ? 'Periksa istilah dan rentang tanggal pencarian.' : 'Percakapan belum dapat dimuat.');
      return data;
    },
    gcTime: 0, retry: false, refetchInterval: 15_000,
  });

  const response = results.isSuccess ? results.data : undefined;
  const { records = [], run, total = 0 } = response?.result ?? {};
  const active = records.find((record) => record.id === selected) ?? records[0];
  const page = request.page ?? 1;
  const manual = active?.manual_response ?? (active?.first_response?.origin === 'manual_unverified' ? active.first_response : undefined);

  function submit(next: Search) {
    setSelected(undefined);
    setRequest(next);
  }

  return <div className="space-y-3">
    <Card>
      <CardBody className="space-y-3">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          submit({ q: question.trim(), matching: request.matching });
        }}>
          <label className="grid min-w-48 flex-1 gap-1 text-sm">
            Cari pertanyaan pelanggan
            <input className={input} value={question} maxLength={160} onChange={(event) => setQuestion(event.target.value)}
              placeholder="sunscreen mini minggu ini kecuali giveaway" />
          </label>
          <Button type="submit" variant="primary">Cari</Button>
        </form>
        {response && <DiscoveryFilters key={JSON.stringify(response.filters)} filters={response.filters}
          submit={(filters) => submit(filters)} />}
        {response?.semantic_status === 'index_unavailable' && <p role="status" className="text-sm">Indeks semantik belum siap. Hasil memakai kata kunci dan alias.</p>}
        {response?.semantic_status === 'provider_unavailable' && <p role="status" className="text-sm">Provider embedding tidak merespons. Hasil memakai kata kunci dan alias.</p>}
        {response?.semantic_status === 'available' && <Button size="sm"
          onClick={() => submit({ ...response.filters, matching: 'keyword' })}>Bandingkan dengan kata kunci</Button>}
        {run && <p className="text-xs text-text-muted">Snapshot {run.from_date} – {run.through_date} · {run.timezone}</p>}
        {results.isPending && <p role="status" className="text-sm">Memuat percakapan…</p>}
        {results.isError && <p role="alert" className="text-sm">{results.error.message}</p>}
      </CardBody>
    </Card>
    {response && <DiscoverySemanticIndex {...{ workspaceId, userId, runId, isOwner }} />}
    {response && <ResponseMetrics {...{ workspaceId, userId, runId }} />}
    {response && <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,.85fr)]">
      <Card>
        <CardHeader title="Hasil pencarian" subtitle={`${numeric.format(total)} percakapan`} />
        {records.length ? <ul className="max-h-[36rem] divide-y divide-separator overflow-y-auto">
          {records.map((record) => <li key={record.id}>
            <button type="button" aria-pressed={active?.id === record.id} onClick={() => setSelected(record.id)}
              className="w-full space-y-1 px-3 py-2 text-left hover:bg-bg-sunken aria-pressed:bg-bg-nav-active">
              <span className="block text-xs font-medium">{intents[record.intent]} · {platforms[record.platform as keyof typeof platforms] ?? record.platform}</span>
              <span className="line-clamp-2 break-words text-sm">{record.body}</span>
              <span className="block text-xs text-text-muted">{record.happened_on}</span>
            </button>
          </li>)}
        </ul> : <CardBody><p className="text-sm">Tidak ada percakapan yang cocok.</p></CardBody>}
        {total > 20 && <CardBody className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={page <= 1} onClick={() => submit({ ...request, page: page - 1 })}>Sebelumnya</Button>
          <Button size="sm" disabled={page * 20 >= total || page >= 500} onClick={() => submit({ ...request, page: page + 1 })}>Berikutnya</Button>
        </CardBody>}
      </Card>
      {active && <ConversationDetails record={active}>
        <DiscoveryAssignment key={active.id} {...{ workspaceId, userId, runId, canManage }} evidenceId={active.id}
          evidenceStoreId={active.evidence_store_id ?? null} assignment={active.assignment ?? null} />
        {canManage && active.assignment && run && <DiscoveryTaskNotes key={active.assignment.id}
          {...{ workspaceId, userId }} timezone={run.timezone} taskId={active.assignment.id} />}
        {active.first_response && run && <FirstResponseDetails value={active.first_response} timezone={run.timezone} />}
        {manual && run && active.first_response?.origin === 'provider_verified' &&
          <FirstResponseDetails value={manual} timezone={run.timezone} title="Catatan respons manual" />}
        {manual && active.assignment && canManage && <VerifyFirstResponse key={active.assignment.id}
          {...{ workspaceId, userId, runId }} taskId={active.assignment.id} response={manual} />}
        {canManage && <IntentReview key={active.id} {...{ workspaceId, userId, runId }} record={active} />}
      </ConversationDetails>}
    </div>}
  </div>;
}

function DiscoveryFilters({ filters, submit }: { filters: Filters; submit: (filters: Filters) => void }) {
  const [draft, setDraft] = useState(filters);
  function edit<Key extends keyof Filters>(key: Key, value: Filters[Key]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return <form className="space-y-2 border-t border-separator pt-3" onSubmit={(event) => {
    event.preventDefault();
    submit(draft);
  }}>
    <h2 className="text-sm font-medium">Interpretasi pencarian</h2>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid gap-1 text-xs lg:col-span-2">Istilah
        <input className={input} value={draft.terms} maxLength={160} onChange={(event) => edit('terms', event.target.value)} />
      </label>
      <label className="grid gap-1 text-xs lg:col-span-2">Kecualikan frasa
        <input className={input} value={draft.exclude} maxLength={160} onChange={(event) => edit('exclude', event.target.value)} />
      </label>
      <label className="grid gap-1 text-xs">Dari tanggal
        <input type="date" className={input} value={draft.from} max={draft.through || undefined} onChange={(event) => edit('from', event.target.value)} />
      </label>
      <label className="grid gap-1 text-xs">Sampai tanggal
        <input type="date" className={input} value={draft.through} min={draft.from || undefined} onChange={(event) => edit('through', event.target.value)} />
      </label>
      <label className="grid gap-1 text-xs">Kanal
        <select className={input} value={draft.platform} onChange={(event) => edit('platform', event.target.value as Filters['platform'])}>
          <option value="">Semua kanal</option>
          {Object.entries(platforms).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs">Buying Intent
        <select className={input} value={draft.intent} onChange={(event) => {
          const intent = event.target.value as Filters['intent'];
          setDraft((current) => ({ ...current, intent, include_inactive: current.include_inactive || intent === 'promotion' || intent === 'inactive' }));
        }}>
          <option value="">Semua kategori</option>
          {Object.entries(intents).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs">Assignment Status
        <select className={input} value={draft.assignment_status ?? ''} onChange={(event) => edit('assignment_status', event.target.value as Filters['assignment_status'])}>
          <option value="">Semua status</option>
          <option value="unassigned">Belum ditugaskan</option>
          <option value="assigned">Ditugaskan</option>
          <option value="needs_reassignment">Perlu dialihkan</option>
          <option value="closed">Selesai</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs">Pencocokan
        <select className={input} value={draft.matching} onChange={(event) => edit('matching', event.target.value as Filters['matching'])}>
          <option value="alias">Kata kunci dan alias</option>
          <option value="keyword">Kata kunci saja</option>
          <option value="hybrid">Kata kunci dan makna</option>
        </select>
      </label>
      <label className="flex items-end gap-2 py-1 text-sm lg:col-span-2">
        <input type="checkbox" checked={draft.include_inactive} onChange={(event) => {
          const checked = event.target.checked;
          setDraft((current) => ({ ...current, include_inactive: checked,
            intent: !checked && ['promotion', 'inactive'].includes(current.intent) ? '' : current.intent }));
        }} />
        Sertakan promosi dan permintaan yang sudah selesai
      </label>
    </div>
    {draft.matching === 'hybrid' && <p className="text-xs text-text-muted">Istilah pencarian dikirim ke OpenAI saat indeks siap.</p>}
    <Button type="submit" size="sm">Terapkan filter</Button>
  </form>;
}

function ConversationDetails({ record, children }: { record: Record; children?: ReactNode }) {
  const source = record.source_url;
  const sourceLink = source && URL.canParse(source) && new URL(source).protocol === 'https:' ? source : undefined;
  return <>
    <Card>
      <CardHeader title="Percakapan" subtitle={record.happened_on} />
      <CardBody className="space-y-3 text-sm">
        <blockquote className="whitespace-pre-wrap break-words">{record.body}</blockquote>
        <div>
          <Badge tone={record.intent === 'service' ? 'warning' : 'neutral'}>{intents[record.intent]}</Badge>
          {record.review_reason ? <p className="mt-1 text-text-secondary">Alasan koreksi · {record.review_reason}</p> :
            record.cue && <p className="mt-1 text-text-secondary">Pemicu klasifikasi “{record.cue}”.</p>}
          {record.matched_by === 'semantic' && <p className="text-text-secondary">Cocok berdasarkan makna teks.</p>}
          {record.matched_by === 'both' && <p className="text-text-secondary">Cocok berdasarkan kata kunci dan makna teks.</p>}
          {!record.quote_match && record.matched_by !== 'semantic' && <p className="text-text-secondary">Istilah juga cocok dengan nama produk terpetakan.</p>}
        </div>
        {sourceLink && <a href={sourceLink} className="nexora-link" target="_blank" rel="noreferrer">Buka sumber asli</a>}
        {children}
      </CardBody>
    </Card>
    <Card>
      <CardHeader title="Kandidat SKU" subtitle={record.product_name ?? undefined} />
      <CardBody>
        {record.candidates.length > 0 ? <ul className="space-y-2 text-sm">
          {record.candidates.map((item) => <li key={JSON.stringify(item)}>
            <p className="break-words font-medium">{item.sku}</p>
            <p className="break-words text-xs text-text-muted">{item.variant_name} · {item.store_name}</p>
          </li>)}
        </ul> : <p className="text-sm text-text-secondary">Belum ada kandidat SKU di snapshot ini.</p>}
      </CardBody>
    </Card>
  </>;
}

function IntentReview({ workspaceId, userId, runId, record }: Scope & { runId: string; record: Record }) {
  const cache = useQueryClient();
  const [intent, setIntent] = useState<Record['intent']>();
  const [reason, setReason] = useState('');
  const [draftRevision, setDraftRevision] = useState<number>();
  const changed = draftRevision !== undefined && draftRevision !== record.intent_revision;
  const review = useMutation({
    mutationFn: async (selected: Record['intent']) => {
      const { response, data } = await apiClient.POST('/api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/{evidenceId}/intent', {
        params: { path: { workspaceId, runId, evidenceId: record.id } },
        body: { intent: selected, reason: reason.trim(), revision: draftRevision ?? record.intent_revision },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 409 ? 'Petugas lain sudah memperbarui klasifikasi. Tinjau hasil terbaru sebelum menyimpan.' :
        'Koreksi belum dapat disimpan.');
    },
    onSuccess: () => { setReason(''); setIntent(undefined); setDraftRevision(undefined); },
    onSettled: () => cache.invalidateQueries({ queryKey: ['auth', 'analysis', userId, workspaceId, runId, 'discovery'] }),
  });
  return <form className="space-y-2 border-t border-separator pt-3" onSubmit={(event) => {
    event.preventDefault();
    if (reason.trim() && !review.isPending && !changed) review.mutate(intent ?? record.intent);
  }}>
    <label className="grid gap-1 text-xs">Koreksi Buying Intent
      <select className={input} value={intent ?? record.intent} onChange={(event) => {
        setDraftRevision((revision) => revision ?? record.intent_revision);
        setIntent(event.target.value as Record['intent']);
      }}>
        {Object.entries(intents).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    <label className="grid gap-1 text-xs">Alasan koreksi
      <input className={input} value={reason} onChange={(event) => {
        setDraftRevision((revision) => revision ?? record.intent_revision);
        setReason(event.target.value);
      }} required maxLength={300} />
    </label>
    <Button size="sm" type="submit" disabled={!reason.trim() || review.isPending || changed}>Simpan koreksi</Button>
    {review.isError && <p role="alert" className="text-sm">{review.error.message}</p>}
    {changed && <div className="space-y-1">
      <p role="status" className="text-sm">Klasifikasi berubah saat koreksi disusun.</p>
      <Button size="sm" onClick={() => {
        setIntent(undefined);
        setReason('');
        setDraftRevision(undefined);
        review.reset();
      }}>Gunakan revisi terbaru</Button>
    </div>}
  </form>;
}
