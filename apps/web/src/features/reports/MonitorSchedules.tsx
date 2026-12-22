import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { components, operations } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import type { ReportScope } from './WorkspaceReports';
import { monitorMetrics, monitorPercent, monitorReasons, monitorTime } from './monitorLabels';

type Config = components['schemas']['MonitorConfiguration'];
type Monitor = components['schemas']['WorkspaceMonitor'];
type Directory = operations['listWorkspaceMonitors']['responses'][200]['content']['application/json'];
const statuses = { queued: 'Dalam antrean', cancelled: 'Dibatalkan', no_alert: 'Diperiksa',
  alert: 'Ambang tercapai', sync_status: 'Status sinkronisasi', unavailable: 'Tidak tersedia' };
const emailStatuses = { queued: 'antre', sending: 'diproses', sent: 'diterima server email',
  skipped: 'dilewati', failed: 'gagal', unknown: 'belum terkonfirmasi' };
const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const field = 'min-h-11 rounded-md border border-border-input bg-bg-page px-2 text-sm md:min-h-8';

export function MonitorSchedules({ workspaceId, userId }: ReportScope) {
  const cache = useQueryClient();
  const path = { workspaceId };
  const queryKey = ['auth', 'monitors', userId, workspaceId, 'directory'];
  const [open, setOpen] = useState<string>();
  const data = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/monitors', { params: { path }, signal });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Jadwal belum dapat dimuat.');
      return data;
    },
    gcTime: 0, retry: false, refetchInterval: 15_000,
  });
  const change = useMutation({
    mutationFn: async (monitor: Monitor) => {
      const { response } = await apiClient.PUT('/api/workspaces/{workspaceId}/monitors/{monitorId}/state', {
        params: { path: { workspaceId, monitorId: monitor.id } },
        body: { revision: monitor.revision, action: monitor.status === 'active' ? 'pause' : 'resume' },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error(response.status === 409 ? 'Jadwal berubah atau izin pembuat sudah tidak berlaku.' : 'Jadwal belum dapat diperbarui.');
    },
    onSettled: () => cache.invalidateQueries({ queryKey: ['auth', 'monitors', userId, workspaceId] }),
  });
  const email = useMutation({
    mutationFn: async (monitor: Monitor) => {
      const { response } = await apiClient.PUT('/api/workspaces/{workspaceId}/monitors/{monitorId}/email', {
        params: { path: { workspaceId, monitorId: monitor.id } }, body: { enabled: !monitor.email_enabled },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error('Pengiriman email belum dapat diperbarui.');
    },
    onSettled: () => cache.invalidateQueries({ queryKey }),
  });
  if (data.isPending) return <p role="status">Memuat jadwal…</p>;
  if (data.isError) return <p role="alert">{data.error.message}</p>;
  return <div className="space-y-3">
    <MonitorForm {...{ workspaceId, userId }} directory={data.data} />
    <Card>
      <CardHeader title="Jadwal pemantauan" />
      <CardBody className="space-y-3">
        {change.error && <p role="alert">{change.error.message}</p>}
        {email.error && <p role="alert">{email.error.message}</p>}
        {!data.data.items.length && <p className="text-sm">Belum ada jadwal.</p>}
        <ul className="divide-y divide-separator">{data.data.items.map((monitor) => <li key={monitor.id} className="space-y-2 py-2 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium">{monitor.name}</p>
              <p>{monitor.product_name ?? 'Produk tidak tersedia'} · {monitorMetrics[monitor.metric]} ≥ {monitorPercent.format(monitor.threshold_bps / 10000)}</p>
              <p className="text-text-muted">{monitor.weekday ? days[monitor.weekday - 1] : 'Setiap hari'} · {monitor.local_time} · {monitor.timezone}</p>
              <p>{monitor.next_at ? `Berikutnya ${monitorTime(monitor.next_at, monitor.timezone)}` : 'Dijeda'}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button disabled={change.isPending} onClick={() => change.mutate(monitor)}>{monitor.status === 'active' ? 'Jeda' : 'Lanjutkan'}</Button>
              {(data.data.email_available || monitor.email_enabled) && <Button disabled={email.isPending} onClick={() => email.mutate(monitor)}>
                {monitor.email_enabled ? 'Matikan email' : 'Aktifkan email'}
              </Button>}
              <Button aria-expanded={open === monitor.id} onClick={() => setOpen(open === monitor.id ? undefined : monitor.id)}>Riwayat pemeriksaan</Button>
            </div>
          </div>
          {open === monitor.id && <MonitorHistory {...{ workspaceId, userId, monitor }} />}
        </li>)}</ul>
      </CardBody>
    </Card>
  </div>;
}

function MonitorForm({ workspaceId, userId, directory }: ReportScope & { directory: Directory }) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<Config>({
    name: '', product_id: '', metric: 'mini_demand_share', threshold_bps: 1000,
    window_days: 7, timezone: directory.timezone, local_time: '09:00', recipients: [userId],
  });
  const draft = useRef<{ key: string; id: string } | undefined>(undefined);
  const preview = useMutation({
    mutationFn: async (body: Config) => {
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/monitors/preview', { params: { path: { workspaceId } }, body });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Periksa waktu, produk, dan izin penerima.');
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async (body: Config) => {
      const key = JSON.stringify(body);
      if (draft.current?.key !== key) draft.current = { key, id: crypto.randomUUID() };
      const { data, response } = await apiClient.POST('/api/workspaces/{workspaceId}/monitors', {
        params: { path: { workspaceId } }, body: { ...body, id: draft.current.id },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Jadwal belum dapat disimpan. Periksa kembali konfigurasi dan izin.');
    },
    onSuccess: async () => {
      draft.current = undefined;
      setOpen(false);
      setConfig((value) => ({ ...value, name: '' }));
      preview.reset();
      await cache.invalidateQueries({ queryKey: ['auth', 'monitors', userId, workspaceId, 'directory'] });
    },
  });
  function update(value: Partial<Config>) {
    setConfig((previous) => ({ ...previous, ...value }));
    preview.reset();
    save.reset();
  }
  const busy = preview.isPending || save.isPending;
  return <Card>
    <CardHeader title="Pemantauan" />
    <CardBody className="space-y-3 text-sm">
      <Button aria-expanded={open} onClick={() => setOpen(!open)}>Buat jadwal</Button>
      {open && <form onSubmit={(event) => { event.preventDefault(); if (!busy) preview.mutate(config); }}>
        <fieldset disabled={busy} className="space-y-3">
          <p>Pemeriksaan memakai snapshot Market atau Both yang valid. Saat sumber siap dan snapshot belum tersedia, Nexora
            membuat snapshot Market memakai kuota workspace. Snapshot tersedia di <Link className="underline"
              to={`/insights?workspace=${workspaceId}`}>Analysis Library</Link>.</p>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <label className="grid gap-1">Nama jadwal
              <input className={field} maxLength={100} value={config.name} onChange={(event) => update({ name: event.target.value })} required />
            </label>
            <label className="grid gap-1">Produk pemantauan
              <select className={field} value={config.product_id} onChange={(event) => update({ product_id: event.target.value })} required>
                <option value="">Pilih produk</option>
                {directory.products.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
              </select>
            </label>
            <label className="grid gap-1">Pemicu
              <select className={field} value={config.metric} onChange={(event) => update({ metric: event.target.value as Config['metric'] })}>
                {Object.entries(monitorMetrics).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1">Ambang minimum (%)
              <input className={field} type="number" min="0.01" max="100" step="0.01" value={config.threshold_bps ? config.threshold_bps / 100 : ''}
                onChange={(event) => update({ threshold_bps: Math.round(Number(event.target.value) * 100) })} required />
            </label>
            <label className="grid gap-1">Kanal
              <select className={field} value={config.platform ?? ''} onChange={(event) => update({ platform: (event.target.value || undefined) as Config['platform'] })}>
                <option value="">Semua kanal</option>
                <option value="x">X</option><option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option><option value="youtube">YouTube</option>
              </select>
            </label>
            <label className="grid gap-1">Periode snapshot
              <select className={field} value={config.window_days} onChange={(event) => update({ window_days: event.target.value === '28' ? 28 : 7 })}>
                <option value={7}>7 hari penuh</option><option value={28}>28 hari penuh</option>
              </select>
            </label>
            <label className="grid gap-1">Frekuensi
              <select className={field} value={config.weekday ?? ''} onChange={(event) => update({ weekday: Number(event.target.value) || undefined })}>
                <option value="">Harian</option>
                {days.map((name, index) => <option key={name} value={index + 1}>Mingguan · {name}</option>)}
              </select>
            </label>
            <label className="grid gap-1">Jam
              <input className={field} type="time" value={config.local_time} onChange={(event) => update({ local_time: event.target.value })} required />
            </label>
            <label className="grid gap-1">Zona waktu
              <input className={field} value={config.timezone} onChange={(event) => update({ timezone: event.target.value })} required />
            </label>
          </div>
          <fieldset className="space-y-1">
            <legend>Penerima notifikasi</legend>
            <div className="flex flex-wrap gap-x-4">{directory.recipients.map(({ id, name }) => <label key={id} className="flex min-h-8 items-center gap-2">
              <input type="checkbox" checked={config.recipients.includes(id)} onChange={(event) => update({
                recipients: event.target.checked ? [...config.recipients, id] : config.recipients.filter((recipient) => recipient !== id),
              })} />{name || 'Anggota workspace'}
            </label>)}</div>
          </fieldset>
          {directory.email_available && <label className="flex min-h-8 items-center gap-2">
            <input type="checkbox" checked={config.email_enabled ?? false}
              onChange={(event) => update({ email_enabled: event.target.checked })} />Kirim juga ke email terverifikasi
          </label>}
          <Button type="submit" disabled={config.recipients.length === 0}>Pratinjau jadwal</Button>
          {preview.data && <div className="space-y-2">
            <ul aria-label="Waktu pemeriksaan berikutnya" className="space-y-1">
              {preview.data.next.map((date) => <li key={date}>{monitorTime(date, config.timezone)} · {config.timezone}</li>)}
            </ul>
            <Button type="button" variant="primary" onClick={() => save.mutate(config)}>Simpan jadwal</Button>
          </div>}
        </fieldset>
        {(preview.error || save.error) && <p role="alert">{(preview.error || save.error)?.message}</p>}
      </form>}
    </CardBody>
  </Card>;
}

function MonitorHistory({ workspaceId, userId, monitor }: ReportScope & { monitor: Monitor }) {
  const cache = useQueryClient();
  const [before, setBefore] = useState<string>();
  const queryKey = ['auth', 'monitors', userId, workspaceId, 'history', monitor.id];
  const history = useQuery({
    queryKey: [...queryKey, before],
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/monitors/{monitorId}/checks', {
        params: { path: { workspaceId, monitorId: monitor.id }, query: { before } }, signal,
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!data) throw new Error('Riwayat belum dapat dimuat.');
      return data;
    },
    gcTime: 0, retry: false, refetchInterval: 5_000,
  });
  const cancel = useMutation({
    mutationFn: async (checkId: string) => {
      const { response } = await apiClient.PUT('/api/workspaces/{workspaceId}/monitor-checks/{checkId}/cancel', {
        params: { path: { workspaceId, checkId } },
      });
      if (response.status === 401) cache.setQueryData(['auth', 'session'], null);
      if (!response.ok) throw new Error(response.status === 409 ? 'Pemeriksaan sudah terbit.' : 'Pemeriksaan belum dapat dibatalkan.');
    },
    onSettled: () => cache.invalidateQueries({ queryKey }),
  });
  if (history.isPending) return <p role="status">Memuat riwayat…</p>;
  if (history.isError) return <p role="alert">{history.error.message}</p>;
  return <div className="space-y-2 border-s-2 border-separator ps-3">
    {history.data.items.length === 0 && <p>Belum ada pemeriksaan.</p>}
    <ul className="space-y-1">{history.data.items.map((entry) => <li key={entry.id}>
      <p>{monitorTime(entry.scheduled_at, monitor.timezone)} · {entry.snapshot_pending ? 'Menyiapkan snapshot' : statuses[entry.status]}</p>
      {entry.reason && <p className="text-xs text-text-muted">{monitorReasons[entry.reason]}</p>}
      {(entry.status === 'alert' || entry.status === 'sync_status') && <p className="text-xs text-text-muted">
        Notifikasi terkirim ke {entry.delivered_count} penerima.
      </p>}
      {entry.email_delivery && <p className="text-xs text-text-muted">
        Email · {Object.entries(emailStatuses).flatMap(([key, label]) => {
          const count = entry.email_delivery?.[key];
          return count ? [`${count} ${label}`] : [];
        }).join(' · ')}
      </p>}
      {entry.status === 'queued' && <Button disabled={cancel.isPending} onClick={() => cancel.mutate(entry.id)}>Batalkan pemeriksaan</Button>}
    </li>)}</ul>
    {cancel.error && <p role="alert">{cancel.error.message}</p>}
    {before && <Button onClick={() => setBefore(undefined)}>Riwayat terbaru</Button>}
    {history.data.next && <Button onClick={() => setBefore(history.data.next ?? undefined)}>Riwayat lebih lama</Button>}
  </div>;
}
