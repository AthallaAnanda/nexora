import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { decisionField, useDecisionAssignees } from './decisionFields';

type Decision = components['schemas']['WorkspaceDecision'];
type Change = operations['changeWorkspaceDecision']['requestBody']['content']['application/json'];
type Action = Change['action'];
type DraftAction = Exclude<Action, 'approve' | 'resume'>;
const labels: Record<Action, string> = {
  approve: 'Setujui usulan', reassign: 'Ubah penugasan', postpone: 'Tunda', resume: 'Lanjutkan',
  cancel: 'Batalkan tindakan', implement: 'Catat pelaksanaan', correct: 'Koreksi pelaksanaan',
};

export function DecisionActions({ workspaceId, userId, decision, isOwner }: {
  workspaceId: string; userId: string; decision: Decision; isOwner: boolean;
}) {
  const cache = useQueryClient();
  const [draft, setDraft] = useState<{ action: DraftAction; revision: number }>();
  const mutation = useMutation({
    mutationFn: async (body: Change) => {
      const { data, response } = await apiClient.PATCH('/api/workspaces/{workspaceId}/decisions/{decisionId}', {
        params: { path: { workspaceId, decisionId: decision.id } }, body,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 409 ? 'Keputusan sudah berubah. Periksa revisi terbaru.' :
        response.status === 400 ? 'Periksa tanggal, waktu efektif, atau penanggung jawab.' : 'Perubahan belum tersimpan.');
    },
    onSuccess: () => setDraft(undefined),
    onSettled: () => cache.invalidateQueries({ queryKey: ['auth', 'decisions', userId, workspaceId] }),
  });
  const { status } = decision;
  const actions: Action[] = [];
  if (isOwner) {
    if (status === 'proposed') actions.push('approve');
    if (status === 'postponed') actions.push('resume');
    if (status === 'planned') actions.push('postpone');
    if (status === 'proposed' || status === 'planned' || status === 'postponed') actions.push('reassign', 'cancel');
  }
  if (status === 'planned') actions.push('implement');
  if (status === 'implemented') actions.push('correct');
  if (!actions.length && !draft) return null;
  return <section className="space-y-2 border-t border-separator pt-3">
    <div className="flex flex-wrap gap-2">
      {actions.map((action) => <Button key={action} disabled={mutation.isPending} onClick={() => {
        mutation.reset();
        if (action === 'approve' || action === 'resume') mutation.mutate({ action, revision: decision.revision });
        else setDraft({ action, revision: decision.revision });
      }}>{labels[action]}</Button>)}
    </div>
    {draft && <ChangeForm key={`${draft.action}/${draft.revision}`} {...{ workspaceId, userId, decision, draft }}
      pending={mutation.isPending} save={(body) => mutation.mutate(body)} close={() => setDraft(undefined)} />}
    {mutation.isError && <p role="alert">{mutation.error.message}</p>}
  </section>;
}

function browserTime(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function ChangeForm({ workspaceId, userId, decision, draft, pending, save, close }: {
  workspaceId: string; userId: string; decision: Decision; draft: { action: DraftAction; revision: number };
  pending: boolean; save: (change: Change) => void; close: () => void;
}) {
  const { action, revision } = draft;
  const implementation = action === 'implement' || action === 'correct';
  const review = action === 'reassign' || action === 'postpone';
  const people = useDecisionAssignees({ workspaceId, userId }, action === 'reassign');
  const [assignee, setAssignee] = useState(decision.assignee_id);
  const [reviewOn, setReviewOn] = useState(decision.review_on);
  const [reason, setReason] = useState('');
  const [listing, setListing] = useState(decision.execution?.listing.id ?? '');
  const [effective, setEffective] = useState(browserTime(decision.execution?.effective_at));
  const [reference, setReference] = useState(decision.execution?.reference ?? '');
  const stale = revision !== decision.revision;
  const prior = decision.execution?.listing;
  const listings = prior && !decision.listings.some((entry) => entry.id === prior.id) ? [prior, ...decision.listings] : decision.listings;

  return <form className="space-y-2" onSubmit={(event) => {
    event.preventDefault();
    if (stale || pending) return;
    save({
      action, revision, reason: reason.trim() || undefined,
      assignee_id: action === 'reassign' ? assignee : undefined,
      review_on: review ? reviewOn : undefined, listing_id: implementation ? listing : undefined,
      effective_at: implementation && effective ? new Date(effective).toISOString() : undefined,
      reference: implementation ? reference.trim() : undefined,
    });
  }}>
    {action === 'reassign' && <label className="grid gap-1 text-sm">Penanggung jawab baru
      <select className={decisionField} value={people.data?.some((person) => person.id === assignee) ? assignee : ''}
        onChange={(event) => setAssignee(event.target.value)} required>
        <option value="">Pilih penanggung jawab</option>
        {people.data?.map((person) => <option key={person.id} value={person.id}>{person.name || person.id}</option>)}
      </select>
    </label>}
    {people.isError && <p role="alert">{people.error.message}</p>}
    {review && <label className="grid gap-1 text-sm">Review Date
      <input type="date" className={decisionField} value={reviewOn} onChange={(event) => setReviewOn(event.target.value)} required />
    </label>}
    {implementation && <>
      <label className="grid gap-1 text-sm">Listing pelaksanaan
        <select className={decisionField} value={listing} onChange={(event) => setListing(event.target.value)} required>
          <option value="">Pilih listing</option>
          {listings.map((entry) => <option key={entry.id} value={entry.id}>{entry.store} · {entry.sku}</option>)}
        </select>
      </label>
      {!listings.length && <p className="text-xs text-text-muted">Belum ada listing aktif pada cakupan produk ini.</p>}
      <label className="grid gap-1 text-sm">Waktu efektif ({Intl.DateTimeFormat().resolvedOptions().timeZone})
        <input type="datetime-local" className={decisionField} value={effective} onChange={(event) => setEffective(event.target.value)} required />
      </label>
      <label className="grid gap-1 text-sm">Rujukan pelaksanaan
        <input className={decisionField} value={reference} onChange={(event) => setReference(event.target.value)} maxLength={300} required />
      </label>
    </>}
    {action !== 'implement' && <label className="grid gap-1 text-sm">Alasan
      <input className={decisionField} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required />
    </label>}
    <div className="flex gap-2">
      <Button type="submit" variant="primary" disabled={stale || pending || (implementation && !listings.length)}>Simpan perubahan</Button>
      <Button onClick={close}>Tutup formulir</Button>
    </div>
    {stale && <p role="status">Revisi berubah. Buka ulang formulir untuk memakai data terbaru.</p>}
  </form>;
}
