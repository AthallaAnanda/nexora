import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';

type Scope = { workspaceId: string; userId: string; timezone: string };
type Note = components['schemas']['DiscoveryTaskNote'];
type Recipient = components['schemas']['DiscoveryNoteRecipient'];
const notesPath = '/api/workspaces/{workspaceId}/conversation-tasks/{taskId}/notes';
const mentionsPath = '/api/workspaces/{workspaceId}/discovery/note-mentions';
const input = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';

function when(value: string, timezone: string) {
  return new Intl.DateTimeFormat('id-ID', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function mentionsKey(userId: string, workspaceId: string) {
  return ['auth', 'task-notes', userId, workspaceId, 'mentions'];
}

export function DiscoveryTaskNotes({ workspaceId, userId, timezone, taskId }: Scope & { taskId: string }) {
  const [open, setOpen] = useState(false);
  const region = useId();
  return <section className="space-y-2 border-t border-separator pt-3">
    <Button aria-controls={region} aria-expanded={open} onClick={() => setOpen(!open)}>Catatan internal</Button>
    <div id={region} hidden={!open}>
      {open && <TaskNoteList {...{ workspaceId, userId, timezone, taskId }} />}
    </div>
  </section>;
}

function TaskNoteList({ workspaceId, userId, timezone, taskId, focus }: Scope & { taskId: string; focus?: string }) {
  const cache = useQueryClient();
  const [pages, setPages] = useState<string[]>([]);
  const before = pages.at(-1);
  const focusNote = before ? undefined : focus;
  const key = ['auth', 'task-notes', userId, workspaceId, 'notes', taskId];
  const paths = { workspaceId, taskId };
  const notes = useQuery({
    queryKey: [...key, before, focusNote],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET(notesPath, {
        params: { path: paths, query: { before, focus: focusNote } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Catatan tugas atau izin sumber sudah tidak tersedia.' :
        'Catatan internal belum dapat dimuat.');
      return data;
    },
    retry: false, refetchInterval: 10_000, gcTime: 0,
  });
  if (notes.isPending) return <p role="status" className="text-sm">Memuat catatan internal…</p>;
  if (notes.isError) return <p role="alert" className="text-sm">{notes.error.message}</p>;
  const focused = notes.data.focused;
  const rows = focused && !notes.data.notes.some((note) => note.id === focused.id)
    ? [focused, ...notes.data.notes] : notes.data.notes;

  return <div className="space-y-3">
    {rows.length > 0 ? <ul aria-label="Daftar catatan internal" className="divide-y divide-separator">
      {rows.map((note) => <NoteRow key={note.id} value={note} timezone={timezone} focused={note.id === focusNote} />)}
    </ul> : <p className="text-sm text-text-secondary">Belum ada catatan internal.</p>}
    {(before || notes.data.next) && <div className="flex flex-wrap gap-2">
      <Button disabled={!before} onClick={() => setPages((current) => current.slice(0, -1))}>Catatan lebih baru</Button>
      <Button disabled={!notes.data.next} onClick={() => {
        const next = notes.data.next;
        if (next) setPages((current) => [...current, next]);
      }}>Catatan lebih lama</Button>
    </div>}
    <NoteComposer {...{ workspaceId, taskId }} recipients={notes.data.recipients} onSaved={async () => {
      setPages([]);
      await cache.invalidateQueries({ queryKey: key });
    }} />
  </div>;
}

function NoteRow({ value, timezone, focused }: { value: Note; timezone: string; focused: boolean }) {
  return <li className={`space-y-1 px-2 py-2 text-sm ${focused ? 'rounded bg-bg-nav-active' : ''}`}>
    <p className="text-xs text-text-muted">
      <span className="font-medium text-text-primary">{value.author_name || 'Anggota workspace'}</span>
      {' · '}<time dateTime={value.created_at}>{when(value.created_at, timezone)}</time>
    </p>
    <p className="whitespace-pre-wrap break-words">{value.body}</p>
    {value.mentions.length > 0 && <div className="flex flex-wrap gap-1">
      {value.mentions.map((member) => <Badge key={member.id} tone="neutral">@{member.name || 'Anggota workspace'}</Badge>)}
    </div>}
  </li>;
}

function NoteComposer({ workspaceId, taskId, recipients, onSaved }: Pick<Scope, 'workspaceId'> & {
  taskId: string; recipients: Recipient[]; onSaved: () => Promise<void>;
}) {
  const cache = useQueryClient();
  const [body, setBody] = useState('');
  const [mentions, setMentions] = useState<string[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const recipientList = useId();
  const draft = useRef<{ key: string; id: string } | undefined>(undefined);
  const unavailable = mentions.some((id) => !recipients.some((member) => member.id === id));
  const send = useMutation({
    mutationFn: async () => {
      const content = body.trim();
      const members = [...mentions].sort();
      const key = JSON.stringify([content, members]);
      if (draft.current?.key !== key) draft.current = { key, id: crypto.randomUUID() };
      const { data, response } = await apiClient.POST(notesPath, {
        params: { path: { workspaceId, taskId } }, body: { id: draft.current.id, body: content, mentions: members },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error(response.status === 404 ? 'Catatan tugas atau izin sumber sudah tidak tersedia.' :
        response.status === 400 ? 'Periksa isi catatan dan penerima mention.' : 'Catatan belum tersimpan. Coba lagi.');
      return data;
    },
    onSuccess: async () => {
      setBody('');
      setMentions([]);
      setMentionOpen(false);
      draft.current = undefined;
      await onSaved();
    },
  });
  return <form className="space-y-2" onSubmit={(event) => {
    event.preventDefault();
    if (body.trim() && !send.isPending && !unavailable) send.mutate();
  }}>
    <label className="grid gap-1 text-xs">Tulis catatan internal
      <textarea value={body} onChange={(event) => {
        setBody(event.target.value);
        if (event.target.value.endsWith('@') && recipients.length > 0) setMentionOpen(true);
      }} className={`${input} py-2`} rows={3} maxLength={1000} required disabled={send.isPending} />
    </label>
    {recipients.length > 0 && <Button aria-expanded={mentionOpen} aria-controls={recipientList} onClick={() => setMentionOpen(!mentionOpen)}>
      @ Sebut anggota{mentions.length > 0 && ` · ${mentions.length}`}
    </Button>}
    {mentionOpen && recipients.length > 0 && <fieldset id={recipientList}
      className="grid max-h-40 gap-1 overflow-y-auto rounded-md border border-separator p-2 text-sm">
      <legend className="px-1 text-xs text-text-muted">Penerima mention</legend>
      {recipients.map((member) => {
        const checked = mentions.includes(member.id);
        return <label key={member.id} className="flex items-center gap-2">
          <input type="checkbox" checked={checked} disabled={send.isPending || (!checked && mentions.length >= 8)}
            onChange={() => {
              setMentions((current) => checked ? current.filter((id) => id !== member.id) : [...current, member.id]);
              if (!checked && body.endsWith('@')) setBody(body.slice(0, -1));
            }} />
          {member.name || 'Anggota workspace'}
        </label>;
      })}
    </fieldset>}
    {unavailable && <Button onClick={() => setMentions((current) => current.filter((id) => recipients.some((member) => member.id === id)))}>
      Hapus mention yang kehilangan akses
    </Button>}
    <Button type="submit" disabled={!body.trim() || send.isPending || unavailable}>Simpan catatan</Button>
    {send.isError && <p role="alert" className="text-sm">{send.error.message}</p>}
  </form>;
}

export function DiscoveryNoteMentions({ workspaceId, userId, timezone }: Scope) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<{ taskId: string; noteId: string }>();
  const region = useId();
  const queryKey = mentionsKey(userId, workspaceId);
  const mentions = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET(mentionsPath, { params: { path: { workspaceId } }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Mention belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 10_000,
  });
  const read = useMutation({
    mutationFn: async ({ taskId, noteId }: { taskId: string; noteId: string }) => {
      const { response } = await apiClient.PUT('/api/workspaces/{workspaceId}/conversation-tasks/{taskId}/notes/{noteId}/read', {
        params: { path: { workspaceId, taskId, noteId } },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Status baca belum dapat disimpan.');
    },
    onSettled: () => cache.invalidateQueries({ queryKey }),
  });
  const unread = mentions.isSuccess ? mentions.data.unread : 0;
  return <section className="space-y-2">
    <Button aria-controls={region} aria-expanded={open} onClick={() => setOpen(!open)}>
      Mention untuk saya{unread > 0 && ` · ${unread} belum dibaca`}
    </Button>
    <div id={region} hidden={!open}>
      {open && <Card>
        <CardBody>
          {mentions.isPending && <p role="status" className="text-sm">Memuat mention…</p>}
          {mentions.isError && <p role="alert" className="text-sm">{mentions.error.message}</p>}
          {read.isError && <p role="alert" className="text-sm">{read.error.message}</p>}
          {mentions.isSuccess && mentions.data.items.length === 0 && <p className="text-sm">Belum ada mention untuk Anda.</p>}
          {mentions.isSuccess && mentions.data.items.length > 0 && <ul aria-label="Mention untuk saya" className="divide-y divide-separator">
            {mentions.data.items.map((item) => <li key={`${item.task_id}/${item.id}`}>
              <button type="button" className="w-full space-y-1 px-2 py-2 text-left hover:bg-bg-sunken" onClick={() => {
                const target = { taskId: item.task_id, noteId: item.id };
                setFocus(target);
                if (!item.read_at) read.mutate(target);
              }}>
                <span className="block text-xs text-text-muted">
                  {item.author_name || 'Anggota workspace'} · {item.store_name} · {when(item.created_at, timezone)}
                  {!item.read_at && ' · Belum dibaca'}
                </span>
                <span className="block break-words text-sm">{item.excerpt}</span>
              </button>
            </li>)}
          </ul>}
        </CardBody>
      </Card>}
    </div>
    {focus && <MentionDialog key={`${focus.taskId}/${focus.noteId}`} {...{ workspaceId, userId, timezone }} target={focus}
      close={() => setFocus(undefined)} />}
  </section>;
}

function MentionDialog({ workspaceId, userId, timezone, target, close }: Scope & {
  target: { taskId: string; noteId: string }; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const node = dialog.current;
    const trigger = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);
  return <dialog ref={dialog} aria-labelledby={label} onCancel={(event) => { event.preventDefault(); close(); }}
    className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl space-y-3 overflow-y-auto bg-bg-page p-4 text-text-primary backdrop:bg-bg-overlay">
    <header className="flex items-center justify-between gap-3 border-b border-separator pb-3">
      <h2 id={label} className="text-lg font-semibold">Catatan internal</h2>
      <Button onClick={close}>Tutup catatan</Button>
    </header>
    <TaskNoteList {...{ workspaceId, userId, timezone }} taskId={target.taskId} focus={target.noteId} />
  </dialog>;
}
