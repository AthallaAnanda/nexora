import type { components } from '@/api/schema';

export const monitorMetrics = {
  mini_demand_share: 'Pangsa permintaan ukuran mini',
  packaging_leak_share: 'Pangsa keluhan kemasan bocor',
} satisfies Record<components['schemas']['MonitorMetric'], string>;

export const monitorReasons = {
  snapshot_missing: 'Snapshot untuk periode pemeriksaan belum tersedia.',
  snapshot_unavailable: 'Snapshot belum selesai, versinya berbeda, atau buktinya sudah tidak tersedia.',
  source_delayed: 'Sinkronisasi sumber belum mencakup akhir periode.',
  sample_missing: 'Snapshot belum memiliki percakapan yang dapat diukur.',
  condition_met: 'Indikator mencapai ambang pemantauan.',
  data_valid: 'Snapshot berhasil diperiksa.',
  permission_changed: 'Izin pembuat atau produk sudah tidak berlaku.',
  cancelled: 'Pemeriksaan dibatalkan sebelum terbit.',
  quota_exceeded: 'Kuota analisis workspace sudah habis.',
  snapshot_range_too_large: 'Jumlah bukti periode ini melampaui batas satu snapshot.',
} satisfies Record<components['schemas']['MonitorReason'], string>;

export const monitorPercent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 2 });

export function monitorTime(value: string, timezone?: string | null) {
  const date = new Date(value);
  try {
    return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone ?? undefined });
  } catch {
    return date.toISOString();
  }
}
