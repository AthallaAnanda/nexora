import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

type Reminder = components['schemas']['ReminderPage']['items'][number];

function describe(item: Reminder, workspaceId: string, timezone?: string) {
  const query = new URLSearchParams({ workspace: workspaceId });
  switch (item.kind) {
    case 'sales_task': {
      query.set('task', item.subject_id);
      const due = new Date(item.due_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
      return {
        title: 'Pertanyaan belum dijawab setelah 24 jam',
        detail: [item.details.store, item.details.product, due].filter(Boolean).join(' · '),
        href: `/sales-inbox?${query}`, action: 'Buka tugas',
      };
    }
    case 'decision_review': {
      query.set('tab', 'decisions');
      query.set('decision', item.subject_id);
      return {
        title: 'Evaluasi keputusan jatuh tempo',
        detail: `${item.details.title} · Review Date ${item.details.review_on}`,
        href: `/insights?${query}`, action: 'Buka keputusan',
      };
    }
    case 'analysis_quota': {
      const { month, used, reserved, capacity, exhausted } = item.details;
      return {
        title: exhausted ? 'Kuota analisis habis' : 'Kuota analisis hampir habis',
        detail: `${used} terpakai · ${reserved} dicadangkan · ${capacity} slot · ${month.slice(0, 7)}`,
        href: `/insights?${query}`, action: 'Lihat kuota',
      };
    }
    case 'renewal': {
      const end = new Date(item.details.ends_at).toLocaleString('id-ID', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: item.details.timezone,
      });
      return {
        title: 'Perpanjangan langganan', detail: `Periode akses berakhir ${end} · ${item.details.timezone}`,
        href: `/settings?${query}`, action: 'Buka Billing',
      };
    }
  }
}

export function ReminderInbox({ workspaceId, userId, sales = false, timezone }: {
  workspaceId: string; userId: string; sales?: boolean; timezone?: string;
}) {
  const cache = useQueryClient();
  const [before, setBefore] = useState<string>();
  const queryKey = ['auth', 'reminders', userId, workspaceId, sales];
  const items = useQuery({
    queryKey: [...queryKey, before],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET(sales ? '/api/workspaces/{workspaceId}/sales-reminders' :
        '/api/workspaces/{workspaceId}/reminders', { params: { path: { workspaceId }, query: { before } }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data || !Array.isArray(data.items)) throw new Error('Pengingat belum dapat dimuat.');
      return data;
    },
    retry: false, gcTime: 0, refetchInterval: 15_000,
  });
  const mark = useMutation({
    mutationFn: async (reminderId: string) => {
      const { response } = await apiClient.PUT(sales ? '/api/workspaces/{workspaceId}/sales-reminders/{reminderId}/read' :
        '/api/workspaces/{workspaceId}/reminders/{reminderId}/read', { params: { path: { workspaceId, reminderId } } });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (response.status === 404) return;
      if (!response.ok) throw new Error('Status baca belum dapat disimpan.');
    },
    onSuccess: () => cache.invalidateQueries({ queryKey }),
  });
  if (sales && !before && !items.isError && !items.data?.items.length) return null;
  return <Card>
    <CardHeader title={sales ? 'Pengingat tugas' : 'Pengingat'} />
    <CardBody className="space-y-2 text-sm">
      {items.isPending && <p role="status">Memuat pengingat…</p>}
      {items.isError && <p role="alert">{items.error.message}</p>}
      {items.isSuccess && <>
        {items.data.items.length === 0 && <p>Belum ada pengingat aktif.</p>}
        <ul className="divide-y divide-separator">{items.data.items.map((item) => {
          const label = describe(item, workspaceId, timezone);
          return <li key={item.id} className="space-y-2 py-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">{label.title}{!item.read_at && ' · Belum dibaca'}</p>
                <p className="text-xs text-text-muted">{label.detail}</p>
              </div>
              {!item.read_at && <Button disabled={mark.isPending} aria-label={`Tandai dibaca · ${label.title}`}
                onClick={() => mark.mutate(item.id)}>Tandai dibaca</Button>}
            </div>
            <Link className="nexora-link inline-block" to={label.href}>{label.action}</Link>
          </li>;
        })}</ul>
        {before && <Button onClick={() => setBefore(undefined)}>Pengingat terbaru</Button>}
        {items.data.next && <Button onClick={() => setBefore(items.data.next ?? undefined)}>Pengingat lebih lama</Button>}
      </>}
      {mark.error && <p role="alert">{mark.error.message}</p>}
    </CardBody>
  </Card>;
}
