import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DecisionActions } from './DecisionActions';
import { DecisionEvaluation } from './DecisionEvaluation';
import { DecisionEvidence } from './DecisionEvidence';
import { decisionField, useDecisionAssignees } from './decisionFields';

type Scope = { workspaceId: string; userId: string };
type Source = components['schemas']['DecisionSource'];
type Baseline = components['schemas']['WorkspaceDecision']['baseline'];
type SourceQuery = NonNullable<operations['getWorkspaceDecisionSource']['parameters']['query']>;
const statusLabels = { proposed: 'Diusulkan', planned: 'Direncanakan', postponed: 'Ditunda', implemented: 'Dilaksanakan', cancelled: 'Dibatalkan' };
const eventLabels = { propose: 'Usulan dibuat', approve: 'Disetujui', reassign: 'Penugasan diperbarui', postpone: 'Ditunda',
  resume: 'Dilanjutkan', cancel: 'Dibatalkan', implement: 'Pelaksanaan dicatat', correct: 'Pelaksanaan dikoreksi' };
const number = new Intl.NumberFormat('id-ID');

export function WorkspaceDecisions({ workspaceId, userId, canManage, isOwner }: Scope & { canManage: boolean; isOwner: boolean }) {
  const [params, setParams] = useSearchParams();
  const id = params.get('decision') ?? '';
  const source = params.get('source_id');
  const kind = params.get('source_kind');
  function open(decision?: string) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const key of ['decision', 'source_id', 'source_kind', 'source_run']) next.delete(key);
      if (decision) next.set('decision', decision);
      return next;
    });
  }
  if (id) return <DecisionView key={id} {...{ workspaceId, userId, id, isOwner, canManage }} back={() => open()} />;
  if (canManage && source && (kind === 'insight' || kind === 'opportunity')) {
    const query = { source_kind: kind, source_id: source, run_id: params.get('source_run') ?? undefined } satisfies SourceQuery;
    return <DecisionSourceView key={JSON.stringify(query)} {...{ workspaceId, userId, query }} onSaved={open} back={() => open()} />;
  }
  return <DecisionList {...{ workspaceId, userId, open }} />;
}

function DecisionList({ workspaceId, userId, open }: Scope & { open: (id: string) => void }) {
  const cache = useQueryClient();
  const [cursors, setCursors] = useState<string[]>([]);
  const before = cursors.at(-1);
  const list = useQuery({
    queryKey: ['auth', 'decisions', userId, workspaceId, 'list', before],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/decisions', {
        params: { path: { workspaceId }, query: { before } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Daftar keputusan belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  return <Card>
    <CardHeader title="Decisions" />
    <CardBody className="space-y-3 text-sm">
      {list.isPending && <p role="status">Memuat keputusan…</p>}
      {list.isError && <p role="alert">{list.error.message}</p>}
      {list.isSuccess && (list.data.items.length === 0 ? <p>Belum ada keputusan. Buat usulan dari Saved Results atau peluang tersimpan.</p> :
        <ul className="space-y-3">{list.data.items.map((entry) => <li key={entry.id}>
          {entry.accessible ? <Button onClick={() => open(entry.id)}>{entry.title}</Button> : <p>Bukti sumber sudah tidak tersedia.</p>}
          <p className="text-xs text-text-muted">{statusLabels[entry.status]} · Review {entry.review_on}
            {entry.assignee_name && ` · ${entry.assignee_name}`}</p>
        </li>)}</ul>)}
      {list.isSuccess && (before || list.data.next) && <div className="flex flex-wrap gap-2">
        <Button disabled={!before} onClick={() => setCursors((current) => current.slice(0, -1))}>Sebelumnya</Button>
        <Button disabled={!list.data.next} onClick={() => {
          const next = list.data.next;
          if (next) setCursors((current) => [...current, next]);
        }}>Berikutnya</Button>
      </div>}
    </CardBody>
  </Card>;
}

function DecisionSourceView({ workspaceId, userId, query, onSaved, back }: Scope & {
  query: SourceQuery; onSaved: (id: string) => void; back: () => void;
}) {
  const cache = useQueryClient();
  const source = useQuery({
    queryKey: ['auth', 'decisions', userId, workspaceId, 'source', query],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/decisions/source', {
        params: { path: { workspaceId }, query }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 409 ? 'Bukti belum cukup untuk menyimpan baseline keputusan.' :
        'Sumber usulan atau bukti sudah tidak tersedia.');
      return data;
    },
    retry: false, gcTime: 0,
  });
  return <div className="space-y-3">
    <Button onClick={back}>Kembali ke Decisions</Button>
    {source.isPending && <p role="status">Memuat sumber usulan…</p>}
    {source.isError && <p role="alert">{source.error.message}</p>}
    {source.isSuccess && <DecisionProposal {...{ workspaceId, userId, onSaved }} source={source.data} />}
  </div>;
}

function DecisionProposal({ workspaceId, userId, source, onSaved }: Scope & { source: Source; onSaved: (id: string) => void }) {
  const cache = useQueryClient();
  const people = useDecisionAssignees({ workspaceId, userId });
  const [title, setTitle] = useState(source.suggestion.slice(0, 150));
  const [reviewOn, setReviewOn] = useState('');
  const [assignee, setAssignee] = useState(userId);
  const [metric, setMetric] = useState(0);
  const draft = useRef<{ id: string; key: string } | undefined>(undefined);
  const validAssignee = people.isSuccess && people.data.some((person) => person.id === assignee);
  const save = useMutation({
    mutationFn: async () => {
      const proposal = {
        title: title.trim(), source_kind: source.kind, source_id: source.id, metric_index: metric,
        run_id: source.kind === 'opportunity' ? source.run.id : undefined, assignee_id: assignee, review_on: reviewOn,
      };
      const key = JSON.stringify(proposal);
      if (draft.current?.key !== key) draft.current = { id: crypto.randomUUID(), key };
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/decisions', {
        params: { path: { workspaceId } }, body: { id: draft.current.id, ...proposal },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 400 ? 'Periksa penanggung jawab dan pilih Review Date setelah periode baseline.' :
        'Usulan belum tersimpan. Periksa ketersediaan bukti.');
      return data;
    },
    onSuccess: (data) => {
      void cache.invalidateQueries({ queryKey: ['auth', 'decisions', userId, workspaceId] });
      onSaved(data.id);
    },
  });
  return <>
    <Card>
      <CardHeader title="Usulan keputusan" />
      <CardBody>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          if (!save.isPending && validAssignee) save.mutate();
        }}>
          <label className="grid gap-1 text-sm">Rencana tindakan
            <input className={decisionField} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={150} required />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Penanggung jawab
              <select className={decisionField} value={validAssignee ? assignee : ''} onChange={(event) => setAssignee(event.target.value)} required>
                <option value="">Pilih penanggung jawab</option>
                {people.data?.map((person) => <option key={person.id} value={person.id}>{person.name || person.id}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Review Date
              <input type="date" className={decisionField} value={reviewOn} onChange={(event) => setReviewOn(event.target.value)} required />
            </label>
            {source.metrics.length > 1 && <label className="grid gap-1 text-sm">Indikator baseline
              <select className={decisionField} value={metric} onChange={(event) => setMetric(Number(event.target.value))}>
                {source.metrics.map((value, i) => <option key={i} value={i}>{value.label}</option>)}
              </select>
            </label>}
          </div>
          <Button type="submit" variant="primary" disabled={!title.trim() || !reviewOn || !validAssignee || save.isPending}>Simpan usulan</Button>
          {(people.error || save.error) && <p role="alert" className="text-sm">{(save.error || people.error)?.message}</p>}
        </form>
      </CardBody>
    </Card>
    <DecisionBaseline {...{ workspaceId, userId }} baseline={{ ...source, metric: source.metrics[metric] }} />
  </>;
}

function DecisionView({ workspaceId, userId, id, isOwner, canManage, back }: Scope & {
  id: string; isOwner: boolean; canManage: boolean; back: () => void;
}) {
  const cache = useQueryClient();
  const request = useQuery({
    queryKey: ['auth', 'decisions', userId, workspaceId, 'decision', id],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/decisions/{decisionId}', {
        params: { path: { workspaceId, decisionId: id } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Keputusan atau bukti sumber sudah tidak tersedia.' : 'Keputusan belum bisa dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  const decision = request.isSuccess ? request.data : undefined;
  return <div className="space-y-3">
    <Button onClick={back}>Kembali ke Decisions</Button>
    {request.isPending && <p role="status">Memuat keputusan…</p>}
    {request.isError && <p role="alert">{request.error.message}</p>}
    {decision && <>
      <Card>
        <CardHeader title={decision.title} subtitle={statusLabels[decision.status]} />
        <CardBody className="space-y-3 text-sm">
          <p>Penanggung jawab · {decision.assignee_name || 'Anggota workspace'}{!decision.assignee_active && ' · Akses sudah tidak aktif'}</p>
          <p>Review Date · {decision.review_on}</p>
          {decision.execution && <dl className="space-y-1">
            <div><dt className="inline font-medium">Listing · </dt><dd className="inline">{decision.execution.listing.store} · {decision.execution.listing.sku}</dd></div>
            <div><dt className="inline font-medium">Waktu efektif · </dt><dd className="inline">
              {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: decision.baseline.run.timezone }).format(new Date(decision.execution.effective_at))}
              {' · '}{decision.baseline.run.timezone}
            </dd></div>
            <div><dt className="inline font-medium">Hari penuh pertama · </dt><dd className="inline">{decision.execution.first_full_date}</dd></div>
            <div><dt className="inline font-medium">Rujukan · </dt><dd className="inline break-words">{decision.execution.reference}</dd></div>
          </dl>}
          {canManage && (isOwner || decision.assignee_id === userId) && <DecisionActions
            {...{ workspaceId, userId, decision, isOwner }} />}
        </CardBody>
      </Card>
      <DecisionBaseline {...{ workspaceId, userId }} baseline={decision.baseline} />
      {decision.execution && <DecisionEvaluation key={decision.revision} {...{ workspaceId, userId, isOwner }}
        decision={{ ...decision, execution: decision.execution }} />}
      <Card>
        <CardHeader title="Riwayat keputusan" />
        <CardBody>
          <ul className="space-y-2 text-sm">
            {decision.history.map((entry) => <li key={entry.revision}>
              <p>{eventLabels[entry.action]} · {entry.actor || 'Anggota workspace'} · v{entry.revision}</p>
              {entry.details.reason && <p className="text-xs text-text-muted">{entry.details.reason}</p>}
              {entry.details.previous_execution && <p className="text-xs text-text-muted">
                Hari penuh sebelum koreksi · {entry.details.previous_execution.first_full_date}
              </p>}
            </li>)}
          </ul>
        </CardBody>
      </Card>
    </>}
  </div>;
}

function DecisionBaseline({ workspaceId, userId, baseline }: Scope & { baseline: Baseline }) {
  const { run, metric } = baseline;
  return <Card>
    <CardHeader title="Baseline" subtitle={`${run.from_date} – ${run.through_date} · ${run.timezone} · ${run.dataset_mode}`} />
    <CardBody className="space-y-2 text-sm">
      <p>{baseline.product.name} · {baseline.version}</p>
      <p>{baseline.observation}</p>
      <p className="font-medium">{metric.label} · {number.format(metric.numerator)}{metric.denominator !== null && ` / ${number.format(metric.denominator)}`}</p>
      <DecisionEvidence {...{ workspaceId, userId, run, metric }} label="baseline" />
    </CardBody>
  </Card>;
}
